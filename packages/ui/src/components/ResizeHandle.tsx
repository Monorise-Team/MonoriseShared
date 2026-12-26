"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type CSSProperties,
  type HTMLAttributes,
  type KeyboardEvent,
  type MouseEvent as ReactMouseEvent,
  type PointerEvent as ReactPointerEvent,
  type Ref,
  type RefObject,
} from "react";
import { cn } from "../lib/cn.js";

const KEYBOARD_STEP = 16;
const KEYBOARD_LARGE_STEP = 64;

export type ResizeOrientation = "horizontal" | "vertical";

function clamp(value: number, min: number, max: number): number {
  const low = Math.min(min, max);
  const high = Math.max(min, max);
  if (!Number.isFinite(value)) return low;
  return Math.max(low, Math.min(high, Math.round(value)));
}

const listenersByKey = new Map<string, Set<() => void>>();
const memorySizes = new Map<string, number>();

function readStoredSize(storageKey: string | undefined, fallback: number, min: number, max: number): number {
  const clampedFallback = clamp(fallback, min, max);
  if (!storageKey || typeof window === "undefined") return clampedFallback;
  try {
    const raw = window.localStorage.getItem(storageKey);
    if (raw != null) {
      const parsed = Number(raw);
      return Number.isFinite(parsed) ? clamp(parsed, min, max) : clampedFallback;
    }
    const mem = memorySizes.get(storageKey);
    return mem !== undefined ? clamp(mem, min, max) : clampedFallback;
  } catch {
    const mem = memorySizes.get(storageKey);
    return mem !== undefined ? clamp(mem, min, max) : clampedFallback;
  }
}

function writeStoredSize(storageKey: string | undefined, size: number): void {
  if (!storageKey || typeof window === "undefined") return;
  try {
    window.localStorage.setItem(storageKey, String(size));
    memorySizes.delete(storageKey);
  } catch {
    // Brak dostępu do localStorage (np. tryb prywatny): rozmiar działa w pamięci do końca sesji
    memorySizes.set(storageKey, size);
  }
  const listeners = listenersByKey.get(storageKey);
  if (listeners) {
    for (const listener of listeners) listener();
  }
}

function subscribeStorage(storageKey: string | undefined, listener: () => void): () => void {
  if (!storageKey) return () => {};
  let set = listenersByKey.get(storageKey);
  if (!set) {
    set = new Set();
    listenersByKey.set(storageKey, set);
  }
  set.add(listener);
  return () => {
    const current = listenersByKey.get(storageKey);
    if (!current) return;
    current.delete(listener);
    if (current.size === 0) listenersByKey.delete(storageKey);
  };
}

export interface UseResizablePanelOptions {
  /** Domyślny rozmiar panelu w pikselach. */
  defaultSize: number;
  /** Minimalny rozmiar panelu w pikselach. */
  minSize: number;
  /** Maksymalny rozmiar panelu w pikselach. */
  maxSize: number;
  /** Opcjonalny klucz w `localStorage` do zapamiętania rozmiaru. */
  storageKey?: string;
  /** Kierunek zmiany rozmiaru: `"horizontal"` (szerokość, domyślnie) albo `"vertical"` (wysokość). */
  orientation?: ResizeOrientation;
  /** Kontrolowany rozmiar panelu w pikselach. */
  size?: number;
  /** Wywoływane po zatwierdzeniu zmiany rozmiaru (po puszczeniu wskaźnika, klawiaturze albo resecie). */
  onSizeChange?: (size: number) => void;
}

export interface ResizeHandleProps extends Omit<HTMLAttributes<HTMLDivElement>, "children" | "onChange"> {
  /** Kierunek zmiany rozmiaru: `"horizontal"` (domyślnie) albo `"vertical"`. */
  orientation?: ResizeOrientation;
  /** Aktualny rozmiar panelu w pikselach. */
  value: number;
  /** Minimalny rozmiar panelu w pikselach. */
  min: number;
  /** Maksymalny rozmiar panelu w pikselach. */
  max: number;
  /** Domyślny rozmiar panelu w pikselach (przywracany przez Enter i podwójne kliknięcie). */
  defaultValue: number;
  /** Wywoływane po zakończeniu przeciągania albo zmianie z klawiatury. */
  onCommit: (next: number) => void;
  /** Referencja do panelu, któremu uchwyt na żywo ustawia `--mr-panel-size` podczas przeciągania. */
  panelRef?: RefObject<HTMLElement | null>;
  /** Etykieta separatora dla czytników ekranu. */
  label?: string;
  ref?: Ref<HTMLDivElement>;
}

export interface UseResizablePanelResult<T extends HTMLElement = HTMLDivElement> {
  /** Aktualny rozmiar panelu w pikselach. */
  size: number;
  /** Zapisuje nowy rozmiar panelu (z ograniczeniem do `minSize` i `maxSize`). */
  setSize: (next: number) => void;
  /** Referencja do elementu panelu. */
  panelRef: RefObject<T | null>;
  /** Styl ustawiający wyłącznie zmienną CSS `--mr-panel-size`. */
  panelStyle: CSSProperties;
  /** Właściwości do przekazania bezpośrednio do `ResizeHandle`. */
  handleProps: Pick<
    ResizeHandleProps,
    "orientation" | "value" | "min" | "max" | "defaultValue" | "onCommit" | "panelRef"
  >;
}

/**
 * Stan i obsługa zmiany rozmiaru pojedynczego panelu (karty lub paska bocznego).
 * `panelStyle` ustawia tylko zmienną CSS `--mr-panel-size`, więc reguły mediów mogą ją nadpisać.
 */
export function useResizablePanel<T extends HTMLElement = HTMLDivElement>({
  defaultSize,
  minSize,
  maxSize,
  storageKey,
  orientation = "horizontal",
  size: controlledSize,
  onSizeChange,
}: UseResizablePanelOptions): UseResizablePanelResult<T> {
  const subscribe = useCallback((listener: () => void) => subscribeStorage(storageKey, listener), [storageKey]);
  const getSnapshot = useCallback(
    () => readStoredSize(storageKey, defaultSize, minSize, maxSize),
    [defaultSize, maxSize, minSize, storageKey],
  );
  const getServerSnapshot = useCallback(() => clamp(defaultSize, minSize, maxSize), [defaultSize, maxSize, minSize]);

  const storedSize = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
  const [localSize, setLocalSize] = useState(() => clamp(defaultSize, minSize, maxSize));

  const size = clamp(controlledSize ?? (storageKey ? storedSize : localSize), minSize, maxSize);
  const panelRef = useRef<T | null>(null);

  const setSize = useCallback(
    (nextRaw: number) => {
      const next = clamp(nextRaw, minSize, maxSize);
      if (controlledSize === undefined) {
        if (storageKey) {
          writeStoredSize(storageKey, next);
        } else {
          setLocalSize(next);
        }
      } else if (storageKey) {
        writeStoredSize(storageKey, next);
      }
      onSizeChange?.(next);
    },
    [controlledSize, maxSize, minSize, onSizeChange, storageKey],
  );

  const panelStyle = useMemo<CSSProperties>(() => ({ "--mr-panel-size": `${size}px` }) as CSSProperties, [size]);

  const handleProps = useMemo(
    () => ({
      orientation,
      value: size,
      min: minSize,
      max: maxSize,
      defaultValue: defaultSize,
      onCommit: setSize,
      panelRef,
    }),
    [defaultSize, maxSize, minSize, orientation, setSize, size],
  );

  return { size, setSize, panelRef, panelStyle, handleProps };
}

/**
 * Uchwyt zmiany rozmiaru umieszczany w przerwie między pływającymi kartami (`gap-card`, 10 px).
 * Obsługuje mysz, rysik, dotyk (Pointer Events z przechwyceniem wskaźnika), klawiaturę
 * (strzałki ±16 px, Shift+strzałki ±64 px, Home/End, Enter) oraz podwójne kliknięcie.
 */
export function ResizeHandle({
  orientation = "horizontal",
  value,
  min,
  max,
  defaultValue,
  onCommit,
  panelRef,
  label,
  className,
  onPointerDown,
  onLostPointerCapture,
  onMouseDown,
  onKeyDown,
  onDoubleClick,
  ref,
  ...rest
}: ResizeHandleProps) {
  const isVertical = orientation === "vertical";
  const low = Math.min(min, max);
  const high = Math.max(min, max);
  const resolvedLabel = label ?? (isVertical ? "Zmień wysokość" : "Zmień szerokość");

  const handleRef = useRef<HTMLDivElement | null>(null);
  const dragCleanupRef = useRef<(() => void) | null>(null);
  const cancelDragRef = useRef<(() => void) | null>(null);

  const setHandleRef = useCallback(
    (node: HTMLDivElement | null) => {
      handleRef.current = node;
      if (typeof ref === "function") {
        ref(node);
      } else if (ref) {
        ref.current = node;
      }
    },
    [ref],
  );

  useEffect(() => {
    return () => {
      dragCleanupRef.current?.();
      dragCleanupRef.current = null;
      cancelDragRef.current = null;
    };
  }, []);

  const startDrag = useCallback(
    (startPos: number, pointerId: number | null) => {
      dragCleanupRef.current?.();

      const panel = panelRef?.current ?? null;
      const handle = handleRef.current;
      const measured = panel ? (isVertical ? panel.offsetHeight : panel.offsetWidth) : 0;
      const startSize = measured > 0 ? measured : value;
      const initialValue = value;

      const prevCursor = document.body.style.cursor;
      const prevUserSelect = document.body.style.userSelect;

      const applyPreview = (clientPos: number) => {
        const next = clamp(startSize + (clientPos - startPos), min, max);
        panel?.style.setProperty("--mr-panel-size", `${next}px`);
        handle?.setAttribute("aria-valuenow", String(next));
        return next;
      };

      const restorePreview = () => {
        panel?.style.setProperty("--mr-panel-size", `${initialValue}px`);
        handle?.setAttribute("aria-valuenow", String(initialValue));
      };

      if (pointerId !== null && handle && typeof handle.setPointerCapture === "function") {
        try {
          handle.setPointerCapture(pointerId);
        } catch {
          // Przechwycenie może się nie udać w środowiskach testowych albo dla syntetycznych zdarzeń
        }
      }

      document.documentElement.dataset.mrResizing = "true";
      panel?.setAttribute("data-resizing", "true");
      handle?.setAttribute("data-resizing", "true");
      document.body.style.cursor = isVertical ? "row-resize" : "col-resize";
      document.body.style.userSelect = "none";

      let finished = false;

      const cleanup = () => {
        if (finished) return;
        finished = true;
        dragCleanupRef.current = null;
        cancelDragRef.current = null;

        if (pointerId !== null) {
          window.removeEventListener("pointermove", onPointerMove);
          window.removeEventListener("pointerup", onPointerUp);
          window.removeEventListener("pointercancel", onPointerCancel);
          if (handle && typeof handle.releasePointerCapture === "function") {
            const captured =
              typeof handle.hasPointerCapture === "function" ? handle.hasPointerCapture(pointerId) : true;
            if (captured) {
              try {
                handle.releasePointerCapture(pointerId);
              } catch {
                // Zignoruj, gdy przeglądarka sama zwolniła przechwycenie
              }
            }
          }
        } else {
          document.removeEventListener("mousemove", onMouseMove);
          document.removeEventListener("mouseup", onMouseUp);
        }
        window.removeEventListener("keydown", onEscape);

        delete document.documentElement.dataset.mrResizing;
        panel?.removeAttribute("data-resizing");
        handle?.removeAttribute("data-resizing");
        document.body.style.cursor = prevCursor;
        document.body.style.userSelect = prevUserSelect;
      };

      const cancel = () => {
        cleanup();
        restorePreview();
      };

      const onEscape = (keyEvent: globalThis.KeyboardEvent) => {
        if (keyEvent.key === "Escape") {
          keyEvent.preventDefault();
          cancel();
        }
      };

      const onPointerMove = (moveEvent: PointerEvent) => {
        if (moveEvent.pointerId !== pointerId) return;
        applyPreview(isVertical ? moveEvent.clientY : moveEvent.clientX);
      };

      // Samo kliknięcie nic nie zapisuje: panel mógł być chwilowo węższy, bo zabrakło miejsca w oknie
      const finish = (clientPos: number) => {
        if (clientPos === startPos) {
          cancel();
          return;
        }
        const finalSize = applyPreview(clientPos);
        cleanup();
        onCommit(finalSize);
      };

      const onPointerUp = (upEvent: PointerEvent) => {
        if (upEvent.pointerId !== pointerId) return;
        finish(isVertical ? upEvent.clientY : upEvent.clientX);
      };

      const onPointerCancel = (cancelEvent: PointerEvent) => {
        if (cancelEvent.pointerId !== pointerId) return;
        cancel();
      };

      const onMouseMove = (moveEvent: MouseEvent) => {
        applyPreview(isVertical ? moveEvent.clientY : moveEvent.clientX);
      };

      const onMouseUp = (upEvent: MouseEvent) => {
        finish(isVertical ? upEvent.clientY : upEvent.clientX);
      };

      dragCleanupRef.current = cleanup;
      cancelDragRef.current = cancel;

      if (pointerId !== null) {
        window.addEventListener("pointermove", onPointerMove);
        window.addEventListener("pointerup", onPointerUp);
        window.addEventListener("pointercancel", onPointerCancel);
      } else {
        document.addEventListener("mousemove", onMouseMove);
        document.addEventListener("mouseup", onMouseUp);
      }
      window.addEventListener("keydown", onEscape);
    },
    [isVertical, max, min, onCommit, panelRef, value],
  );

  const handlePointerDown = useCallback(
    (event: ReactPointerEvent<HTMLDivElement>) => {
      onPointerDown?.(event);
      if (event.defaultPrevented || event.button !== 0) return;
      event.preventDefault();
      startDrag(isVertical ? event.clientY : event.clientX, event.pointerId);
    },
    [isVertical, onPointerDown, startDrag],
  );

  const handleLostPointerCapture = useCallback(
    (event: ReactPointerEvent<HTMLDivElement>) => {
      onLostPointerCapture?.(event);
      cancelDragRef.current?.();
    },
    [onLostPointerCapture],
  );

  const handleMouseDown = useCallback(
    (event: ReactMouseEvent<HTMLDivElement>) => {
      onMouseDown?.(event);
      if (event.defaultPrevented || event.button !== 0 || dragCleanupRef.current !== null) return;
      event.preventDefault();
      startDrag(isVertical ? event.clientY : event.clientX, null);
    },
    [isVertical, onMouseDown, startDrag],
  );

  const handleKeyDown = useCallback(
    (event: KeyboardEvent<HTMLDivElement>) => {
      onKeyDown?.(event);
      if (event.defaultPrevented) return;
      const decreaseKey = isVertical ? "ArrowUp" : "ArrowLeft";
      const increaseKey = isVertical ? "ArrowDown" : "ArrowRight";
      const step = event.shiftKey ? KEYBOARD_LARGE_STEP : KEYBOARD_STEP;

      if (event.key === increaseKey) {
        event.preventDefault();
        onCommit(value + step);
      } else if (event.key === decreaseKey) {
        event.preventDefault();
        onCommit(value - step);
      } else if (event.key === "Home") {
        event.preventDefault();
        onCommit(low);
      } else if (event.key === "End") {
        event.preventDefault();
        onCommit(high);
      } else if (event.key === "Enter") {
        event.preventDefault();
        onCommit(defaultValue);
      }
    },
    [defaultValue, high, isVertical, low, onCommit, onKeyDown, value],
  );

  const handleDoubleClick = useCallback(
    (event: ReactMouseEvent<HTMLDivElement>) => {
      onDoubleClick?.(event);
      if (event.defaultPrevented) return;
      onCommit(defaultValue);
    },
    [defaultValue, onCommit, onDoubleClick],
  );

  return (
    <div
      ref={setHandleRef}
      role="separator"
      tabIndex={0}
      aria-orientation={isVertical ? "horizontal" : "vertical"}
      aria-label={resolvedLabel}
      aria-valuenow={value}
      aria-valuemin={low}
      aria-valuemax={high}
      onPointerDown={handlePointerDown}
      onLostPointerCapture={handleLostPointerCapture}
      onMouseDown={handleMouseDown}
      onKeyDown={handleKeyDown}
      onDoubleClick={handleDoubleClick}
      className={cn(
        "group flex shrink-0 touch-none items-center justify-center outline-none select-none",
        isVertical
          ? "-my-[var(--mr-card-gap)] h-[var(--mr-card-gap)] w-full cursor-row-resize"
          : "-mx-[var(--mr-card-gap)] w-[var(--mr-card-gap)] self-stretch cursor-col-resize",
        className,
      )}
      {...rest}
    >
      <div
        className={cn(
          "pointer-events-none rounded-full bg-transparent transition-colors group-hover:bg-accent/70 group-focus-visible:bg-accent/70 group-active:bg-accent group-data-[resizing=true]:bg-accent",
          isVertical ? "h-[3px] w-10" : "h-10 w-[3px]",
        )}
      />
    </div>
  );
}

"use client";

import type { HTMLAttributes, ReactNode, Ref } from "react";
import { cn } from "../lib/cn.js";
import { ResizeHandle, useResizablePanel, type ResizeOrientation } from "./ResizeHandle.js";

export interface ResizableSplitPaneProps extends Omit<HTMLAttributes<HTMLDivElement>, "children"> {
  /** Główny panel (lewy w układzie poziomym, górny w pionowym). */
  primary: ReactNode;
  /** Drugi panel wypełniający resztę miejsca. */
  secondary: ReactNode;
  /** Układ paneli: `"horizontal"` (obok siebie, domyślnie) albo `"vertical"` (jeden nad drugim). */
  orientation?: ResizeOrientation;
  /** Domyślny rozmiar głównego panelu w pikselach (domyślnie 320). */
  defaultSize?: number;
  /** Kontrolowany rozmiar głównego panelu w pikselach. */
  size?: number;
  /** Wywoływane po zmianie rozmiaru myszą, dotykiem lub klawiaturą. */
  onSizeChange?: (size: number) => void;
  /** Minimalny rozmiar głównego panelu w px (domyślnie 240). */
  minSize?: number;
  /** Maksymalny rozmiar głównego panelu w px (domyślnie 800). */
  maxSize?: number;
  /** Opcjonalny klucz w `localStorage` do zapamiętania szerokości lub wysokości. */
  storageKey?: string;
  /** Etykieta separatora dla czytników ekranu. */
  separatorLabel?: string;
  /** Dodatkowa klasa kontenera pierwszego panelu. */
  primaryClassName?: string;
  /** Dodatkowa klasa kontenera drugiego panelu. */
  secondaryClassName?: string;
  ref?: Ref<HTMLDivElement>;
}

/**
 * Dwa panele z uchwytem zmiany rozmiaru w odstępie między kartami (`--mr-card-gap`, 10 px).
 * Obsługuje przeciąganie wskaźnikiem, strzałki klawiatury (±16 px, z Shift ±64 px), `Home`/`End`,
 * `Enter` oraz podwójne kliknięcie resetujące rozmiar.
 */
export function ResizableSplitPane({
  primary,
  secondary,
  orientation = "horizontal",
  defaultSize = 320,
  size: controlledSize,
  onSizeChange,
  minSize = 240,
  maxSize = 800,
  storageKey,
  separatorLabel = "Zmień rozmiar panelu",
  primaryClassName,
  secondaryClassName,
  className,
  ...rest
}: ResizableSplitPaneProps) {
  const isVertical = orientation === "vertical";
  const { panelRef, panelStyle, handleProps } = useResizablePanel<HTMLDivElement>({
    orientation,
    defaultSize,
    size: controlledSize,
    onSizeChange,
    minSize,
    maxSize,
    storageKey,
  });

  return (
    <div className={cn("flex min-h-0 min-w-0 flex-1", isVertical ? "flex-col" : "flex-row", className)} {...rest}>
      <div
        ref={panelRef}
        style={panelStyle}
        className={cn(
          "flex min-h-0 min-w-0 shrink-0 flex-col [&>*:only-child]:flex-1",
          isVertical ? "h-(--mr-panel-size)" : "w-(--mr-panel-size)",
          primaryClassName,
        )}
      >
        {primary}
      </div>

      <ResizeHandle {...handleProps} label={separatorLabel} className={isVertical ? "my-0" : "mx-0"} />

      <div className={cn("flex min-h-0 min-w-0 flex-1 flex-col [&>*:only-child]:flex-1", secondaryClassName)}>
        {secondary}
      </div>
    </div>
  );
}

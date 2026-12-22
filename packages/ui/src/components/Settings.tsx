"use client";

import {
  isValidElement,
  useEffect,
  useId,
  useRef,
  useState,
  type HTMLAttributes,
  type MouseEvent,
  type ReactNode,
} from "react";
import { cn } from "../lib/cn.js";
import type { Surface } from "./Card.js";
import { Switch, type SwitchProps } from "./Checkbox.js";
import { Select } from "./TextField.js";

export interface SettingsNavItem {
  id: string;
  label: ReactNode;
  icon?: ReactNode;
  /** Zdanie pod tytułem sekcji, np. kogo dotyczy zmiana. */
  description?: ReactNode;
  /**
   * Adres sekcji. Pozycja jest wtedy linkiem: działa bez JavaScriptu i otwiera się w nowej karcie, a zwykłe
   * kliknięcie woła `onActiveChange` bez przeładowania strony.
   */
  href?: string;
}

export interface SettingsLayoutProps extends Omit<HTMLAttributes<HTMLDivElement>, "title"> {
  /** Tytuł paska nagłówka ustawień; przekaż `null`, aby go ukryć. */
  title?: ReactNode;
  /** Element przed tytułem w nagłówku (np. przycisk powrotu). */
  headerStart?: ReactNode;
  /** Element po prawej stronie nagłówka. */
  headerEnd?: ReactNode;
  /** Zakładki sekcji ustawień. */
  items: SettingsNavItem[];
  /** Aktywna zakładka (tryb kontrolowany). */
  activeId?: string;
  /** Domyślna zakładka (tryb niekontrolowany). */
  defaultActiveId?: string;
  /** Wywoływane przy zmianie zakładki. */
  onActiveChange?: (id: string) => void;
  /** Etykieta nawigacji dla czytników ekranu. */
  navLabel?: string;
  /** Czy pokazać tytuł aktywnej sekcji nad treścią (domyślnie `true`). */
  showSectionHeading?: boolean;
  /**
   * Powierzchnia karty (domyślnie `"reading"`). `"none"` to układ bez własnej karty i przewijania, do wstawienia
   * w treść aplikacji, która ma już kartę.
   */
  surface?: Surface | "none";
  children: ReactNode;
}

const layoutSurfaces: Record<Surface, string> = {
  side: "mr-card mr-side",
  middle: "mr-card mr-middle",
  reading: "mr-card mr-reading",
  strong: "mr-card mr-strong",
  float: "mr-float rounded-card",
};

/**
 * Układ ustawień z zapytaniem kontenera (`@container`): powyżej 640 px pokazuje pionową nawigację `w-48`,
 * a poniżej 640 px przełącza się wyłącznie w CSS na poziomy przewijany pasek nad treścią.
 */
export function SettingsLayout({
  title = "Ustawienia",
  headerStart,
  headerEnd,
  items,
  activeId: activeIdProp,
  defaultActiveId,
  onActiveChange,
  navLabel = "Sekcje ustawień",
  showSectionHeading = true,
  surface = "reading",
  className,
  children,
  ...rest
}: SettingsLayoutProps) {
  const [internalActiveId, setInternalActiveId] = useState(() => defaultActiveId ?? items[0]?.id ?? "");
  const currentId = activeIdProp !== undefined ? activeIdProp : internalActiveId;
  const activeItem = items.find((item) => item.id === currentId) ?? items[0];
  const embedded = surface === "none";
  const navRef = useRef<HTMLElement>(null);

  // W wąskim układzie pasek sekcji pokazuje otwartą sekcję; przewija się sam pasek, nie strona
  useEffect(() => {
    const nav = navRef.current;
    const current = nav?.querySelector("[aria-current]");
    if (!nav || !current || nav.scrollWidth <= nav.clientWidth) return;
    const navBox = nav.getBoundingClientRect();
    const currentBox = current.getBoundingClientRect();
    if (currentBox.left < navBox.left) nav.scrollLeft += currentBox.left - navBox.left;
    else if (currentBox.right > navBox.right) nav.scrollLeft += currentBox.right - navBox.right;
  }, [activeItem?.id, items.length]);

  const selectItem = (id: string) => {
    if (activeIdProp === undefined) setInternalActiveId(id);
    onActiveChange?.(id);
  };

  const followLink = (id: string) => (event: MouseEvent<HTMLAnchorElement>) => {
    // Bez `onActiveChange` i przy otwieraniu w nowej karcie zostaje zwykły link
    if (!onActiveChange || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) {
      return;
    }
    event.preventDefault();
    selectItem(id);
  };

  return (
    <div
      className={cn(
        embedded ? null : [layoutSurfaces[surface], "min-h-0 overflow-hidden"],
        "@container flex min-w-0 flex-1 flex-col text-text-primary",
        className,
      )}
      {...rest}
    >
      {title !== null || headerStart || headerEnd ? (
        <div
          className={cn(
            "flex shrink-0 items-center gap-3",
            embedded ? "pb-5" : "border-b border-border-primary px-5 py-3",
          )}
        >
          {headerStart}
          {title !== null ? (
            <h1 className={cn("font-semibold text-text-primary", embedded ? "text-xl" : "text-base")}>{title}</h1>
          ) : null}
          {headerEnd ? <div className="ml-auto flex items-center gap-2">{headerEnd}</div> : null}
        </div>
      ) : null}

      <div className="flex min-h-0 flex-1 @max-[640px]:flex-col">
        <nav
          ref={navRef}
          aria-label={navLabel}
          className={cn(
            "flex w-48 shrink-0 flex-col gap-0.5 overflow-y-auto border-r border-border-primary p-2 @max-[640px]:w-full @max-[640px]:flex-row @max-[640px]:gap-1 @max-[640px]:overflow-x-auto @max-[640px]:overflow-y-visible @max-[640px]:border-r-0 @max-[640px]:border-b",
            embedded && "pt-0 pl-0 @max-[640px]:pr-0",
          )}
        >
          {items.map((item) => {
            const isActive = item.id === activeItem?.id;
            const itemClassName = cn(
              "mr-row mr-press flex w-full min-w-0 items-center gap-2.5 px-3 py-2 text-left text-[0.8125rem] transition-colors @max-[640px]:w-auto @max-[640px]:shrink-0 [&_svg]:size-[15px] [&_svg]:shrink-0",
              isActive
                ? "bg-bg-selected font-medium text-accent-strong"
                : "text-text-secondary hover:bg-bg-hover hover:text-text-primary",
            );
            const content = (
              <>
                {item.icon}
                <span className="truncate">{item.label}</span>
              </>
            );
            return item.href === undefined ? (
              <button
                key={item.id}
                type="button"
                aria-current={isActive ? "page" : undefined}
                onClick={() => selectItem(item.id)}
                className={itemClassName}
              >
                {content}
              </button>
            ) : (
              <a
                key={item.id}
                href={item.href}
                aria-current={isActive ? "page" : undefined}
                onClick={followLink(item.id)}
                className={itemClassName}
              >
                {content}
              </a>
            );
          })}
        </nav>

        <div className={cn("min-w-0 flex-1", !embedded && "overflow-y-auto")}>
          <div
            key={activeItem?.id ?? "empty"}
            className={cn(
              "mr-enter w-full",
              embedded ? "pl-6 @max-[640px]:pt-5 @max-[640px]:pl-0" : "px-8 py-6 @max-[640px]:px-4",
            )}
          >
            {showSectionHeading && activeItem ? (
              <div className="mb-6 space-y-1">
                <h2 className="text-lg font-semibold text-text-primary">{activeItem.label}</h2>
                {activeItem.description ? (
                  <p className="text-sm text-text-secondary">{activeItem.description}</p>
                ) : null}
              </div>
            ) : null}
            <div className="space-y-8">{children}</div>
          </div>
        </div>
      </div>
    </div>
  );
}

export interface SettingSectionProps extends Omit<HTMLAttributes<HTMLElement>, "title"> {
  title: ReactNode;
  description?: ReactNode;
}

/** Grupa powiązanych wierszy ustawień z tytułem i opcjonalnym opisem. */
export function SettingSection({ title, description, className, children, ...rest }: SettingSectionProps) {
  return (
    <section className={cn("space-y-3", className)} {...rest}>
      <div className="space-y-1">
        <h3 className="text-xs font-semibold tracking-wider text-text-tertiary uppercase">{title}</h3>
        {description ? <p className="text-xs text-text-tertiary">{description}</p> : null}
      </div>
      <div className="space-y-3">{children}</div>
    </section>
  );
}

export interface SettingRowProps extends Omit<HTMLAttributes<HTMLDivElement>, "children"> {
  label: ReactNode;
  description?: ReactNode;
  /** Kontrolka ustawienia; alternatywnie można przekazać jako `children`. */
  control?: ReactNode;
  children?: ReactNode;
}

/**
 * Pojedynczy wiersz ustawień z etykietą, opcjonalnym opisem i miejscem na kontrolkę.
 * Pojedynczą listę wyboru (`select` / `Select`) wiąże przez `<label>`, a inne kontrolki grupuje przez `role="group"`.
 */
export function SettingRow({ label, description, control, children, className, ...rest }: SettingRowProps) {
  const labelId = useId();
  const descriptionId = useId();
  const slot = control ?? children;

  const isSingleSelect =
    isValidElement(slot) &&
    (slot.type === "select" || (slot.type === Select && !(slot.props as { label?: ReactNode }).label));

  if (isSingleSelect) {
    return (
      <label className={cn("flex min-w-0 flex-wrap items-center justify-between gap-2", className)}>
        <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">
          <span id={labelId} className="block text-sm text-text-secondary">
            {label}
          </span>
          {description ? (
            <span id={descriptionId} className="mt-0.5 block text-xs text-text-tertiary">
              {description}
            </span>
          ) : null}
        </span>
        <span className="block max-w-full min-w-0 [&>select]:max-w-full">{slot}</span>
      </label>
    );
  }

  return (
    <div
      role="group"
      aria-labelledby={labelId}
      aria-describedby={description ? descriptionId : undefined}
      className={cn("flex min-w-0 flex-wrap items-center justify-between gap-2", className)}
      {...rest}
    >
      <div className="min-w-0 flex-1 [overflow-wrap:anywhere]">
        <span id={labelId} className="block text-sm text-text-secondary">
          {label}
        </span>
        {description ? (
          <p id={descriptionId} className="mt-0.5 text-xs text-text-tertiary">
            {description}
          </p>
        ) : null}
      </div>
      <div className="max-w-full min-w-0 [&>select]:max-w-full">{slot}</div>
    </div>
  );
}

export interface SettingToggleRowProps extends Omit<SwitchProps, "label" | "description" | "onToggle"> {
  label: ReactNode;
  description?: ReactNode;
  /** Opcjonalny skrót wywoływany obok `onCheckedChange` przy przełączeniu. */
  onToggle?: (checked: boolean) => void;
}

/** Wiersz ustawień z przełącznikiem `Switch`, etykietą i opisem po lewej stronie. */
export function SettingToggleRow({
  label,
  description,
  onCheckedChange,
  onToggle,
  className,
  id,
  ...rest
}: SettingToggleRowProps) {
  const generatedId = useId();
  const descriptionId = useId();
  const inputId = id ?? generatedId;

  return (
    <div className={cn("flex min-w-0 items-center justify-between gap-4", className)}>
      <div className="min-w-0 flex-1 [overflow-wrap:anywhere]">
        <label htmlFor={inputId} className="block text-sm text-text-secondary">
          {label}
        </label>
        {description ? (
          <p id={descriptionId} className="mt-0.5 text-xs text-text-tertiary">
            {description}
          </p>
        ) : null}
      </div>
      <Switch
        id={inputId}
        aria-describedby={description ? descriptionId : undefined}
        className="shrink-0"
        onCheckedChange={(checked) => {
          onCheckedChange?.(checked);
          onToggle?.(checked);
        }}
        {...rest}
      />
    </div>
  );
}

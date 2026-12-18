import { productNames, type ProductSlug } from "@monorise-team/tokens";
import type { CSSProperties, HTMLAttributes, ImgHTMLAttributes } from "react";
import {
  MONORISE_MARK_NAMES,
  MONORISE_MARK_PNG_URLS,
  MONORISE_MARK_URLS,
  MONORISE_WORDMARK_URLS,
  PRODUCT_ICON_PNG_URLS,
  PRODUCT_ICON_URLS,
  type MonoriseMarkSlug,
  type ProductIconVariant,
} from "../brand/icons.generated.js";
import { cn } from "../lib/cn.js";

export type MonoriseMarkTone = "dark" | "light" | "mark";
export type MonoriseWordmarkTone = "dark" | "light";

/** Adres SVG ikony produktu w wybranym wariancie (domyślnie `brand`). */
export function productIconUrl(product: ProductSlug, variant: ProductIconVariant = "brand"): string {
  return PRODUCT_ICON_URLS[product][variant];
}

export interface ProductIconProps extends Omit<ImgHTMLAttributes<HTMLImageElement>, "src" | "width" | "height"> {
  product: ProductSlug;
  /** Wariant kolorystyczny ikony: domyślny motyw produktu (`brand`) albo jeden z motywów. */
  variant?: ProductIconVariant;
  /** Szerokość i wysokość w pikselach (domyślnie 32). */
  size?: number;
}

/** Ikona produktu Monorise z zsynchronizowanych zasobów MonoriseAssets. */
export function ProductIcon({
  product,
  variant = "brand",
  size = 32,
  alt,
  className,
  decoding = "async",
  draggable = false,
  ...rest
}: ProductIconProps) {
  return (
    <img
      src={productIconUrl(product, variant)}
      width={size}
      height={size}
      alt={alt ?? productNames[product]}
      decoding={decoding}
      draggable={draggable}
      className={cn("inline-block shrink-0 select-none", className)}
      {...rest}
    />
  );
}

const themedIconVars = new Map<ProductSlug, Record<string, string>>();

/** Adresy wszystkich wariantów ikony w zmiennych `--mr-product-icon-<wariant>` (CSS wybiera jeden). */
function productIconVars(product: ProductSlug): Record<string, string> {
  let vars = themedIconVars.get(product);
  if (!vars) {
    vars = Object.fromEntries(
      Object.entries(PRODUCT_ICON_URLS[product]).map(([variant, url]) => [
        `--mr-product-icon-${variant}`,
        `url("${url}")`,
      ]),
    );
    themedIconVars.set(product, vars);
  }
  return vars;
}

export interface ThemedProductIconProps extends Omit<HTMLAttributes<HTMLSpanElement>, "children"> {
  product: ProductSlug;
  /** Szerokość i wysokość w pikselach (domyślnie 32). */
  size?: number;
  /** Opis dla czytników ekranu (domyślnie nazwa produktu); pusty tekst oznacza ikonę ozdobną. */
  alt?: string;
}

/**
 * Ikona produktu w kolorach motywu wybranego w aplikacji (np. TimoTime w motywie Ruby).
 * Wariant wybiera CSS z atrybutu `data-theme` na `<html>`, który skrypt startowy wyglądu ustawia przed
 * pierwszym malowaniem: ikona nie miga domyślnym motywem, a przeglądarka pobiera tylko jeden plik.
 * Bez `data-theme` pokazuje wariant `brand`.
 */
export function ThemedProductIcon({ product, size = 32, alt, className, style, ...rest }: ThemedProductIconProps) {
  const label = alt ?? productNames[product];
  const a11y = label ? { role: "img", "aria-label": label } : { "aria-hidden": true as const };
  return (
    <span
      {...a11y}
      className={cn("mr-themed-product-icon inline-block shrink-0 select-none", className)}
      style={{ ...productIconVars(product), width: size, height: size, ...style } as CSSProperties}
      {...rest}
    />
  );
}

export interface MonoriseMarkProps extends Omit<ImgHTMLAttributes<HTMLImageElement>, "src" | "width" | "height"> {
  /** Znak marki: Monorise, Monorise Portal albo Monorise Toolbox (domyślnie `monorise`). */
  mark?: MonoriseMarkSlug;
  /** Wariant kafelka ciemnego (`dark`), jasnego (`light`) albo samego znaku bez tła (`mark`). */
  tone?: MonoriseMarkTone;
  /** Szerokość i wysokość w pikselach (domyślnie 32). */
  size?: number;
}

/** Znak marki Monorise (M, Monorise Portal, Monorise Toolbox). */
export function MonoriseMark({
  mark = "monorise",
  tone = "dark",
  size = 32,
  alt,
  className,
  decoding = "async",
  draggable = false,
  ...rest
}: MonoriseMarkProps) {
  return (
    <img
      src={MONORISE_MARK_URLS[mark][tone]}
      width={size}
      height={size}
      alt={alt ?? MONORISE_MARK_NAMES[mark]}
      decoding={decoding}
      draggable={draggable}
      className={cn("inline-block shrink-0 select-none", className)}
      {...rest}
    />
  );
}

export interface AdaptiveMonoriseMarkProps extends Omit<HTMLAttributes<HTMLSpanElement>, "children"> {
  /** Znak marki: Monorise, Monorise Portal albo Monorise Toolbox (domyślnie `monorise`). */
  mark?: MonoriseMarkSlug;
  /** Szerokość i wysokość w pikselach (domyślnie 32). */
  size?: number;
  /** Opis dla czytników ekranu (domyślnie nazwa znaku); pusty tekst oznacza znak ozdobny. */
  alt?: string;
}

/**
 * Znak marki Monorise w kaflu jasnym w trybie jasnym i ciemnym w trybie ciemnym (np. znak Portalu w menu bocznym).
 * Kafel wybiera CSS z klasy `dark` na `<html>`, którą skrypt startowy wyglądu ustawia przed pierwszym malowaniem:
 * znak nie miga po odświeżeniu, a przeglądarka pobiera tylko jeden plik. Znaki Monorise nie zmieniają się z motywem.
 */
export function AdaptiveMonoriseMark({
  mark = "monorise",
  size = 32,
  alt,
  className,
  style,
  ...rest
}: AdaptiveMonoriseMarkProps) {
  const label = alt ?? MONORISE_MARK_NAMES[mark];
  const a11y = label ? { role: "img", "aria-label": label } : { "aria-hidden": true as const };
  const urls = MONORISE_MARK_URLS[mark];
  const vars = { "--mr-mark-dark": `url("${urls.dark}")`, "--mr-mark-light": `url("${urls.light}")` };
  return (
    <span
      {...a11y}
      className={cn("mr-adaptive-mark inline-block shrink-0 select-none", className)}
      style={{ ...vars, width: size, height: size, ...style } as CSSProperties}
      {...rest}
    />
  );
}

const WORDMARK_ASPECT_RATIO = 500 / 128;

export interface MonoriseWordmarkProps extends Omit<ImgHTMLAttributes<HTMLImageElement>, "src" | "width" | "height"> {
  /** Wariant na ciemne tło (`dark`) albo jasne tło (`light`). */
  tone?: MonoriseWordmarkTone;
  /** Wysokość w pikselach (proporcja 500:128, domyślnie 32). */
  height?: number;
}

/** Baner z sygnetem i napisem „Monorise TEAM” (viewBox 500×128). */
export function MonoriseWordmark({
  tone = "dark",
  height = 32,
  alt = "Monorise Team",
  className,
  decoding = "async",
  draggable = false,
  ...rest
}: MonoriseWordmarkProps) {
  const width = Math.round(height * WORDMARK_ASPECT_RATIO);
  return (
    <img
      src={MONORISE_WORDMARK_URLS[tone]}
      width={width}
      height={height}
      alt={alt}
      decoding={decoding}
      draggable={draggable}
      className={cn("inline-block shrink-0 select-none", className)}
      {...rest}
    />
  );
}

export interface ProductFaviconProps {
  product: ProductSlug;
}

/** Tagi `<link>` z ikoną SVG i `apple-touch-icon` PNG 180 px dla produktu (React 19 przenosi je do `<head>`). */
export function ProductFavicon({ product }: ProductFaviconProps) {
  return (
    <>
      <link rel="icon" type="image/svg+xml" href={PRODUCT_ICON_URLS[product].brand} />
      <link rel="apple-touch-icon" href={PRODUCT_ICON_PNG_URLS[product][180]} />
    </>
  );
}

export interface MonoriseFaviconProps {
  /** Znak marki: Monorise, Monorise Portal albo Monorise Toolbox (domyślnie `monorise`). */
  mark?: MonoriseMarkSlug;
}

/** Tagi `<link>` z ikoną SVG i `apple-touch-icon` PNG 180 px dla marki Monorise (React 19 przenosi je do `<head>`). */
export function MonoriseFavicon({ mark = "monorise" }: MonoriseFaviconProps) {
  return (
    <>
      <link rel="icon" type="image/svg+xml" href={MONORISE_MARK_URLS[mark].dark} />
      <link rel="apple-touch-icon" href={MONORISE_MARK_PNG_URLS[mark].dark[180]} />
    </>
  );
}

import { productNames, type ProductSlug } from "@monorise-team/tokens";
import type { ImgHTMLAttributes } from "react";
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

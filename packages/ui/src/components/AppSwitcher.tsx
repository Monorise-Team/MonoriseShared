"use client";

import { productNames, productSlugs, type ProductSlug } from "@monorise-team/tokens";
import { LayoutGrid } from "lucide-react";
import { DropdownMenu } from "radix-ui";
import { cn } from "../lib/cn.js";
import { AdaptiveMonoriseMark, ProductIcon } from "./Brand.js";
import { Button } from "./Button.js";
import { Menu, MenuContent, MenuSeparator, MenuTrigger } from "./Menu.js";

/** Klucz aplikacji obsługiwanej przez przełącznik: produkt Monorise albo Panel firmy (`portal`). */
export type AppSwitcherApp = ProductSlug | "portal";

/** Pole `apps` z odpowiedzi `GET /core/v1/me` (ADR-0118). */
export interface AppSwitcherApps {
  /** Klucze produktów, do których osoba ma aktywny dostęp. */
  readonly products: readonly string[];
  /** Czy osoba ma dostęp do Panelu firmy (Owner albo co najmniej jedno aktywne uprawnienie `core.*`). */
  readonly portal: boolean;
}

export interface AppSwitcherProps {
  /** Lista aplikacji użytkownika z `GET /core/v1/me` (`me.apps`). */
  apps: AppSwitcherApps;
  /** Aplikacja, w której przełącznik jest wyświetlany. */
  current: AppSwitcherApp;
  /** Funkcja zwracająca adres docelowy dla aplikacji; `undefined` pomija kafelek. */
  hrefFor: (app: AppSwitcherApp) => string | undefined;
  /** Dostępna nazwa przycisku otwierającego przełącznik (domyślnie `"Aplikacje"`). */
  label?: string;
  className?: string;
}

interface ResolvedProductItem {
  key: ProductSlug;
  name: string;
  isCurrent: boolean;
  href: string | undefined;
}

interface ResolvedPortalItem {
  isCurrent: boolean;
  href: string | undefined;
}

const tileBaseClass =
  "mr-row mr-press flex flex-col items-center justify-center gap-1.5 px-1.5 py-2.5 text-center text-xs font-medium outline-none select-none";
const portalBaseClass =
  "mr-row mr-press flex w-full items-center gap-2.5 px-2.5 py-2 text-xs font-medium outline-none select-none";
const interactiveItemClass =
  "cursor-pointer text-text-primary hover:bg-bg-hover focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-inset data-[highlighted]:bg-bg-hover";
const currentItemClass =
  "cursor-default bg-bg-selected text-accent-strong ring-1 ring-inset ring-accent/40 focus-visible:ring-2 focus-visible:ring-accent data-[highlighted]:bg-bg-selected";

/**
 * Przełącznik aplikacji Monorise w nagłówku produktu i Portalu (ADR-0118).
 * Pokazuje produkty w stałej kolejności `productSlugs` oraz — gdy `apps.portal` jest `true` — „Panel firmy” na dole.
 * Ukrywa się sam, gdy po odfiltrowaniu zostaje mniej niż 2 pozycje.
 */
export function AppSwitcher({ apps, current, hrefFor, label = "Aplikacje", className }: AppSwitcherProps) {
  const productSet = new Set(apps.products);
  const productItems: ResolvedProductItem[] = [];

  for (const slug of productSlugs) {
    if (!productSet.has(slug)) continue;
    const isCurrent = current === slug;
    const href = isCurrent ? undefined : hrefFor(slug);
    if (!isCurrent && !href) continue;
    productItems.push({
      key: slug,
      name: productNames[slug],
      isCurrent,
      href,
    });
  }

  let portalItem: ResolvedPortalItem | null = null;
  if (apps.portal) {
    const isCurrent = current === "portal";
    const href = isCurrent ? undefined : hrefFor("portal");
    if (isCurrent || href) {
      portalItem = { isCurrent, href };
    }
  }

  const totalItems = productItems.length + (portalItem ? 1 : 0);
  if (totalItems < 2) {
    return null;
  }

  return (
    <Menu>
      <MenuTrigger asChild>
        <Button variant="ghost" size="sm" iconOnly aria-label={label} title={label} className={className}>
          <LayoutGrid aria-hidden />
        </Button>
      </MenuTrigger>
      <MenuContent align="end" collisionPadding={8} className="w-[min(20.5rem,calc(100vw-1rem))] p-2">
        {productItems.length > 0 ? (
          <div className="grid grid-cols-3 gap-1">
            {productItems.map((item) => {
              const content = (
                <>
                  <ProductIcon product={item.key} variant="brand" size={32} alt="" />
                  <span className="max-w-full truncate">{item.name}</span>
                </>
              );

              if (item.isCurrent) {
                return (
                  <DropdownMenu.Item
                    key={item.key}
                    aria-current="page"
                    data-current="true"
                    onSelect={(event) => event.preventDefault()}
                    className={cn(tileBaseClass, currentItemClass)}
                  >
                    {content}
                  </DropdownMenu.Item>
                );
              }

              return (
                <DropdownMenu.Item key={item.key} asChild>
                  <a href={item.href} className={cn(tileBaseClass, interactiveItemClass)}>
                    {content}
                  </a>
                </DropdownMenu.Item>
              );
            })}
          </div>
        ) : null}

        {portalItem ? (
          <>
            {productItems.length > 0 ? <MenuSeparator className="my-1.5" /> : null}
            {portalItem.isCurrent ? (
              <DropdownMenu.Item
                aria-current="page"
                data-current="true"
                onSelect={(event) => event.preventDefault()}
                className={cn(portalBaseClass, currentItemClass)}
              >
                <AdaptiveMonoriseMark mark="monorise-portal" size={28} alt="" />
                <span className="truncate">Panel firmy</span>
              </DropdownMenu.Item>
            ) : (
              <DropdownMenu.Item asChild>
                <a href={portalItem.href} className={cn(portalBaseClass, interactiveItemClass)}>
                  <AdaptiveMonoriseMark mark="monorise-portal" size={28} alt="" />
                  <span className="truncate">Panel firmy</span>
                </a>
              </DropdownMenu.Item>
            )}
          </>
        ) : null}
      </MenuContent>
    </Menu>
  );
}

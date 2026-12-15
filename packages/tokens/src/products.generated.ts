// Wygenerowane przez packages/ui/scripts/sync-assets.mjs z MonoriseAssets (icons/manifest.json). Nie edytuj ręcznie.

import type { ThemeName } from "./values.js";

export type ProductSlug = "avenmail" | "fynrafinance" | "hirahr" | "kivotasks" | "timotime";

export const productSlugs = [
  "avenmail",
  "fynrafinance",
  "hirahr",
  "kivotasks",
  "timotime",
] as const satisfies readonly ProductSlug[];

export const productThemes: Record<ProductSlug, ThemeName> = {
  avenmail: "moonlight",
  fynrafinance: "emerald",
  hirahr: "amethyst",
  kivotasks: "ruby",
  timotime: "gold",
};

export const productNames: Record<ProductSlug, string> = {
  avenmail: "AvenMail",
  fynrafinance: "FynraFinance",
  hirahr: "HiraHR",
  kivotasks: "KivoTasks",
  timotime: "TimoTime",
};

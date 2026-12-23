#!/usr/bin/env node
/**
 * Synchronizuje zasoby z repozytorium MonoriseAssets: ikony z `icons/` do `packages/ui/assets/icons/` i tapety
 * z `wallpapers/` do `packages/ui/assets/wallpapers/`, oraz generuje `packages/ui/src/brand/icons.generated.ts`,
 * `packages/ui/src/brand/wallpapers.generated.ts`, `packages/tokens/src/products.generated.ts` oraz ikony i tapety
 * aplikacji na telefon w `packages/mobile/src/brand/`.
 *
 * Użycie: node packages/ui/scripts/sync-assets.mjs <ścieżka do MonoriseAssets z katalogami icons/ i wallpapers/>
 */
import { execFileSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const GENERATED_HEADER =
  "// Wygenerowane przez packages/ui/scripts/sync-assets.mjs z MonoriseAssets (icons/manifest.json). Nie edytuj ręcznie.";
const WALLPAPERS_HEADER =
  "// Wygenerowane przez packages/ui/scripts/sync-assets.mjs z MonoriseAssets (wallpapers/manifest.json). Nie edytuj ręcznie.";

const scriptDir = dirname(fileURLToPath(import.meta.url));
const uiRoot = resolve(scriptDir, "..");
const repoRoot = resolve(uiRoot, "../..");
const destIconsDir = join(uiRoot, "assets/icons");
const uiGeneratedPath = join(uiRoot, "src/brand/icons.generated.ts");
const destWallpapersDir = join(uiRoot, "assets/wallpapers");
const wallpapersGeneratedPath = join(uiRoot, "src/brand/wallpapers.generated.ts");
const mobileIconsGeneratedPath = join(repoRoot, "packages/mobile/src/brand/icons.generated.ts");
const mobileWallpapersGeneratedPath = join(repoRoot, "packages/mobile/src/brand/wallpapers.generated.ts");
const tokensGeneratedPath = join(repoRoot, "packages/tokens/src/products.generated.ts");
const tokensValuesPath = join(repoRoot, "packages/tokens/src/values.ts");

/** Rozmiary PNG z MonoriseAssets: 180 (`apple-touch-icon`), 512 i 1024 (ikona aplikacji na telefon i komputer). */
const PNG_SIZES = [180, 512, 1024];

/** Produkty z aplikacją na telefon (ADR-0110). */
const PHONE_PRODUCTS = ["avenmail", "timotime", "kivotasks"];

function fail(message) {
  console.error(`Błąd synchronizacji ikon: ${message}`);
  process.exit(1);
}

function assertNonEmptyString(value, label) {
  if (typeof value !== "string" || value.trim().length === 0) {
    fail(`Pole ${label} musi być niepustym tekstem.`);
  }
}

function assertExistingAsset(sourceDir, relPath, label) {
  assertNonEmptyString(relPath, label);
  const fullPath = resolve(sourceDir, relPath);
  const rel = relative(sourceDir, fullPath);
  if (rel.startsWith("..") || rel.includes("\0")) {
    fail(`Ścieżka ${label} (${relPath}) wychodzi poza katalog źródłowy ikon.`);
  }
  if (!existsSync(fullPath) || !statSync(fullPath).isFile()) {
    fail(`Brak pliku wskazanego w manifeście dla ${label}: ${relPath}`);
  }
  return relPath.replaceAll("\\", "/");
}

function wallpaperUrlExpr(fileName) {
  return `new URL(${JSON.stringify(`../../assets/wallpapers/${fileName}`)}, import.meta.url).href`;
}

function iconUrlExpr(relPath) {
  return `new URL(${JSON.stringify(`../../assets/icons/${relPath}`)}, import.meta.url).href`;
}

const sourceArg = process.argv[2];
if (!sourceArg) {
  fail("Podaj ścieżkę do MonoriseAssets, np. node packages/ui/scripts/sync-assets.mjs ../MonoriseAssets");
}

const assetsRoot = resolve(sourceArg);
const sourceDir = join(assetsRoot, "icons");
const wallpapersDir = join(assetsRoot, "wallpapers");
for (const dir of [sourceDir, wallpapersDir]) {
  if (!existsSync(dir) || !statSync(dir).isDirectory()) {
    fail(`Brak katalogu ${dir} (podaj katalog główny MonoriseAssets).`);
  }
}

const manifestPath = join(sourceDir, "manifest.json");
if (!existsSync(manifestPath) || !statSync(manifestPath).isFile()) {
  fail(`Brak pliku manifest.json w katalogu ${sourceDir}`);
}

let manifest;
try {
  manifest = JSON.parse(readFileSync(manifestPath, "utf8"));
} catch (error) {
  fail(`Nie udało się odczytać manifest.json: ${error instanceof Error ? error.message : String(error)}`);
}

if (!manifest || typeof manifest !== "object") {
  fail("Plik manifest.json musi zawierać obiekt JSON.");
}

if (manifest.schema !== 1) {
  fail(`Nieobsługiwana wersja schematu manifestu ikon: oczekiwano 1, otrzymano ${String(manifest.schema)}.`);
}

const { themeNames } = await import(pathToFileURL(tokensValuesPath).href);
if (!Array.isArray(themeNames) || themeNames.length === 0) {
  fail("Nie udało się wczytać listy motywów (themeNames) z packages/tokens/src/values.ts.");
}

const expectedVariants = ["brand", ...themeNames];
const expectedVariantSet = new Set(expectedVariants);
if (!Array.isArray(manifest.variants)) {
  fail("Manifest musi zawierać tablicę variants.");
}

const manifestVariantSet = new Set(manifest.variants);
if (manifestVariantSet.size !== manifest.variants.length) {
  fail("Tablica variants w manifeście zawiera powtórzone wpisy.");
}

const missingVariants = expectedVariants.filter((variant) => !manifestVariantSet.has(variant));
const extraVariants = manifest.variants.filter((variant) => !expectedVariantSet.has(variant));
if (missingVariants.length > 0 || extraVariants.length > 0) {
  const details = [];
  if (missingVariants.length > 0) details.push(`brakuje: ${missingVariants.join(", ")}`);
  if (extraVariants.length > 0) details.push(`nadmiarowe: ${extraVariants.join(", ")}`);
  fail(`Warianty w manifeście nie zgadzają się z motywami tokenów (${details.join("; ")}).`);
}

if (!Array.isArray(manifest.products) || manifest.products.length === 0) {
  fail("Manifest musi zawierać niepustą listę products.");
}

const themeNameSet = new Set(themeNames);
const productSlugsSeen = new Set();
const validatedProducts = manifest.products.map((product, index) => {
  if (!product || typeof product !== "object") {
    fail(`Pozycja products[${index}] musi być obiektem.`);
  }
  assertNonEmptyString(product.slug, `products[${index}].slug`);
  assertNonEmptyString(product.name, `products[${index}].name`);
  assertNonEmptyString(product.defaultTheme, `products[${index}].defaultTheme`);

  if (productSlugsSeen.has(product.slug)) {
    fail(`Powtórzony identyfikator produktu w manifeście: ${product.slug}.`);
  }
  productSlugsSeen.add(product.slug);

  if (!themeNameSet.has(product.defaultTheme)) {
    fail(
      `Produkt "${product.slug}" ma nieznany motyw domyślny "${product.defaultTheme}". Dozwolone motywy: ${themeNames.join(", ")}.`,
    );
  }

  if (!product.icons || typeof product.icons !== "object") {
    fail(`Produkt "${product.slug}" nie ma sekcji icons.`);
  }
  const icons = {};
  for (const variant of expectedVariants) {
    icons[variant] = assertExistingAsset(
      sourceDir,
      product.icons[variant],
      `products.${product.slug}.icons.${variant}`,
    );
  }

  if (!product.png || typeof product.png !== "object") {
    fail(`Produkt "${product.slug}" nie ma sekcji png.`);
  }
  const png = Object.fromEntries(
    PNG_SIZES.map((size) => [
      size,
      assertExistingAsset(sourceDir, product.png[String(size)], `products.${product.slug}.png.${size}`),
    ]),
  );

  // Ikona aplikacji na telefon (Expo czyta ją z manifestu w app.config.ts): kwadrat z tłem, a dla Androida pierwszy plan
  // i biała ikona powiadomień.
  const app = product.app;
  if (!app || typeof app !== "object" || !app.png || typeof app.png !== "object") {
    fail(`Produkt "${product.slug}" nie ma pełnej sekcji app (ikona aplikacji na telefon).`);
  }
  if (typeof app.backgroundColor !== "string" || !/^#[0-9a-f]{6}$/i.test(app.backgroundColor)) {
    fail(`Produkt "${product.slug}": app.backgroundColor musi być kolorem #rrggbb.`);
  }
  for (const key of ["icon", "foreground", "notification"]) {
    assertExistingAsset(sourceDir, app[key], `products.${product.slug}.app.${key}`);
    assertExistingAsset(sourceDir, app.png[key], `products.${product.slug}.app.png.${key}`);
  }

  return {
    slug: product.slug,
    name: product.name,
    defaultTheme: product.defaultTheme,
    icons,
    png,
  };
});

if (!Array.isArray(manifest.marks) || manifest.marks.length === 0) {
  fail("Manifest musi zawierać niepustą listę marks.");
}

const markSlugsSeen = new Set();
const validatedMarks = manifest.marks.map((mark, index) => {
  if (!mark || typeof mark !== "object") {
    fail(`Pozycja marks[${index}] musi być obiektem.`);
  }
  assertNonEmptyString(mark.slug, `marks[${index}].slug`);
  assertNonEmptyString(mark.name, `marks[${index}].name`);

  if (markSlugsSeen.has(mark.slug)) {
    fail(`Powtórzony identyfikator znaku w manifeście: ${mark.slug}.`);
  }
  markSlugsSeen.add(mark.slug);

  if (!mark.icons || typeof mark.icons !== "object") {
    fail(`Znak "${mark.slug}" nie ma sekcji icons.`);
  }
  const icons = {
    dark: assertExistingAsset(sourceDir, mark.icons.dark, `marks.${mark.slug}.icons.dark`),
    light: assertExistingAsset(sourceDir, mark.icons.light, `marks.${mark.slug}.icons.light`),
    mark: assertExistingAsset(sourceDir, mark.icons.mark, `marks.${mark.slug}.icons.mark`),
  };

  if (!mark.png || typeof mark.png !== "object" || !mark.png.dark || !mark.png.light) {
    fail(`Znak "${mark.slug}" nie ma pełnej sekcji png (dark i light).`);
  }
  const markPng = (tone) =>
    Object.fromEntries(
      PNG_SIZES.map((size) => [
        size,
        assertExistingAsset(sourceDir, mark.png[tone][String(size)], `marks.${mark.slug}.png.${tone}.${size}`),
      ]),
    );
  const png = { dark: markPng("dark"), light: markPng("light") };

  return {
    slug: mark.slug,
    name: mark.name,
    icons,
    png,
  };
});

if (!manifest.wordmark || typeof manifest.wordmark !== "object") {
  fail("Manifest musi zawierać sekcję wordmark.");
}
const validatedWordmark = {
  dark: assertExistingAsset(sourceDir, manifest.wordmark.dark, "wordmark.dark"),
  light: assertExistingAsset(sourceDir, manifest.wordmark.light, "wordmark.light"),
};

// Tapety: wallpapers/manifest.json, po jednej tapecie na każdy motyw tokenów
const wallpapersManifestPath = join(wallpapersDir, "manifest.json");
let wallpapersManifest;
try {
  wallpapersManifest = JSON.parse(readFileSync(wallpapersManifestPath, "utf8"));
} catch (error) {
  fail(`Nie udało się odczytać wallpapers/manifest.json: ${error instanceof Error ? error.message : String(error)}`);
}
if (wallpapersManifest?.schema !== 1) {
  fail(
    `Nieobsługiwana wersja schematu manifestu tapet: oczekiwano 1, otrzymano ${String(wallpapersManifest?.schema)}.`,
  );
}
const wallpaperEntries = wallpapersManifest.wallpapers;
if (!wallpaperEntries || typeof wallpaperEntries !== "object") {
  fail("Manifest tapet musi zawierać obiekt wallpapers.");
}
const extraWallpapers = Object.keys(wallpaperEntries).filter((theme) => !themeNameSet.has(theme));
if (extraWallpapers.length > 0) {
  fail(`Tapety dla motywów spoza tokenów: ${extraWallpapers.join(", ")}.`);
}
const validatedWallpapers = themeNames.map((theme) => {
  const entry = wallpaperEntries[theme];
  if (!entry || typeof entry !== "object") fail(`Brak tapety dla motywu ${theme}.`);
  const file = assertExistingAsset(wallpapersDir, entry.file, `wallpapers.${theme}.file`);
  if (!/^[a-z0-9-]+\.(jpg|jpeg|png|webp)$/.test(file)) {
    fail(`Tapeta motywu ${theme} musi być plikiem w katalogu wallpapers/ (otrzymano ${file}).`);
  }
  return { theme, file };
});

// Kopiowanie plików ikon (po przejściu pełnej walidacji)
rmSync(destIconsDir, { recursive: true, force: true });
mkdirSync(destIconsDir, { recursive: true });
cpSync(sourceDir, destIconsDir, { recursive: true });

// Generowanie packages/tokens/src/products.generated.ts
const productSlugUnion = validatedProducts.map((p) => JSON.stringify(p.slug)).join(" | ");
const productSlugsList = validatedProducts.map((p) => JSON.stringify(p.slug)).join(", ");
const productThemesEntries = validatedProducts
  .map((p) => `  ${JSON.stringify(p.slug)}: ${JSON.stringify(p.defaultTheme)},`)
  .join("\n");
const productNamesEntries = validatedProducts
  .map((p) => `  ${JSON.stringify(p.slug)}: ${JSON.stringify(p.name)},`)
  .join("\n");

const tokensGeneratedContent = `${GENERATED_HEADER}

import type { ThemeName } from "./values.js";

export type ProductSlug = ${productSlugUnion};

export const productSlugs = [${productSlugsList}] as const satisfies readonly ProductSlug[];

export const productThemes: Record<ProductSlug, ThemeName> = {
${productThemesEntries}
};

export const productNames: Record<ProductSlug, string> = {
${productNamesEntries}
};
`;

mkdirSync(dirname(tokensGeneratedPath), { recursive: true });
writeFileSync(tokensGeneratedPath, tokensGeneratedContent);

// Generowanie packages/ui/src/brand/icons.generated.ts
const productIconEntries = validatedProducts
  .map((p) => {
    const variantsBody = expectedVariants
      .map((variant) => `    ${JSON.stringify(variant)}: ${iconUrlExpr(p.icons[variant])},`)
      .join("\n");
    return `  ${JSON.stringify(p.slug)}: {\n${variantsBody}\n  },`;
  })
  .join("\n");

const pngSizeEntries = (urls, indent) =>
  PNG_SIZES.map((size) => `${indent}${size}: ${iconUrlExpr(urls[size])},`).join("\n");
const pngSizeType = `{ ${PNG_SIZES.map((size) => `${size}: string`).join("; ")} }`;

const productPngEntries = validatedProducts
  .map((p) => `  ${JSON.stringify(p.slug)}: {\n${pngSizeEntries(p.png, "    ")}\n  },`)
  .join("\n");

const markSlugUnion = validatedMarks.map((m) => JSON.stringify(m.slug)).join(" | ");
const markNameEntries = validatedMarks.map((m) => `  ${JSON.stringify(m.slug)}: ${JSON.stringify(m.name)},`).join("\n");
const markUrlEntries = validatedMarks
  .map(
    (m) =>
      `  ${JSON.stringify(m.slug)}: {\n    dark: ${iconUrlExpr(m.icons.dark)},\n    light: ${iconUrlExpr(m.icons.light)},\n    mark: ${iconUrlExpr(m.icons.mark)},\n  },`,
  )
  .join("\n");
const markPngEntries = validatedMarks
  .map(
    (m) =>
      `  ${JSON.stringify(m.slug)}: {\n    dark: {\n${pngSizeEntries(m.png.dark, "      ")}\n    },\n    light: {\n${pngSizeEntries(m.png.light, "      ")}\n    },\n  },`,
  )
  .join("\n");

const uiGeneratedContent = `${GENERATED_HEADER}

import type { ProductSlug, ThemeName } from "@monorise-team/tokens";

export type ProductIconVariant = "brand" | ThemeName;

export const PRODUCT_ICON_URLS: Record<ProductSlug, Record<ProductIconVariant, string>> = {
${productIconEntries}
};

export const PRODUCT_ICON_PNG_URLS: Record<ProductSlug, ${pngSizeType}> = {
${productPngEntries}
};

export type MonoriseMarkSlug = ${markSlugUnion};

export const MONORISE_MARK_NAMES: Record<MonoriseMarkSlug, string> = {
${markNameEntries}
};

export const MONORISE_MARK_URLS: Record<MonoriseMarkSlug, { dark: string; light: string; mark: string }> = {
${markUrlEntries}
};

export const MONORISE_MARK_PNG_URLS: Record<
  MonoriseMarkSlug,
  { dark: ${pngSizeType}; light: ${pngSizeType} }
> = {
${markPngEntries}
};

export const MONORISE_WORDMARK_URLS: { dark: string; light: string } = {
  dark: ${iconUrlExpr(validatedWordmark.dark)},
  light: ${iconUrlExpr(validatedWordmark.light)},
};
`;

mkdirSync(dirname(uiGeneratedPath), { recursive: true });
writeFileSync(uiGeneratedPath, uiGeneratedContent);

// Kopiowanie tapet i generowanie packages/ui/src/brand/wallpapers.generated.ts
rmSync(destWallpapersDir, { recursive: true, force: true });
mkdirSync(destWallpapersDir, { recursive: true });
for (const { file } of validatedWallpapers) {
  cpSync(join(wallpapersDir, file), join(destWallpapersDir, file));
}
const wallpapersGeneratedContent = `${WALLPAPERS_HEADER}

import type { ThemeName } from "@monorise-team/tokens";

/** Adresy tapet motywów (dolina z księżycem) z MonoriseAssets. */
export const WALLPAPER_URLS: Record<ThemeName, string> = {
${validatedWallpapers.map(({ theme, file }) => `  ${JSON.stringify(theme)}: ${wallpaperUrlExpr(file)},`).join("\n")}
};
`;
writeFileSync(wallpapersGeneratedPath, wallpapersGeneratedContent);

// Telefon rysuje ikonę z tekstu SVG (react-native-svg), a tapetę bierze jako plik z tej paczki
const phoneProducts = PHONE_PRODUCTS.map(
  (slug) => validatedProducts.find((p) => p.slug === slug) ?? fail(`Brak produktu ${slug} dla aplikacji na telefon.`),
);
const svgText = (relPath) =>
  readFileSync(join(sourceDir, relPath), "utf8")
    .replace(/>\s+</g, "><")
    // Opis dla czytnika ekranu daje `ProductIcon`; techniczna nazwa z pliku zostałaby przeczytana na głos
    .replace(/ (?:role|aria-label)="[^"]*"/g, "")
    .trim();
const mobileIconEntries = phoneProducts
  .map((p) => {
    const variants = themeNames.map((theme) => `    ${theme}: ${JSON.stringify(svgText(p.icons[theme]))},`).join("\n");
    return `  ${p.slug}: {\n${variants}\n  },`;
  })
  .join("\n");
mkdirSync(dirname(mobileIconsGeneratedPath), { recursive: true });
writeFileSync(
  mobileIconsGeneratedPath,
  `${GENERATED_HEADER}

import type { ThemeName } from "@monorise-team/tokens";

/** Produkty z aplikacją na telefon. */
export type PhoneProduct = ${phoneProducts.map((p) => JSON.stringify(p.slug)).join(" | ")};

/** Ikona produktu w kolorach każdego motywu, jako tekst SVG. */
export const PRODUCT_ICON_SVG: Record<PhoneProduct, Record<ThemeName, string>> = {
${mobileIconEntries}
};
`,
);
writeFileSync(
  mobileWallpapersGeneratedPath,
  `${WALLPAPERS_HEADER}

import type { ThemeName } from "@monorise-team/tokens";
${validatedWallpapers.map(({ theme, file }) => `import ${theme} from "@monorise-team/ui/wallpapers/${file}";`).join("\n")}
import type { ImageSourcePropType } from "react-native";

/** Tapety motywów (dolina z księżycem), te same pliki co w przeglądarce. */
export const WALLPAPERS: Record<ThemeName, ImageSourcePropType> = { ${themeNames.join(", ")} };
`,
);

// Formatowanie wygenerowanych plików Prettierem repozytorium
const generatedPaths = [
  tokensGeneratedPath,
  uiGeneratedPath,
  wallpapersGeneratedPath,
  mobileIconsGeneratedPath,
  mobileWallpapersGeneratedPath,
];
execFileSync("pnpm", ["exec", "prettier", "--write", ...generatedPaths], { cwd: repoRoot, stdio: "inherit" });

console.log(
  `Zsynchronizowano zasoby z MonoriseAssets: ${validatedProducts.length} produktów, ${validatedMarks.length} znaków marki, ${validatedWallpapers.length} tapet.`,
);

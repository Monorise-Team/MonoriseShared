import { productNames, productSlugs } from "@monorise-team/tokens";
import { MonoriseMark, MonoriseWordmark, ProductIcon, useTheme } from "@monorise-team/ui";

/** Ikony produktów Monorise w wariancie firmowym i bieżącym motywie oraz znaki marki. */
export function IconsSection() {
  const { appearance, resolvedMode } = useTheme();

  return (
    <div className="flex flex-col gap-5">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        {productSlugs.map((slug) => (
          <div
            key={slug}
            className="mr-row flex flex-col items-center gap-2 border border-border-secondary bg-bg-secondary p-3"
          >
            <div className="flex items-center gap-3">
              <ProductIcon product={slug} variant="brand" size={40} />
              <ProductIcon product={slug} variant={appearance.theme} size={40} />
            </div>
            <span className="text-xs font-medium text-text-primary">{productNames[slug]}</span>
            <span className="text-[11px] text-text-tertiary">brand / {appearance.theme}</span>
          </div>
        ))}
      </div>

      <div className="flex flex-wrap items-center gap-4">
        <MonoriseMark mark="monorise" tone={resolvedMode} size={40} />
        <MonoriseMark mark="monorise-portal" tone={resolvedMode} size={40} />
        <MonoriseMark mark="monorise-toolbox" tone={resolvedMode} size={40} />
        <MonoriseWordmark tone={resolvedMode} height={36} />
      </div>
    </div>
  );
}

import { productNames } from "@monorise-team/tokens";
import { StyleSheet, View } from "react-native";
import { SvgXml } from "react-native-svg";
import { PRODUCT_ICON_SVG, type PhoneProduct } from "./brand/icons.generated.js";
import { AppText } from "./components.js";
import { useMobileTheme } from "./theme.js";

export type { PhoneProduct } from "./brand/icons.generated.js";

export interface ProductIconProps {
  product: PhoneProduct;
  /** Szerokość i wysokość (domyślnie 32). */
  size?: number;
  /** Opis dla czytnika ekranu (domyślnie nazwa produktu); pusty tekst oznacza ikonę ozdobną. */
  alt?: string;
}

/** Ikona produktu w kolorach motywu wybranego w aplikacji, np. TimoTime w motywie Ruby. */
export function ProductIcon({ product, size = 32, alt = productNames[product] }: ProductIconProps) {
  const { name } = useMobileTheme();
  const a11y = alt ? { role: "img" as const, accessible: true, "aria-label": alt } : { "aria-hidden": true };
  return (
    <View {...a11y} style={{ width: size, height: size }}>
      <SvgXml xml={PRODUCT_ICON_SVG[product][name]} width={size} height={size} />
    </View>
  );
}

/** Ikona i nazwa produktu nad treścią ekranu albo karty, jak na ekranach w przeglądarce. */
export function ProductTitle({ product, size = 20 }: { product: PhoneProduct; size?: number }) {
  const { colors } = useMobileTheme();
  return (
    <View style={styles.title}>
      <ProductIcon product={product} size={size} alt="" />
      <AppText style={[styles.name, { color: colors.textSecondary }]}>{productNames[product]}</AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  title: { flexDirection: "row", alignItems: "center", gap: 8 },
  name: { fontSize: 14, fontWeight: "600", letterSpacing: 0.4, textTransform: "uppercase" },
});

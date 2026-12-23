import { resolveEffect } from "@monorise-team/tokens";
import { BlurTargetView, BlurView } from "expo-blur";
import { NavigationBar } from "expo-navigation-bar";
import { createContext, useContext, useRef, useState, type ComponentRef, type ReactNode, type RefObject } from "react";
import {
  Image,
  PixelRatio,
  Platform,
  StatusBar,
  StyleSheet,
  useWindowDimensions,
  View,
  type StyleProp,
  type ViewStyle,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { WALLPAPERS } from "./brand/wallpapers.generated.js";
import { androidBlur } from "./glass.js";
import { useMobileTheme } from "./theme.js";

/** Tapeta ekranu, którą rozmywają karty; Android musi znać ją wprost. */
const BackdropContext = createContext<RefObject<ComponentRef<typeof View> | null> | undefined>(undefined);

/** Android rozmywa tło wydajnie dopiero od wersji 12 (API 31). */
const CAN_BLUR = Platform.OS !== "android" || Platform.Version >= 31;

/**
 * Cały ekran: tapeta motywu z tym samym welonem co w przeglądarce, marginesy bezpieczne oraz pasek stanu i
 * przyciski systemu na dole Androida w kolorze pasującym do trybu.
 */
export function Screen({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const { colors, mode, name } = useMobileTheme();
  const window = useWindowDimensions();
  const [size, setSize] = useState({ width: window.width, height: window.height });
  const backdrop = useRef<ComponentRef<typeof View>>(null);
  return (
    <BackdropContext value={backdrop}>
      <View
        style={[styles.fill, { backgroundColor: colors.screen }]}
        onLayout={({ nativeEvent: { layout } }) => setSize({ width: layout.width, height: layout.height })}
      >
        <StatusBar barStyle={mode === "dark" ? "light-content" : "dark-content"} />
        <NavigationBar style={mode === "dark" ? "light" : "dark"} />
        <BlurTargetView ref={backdrop} style={StyleSheet.absoluteFill} aria-hidden>
          <Image source={WALLPAPERS[name]} resizeMode="cover" fadeDuration={0} style={styles.wallpaper} />
          <View
            style={[StyleSheet.absoluteFill, { backgroundImage: resolveEffect("backdrop-veil", mode, name, size) }]}
          />
        </BlurTargetView>
        <SafeAreaView style={[styles.fill, style]}>{children}</SafeAreaView>
      </View>
    </BackdropContext>
  );
}

/** Rozmyta i nasycona tapeta pod kartą, z tego samego tokenu co `backdrop-filter` w przeglądarce. */
function Glass() {
  const { blur, mode, saturation } = useMobileTheme();
  const backdrop = useContext(BackdropContext);
  // `expo-blur` w SDK 58 gubi na Androidzie siłę rozmycia podaną, zanim pozna tapetę, więc dostaje ją po ułożeniu
  // widoku. Poprawione w SDK 59; do tego czasu bez tego karta jest przezroczysta bez rozmycia.
  const [placed, setPlaced] = useState(false);
  if (Platform.OS !== "android") {
    // Na iPhonie kolory nasyca już samo szkło systemu.
    return <BlurView tint={mode} intensity={Math.min(100, blur * 2)} style={StyleSheet.absoluteFill} />;
  }
  const { intensity, blurReductionFactor } = androidBlur(blur, PixelRatio.get());
  return (
    <BlurView
      blurTarget={backdrop}
      blurMethod="dimezisBlurViewSdk31Plus"
      tint={mode}
      intensity={intensity}
      blurReductionFactor={placed ? blurReductionFactor : undefined}
      onLayout={() => setPlaced(true)}
      style={[StyleSheet.absoluteFill, { filter: [{ saturate: saturation }] }]}
    />
  );
}

export interface CardProps {
  /** Karta zajmuje resztę ekranu i przycina listę, która się w niej przewija; bez własnych marginesów. */
  fill?: boolean;
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
}

/** Pływająca szklana karta, podstawowy panel aplikacji. Leży zawsze na ekranie z `Screen`. */
export function Card({ fill = false, children, style }: CardProps) {
  const { colors, radius, shadow } = useMobileTheme();
  const rounded = { borderRadius: radius.card };
  return (
    <View style={[rounded, { boxShadow: shadow }, fill ? styles.fill : styles.card, style]}>
      <View style={[StyleSheet.absoluteFill, styles.clip, rounded]} pointerEvents="none">
        {CAN_BLUR ? <Glass /> : null}
        <View
          style={[
            StyleSheet.absoluteFill,
            rounded,
            styles.glass,
            { backgroundColor: CAN_BLUR ? colors.card : colors.cardOpaque, borderColor: colors.cardBorder },
          ]}
        />
      </View>
      {fill ? <View style={[styles.fill, styles.clip, rounded]}>{children}</View> : children}
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  clip: { overflow: "hidden" },
  wallpaper: { width: "100%", height: "100%" },
  card: { padding: 16, gap: 8 },
  glass: { borderWidth: 1 },
});

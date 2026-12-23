import { themeNames, themes } from "@monorise-team/tokens";
import Check from "lucide-react-native/icons/check";
import { Image, Pressable, StyleSheet, View } from "react-native";
import { WALLPAPERS } from "./brand/wallpapers.generated.js";
import { AppText } from "./components.js";
import { SegmentedControl } from "./forms.js";
import { useMobileTheme, type MobileAppearance, type ModePreference } from "./theme.js";

const MODES: readonly { key: ModePreference; label: string }[] = [
  { key: "light", label: "Jasny" },
  { key: "dark", label: "Ciemny" },
  { key: "system", label: "System" },
];

export interface AppearanceControlsProps {
  appearance: MobileAppearance;
  onChange: (appearance: MobileAppearance) => void;
}

/** Ustawienia wyglądu na telefonie: motyw z tapetą i tryb, z tymi samymi nazwami co w przeglądarce. */
export function AppearanceControls({ appearance, onChange }: AppearanceControlsProps) {
  const { colors, radius } = useMobileTheme();
  return (
    <View style={styles.controls}>
      <View style={styles.group}>
        <AppText variant="muted">Motyw</AppText>
        <View role="radiogroup" aria-label="Motyw" style={styles.themes}>
          {themeNames.map((name) => {
            const selected = appearance.theme === name;
            const { accent, label } = themes[name];
            return (
              <Pressable
                key={name}
                role="radio"
                aria-checked={selected}
                aria-label={label}
                onPress={() => onChange({ ...appearance, theme: name })}
                style={({ pressed }) => [
                  styles.theme,
                  { borderRadius: radius.row, borderColor: selected ? colors.accent : colors.border },
                  pressed ? styles.pressed : null,
                ]}
              >
                <View style={styles.preview}>
                  <Image source={WALLPAPERS[name]} resizeMode="cover" style={styles.wallpaper} />
                  <View style={styles.accents}>
                    {[accent.light.accent, accent.dark.accent].map((color) => (
                      <View key={color} style={[styles.accent, { backgroundColor: color }]} />
                    ))}
                  </View>
                  {selected ? (
                    <View style={[styles.check, { backgroundColor: colors.accent }]}>
                      <Check size={12} color={colors.onAccent} />
                    </View>
                  ) : null}
                </View>
                <AppText variant="muted" numberOfLines={1} style={[styles.name, { color: colors.text }]}>
                  {label}
                </AppText>
              </Pressable>
            );
          })}
        </View>
      </View>
      <View style={styles.group}>
        <AppText variant="muted">Tryb</AppText>
        <SegmentedControl
          label="Tryb"
          options={MODES}
          value={appearance.mode}
          onChange={(mode) => onChange({ ...appearance, mode })}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  controls: { gap: 16 },
  group: { gap: 8 },
  themes: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  // Trzy karty w rzędzie, a na wąskim ekranie dwie
  theme: { flexGrow: 1, flexBasis: 96, borderWidth: 2, overflow: "hidden" },
  pressed: { opacity: 0.8 },
  preview: { height: 56, overflow: "hidden" },
  wallpaper: { width: "100%", height: "100%" },
  accents: { position: "absolute", left: 8, right: 8, bottom: 8, flexDirection: "row", gap: 6 },
  accent: { flex: 1, height: 5, borderRadius: 3 },
  check: {
    position: "absolute",
    top: 6,
    right: 6,
    width: 20,
    height: 20,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
  },
  name: { paddingHorizontal: 8, paddingVertical: 7, fontWeight: "500" },
});

import { avatarColor, initials, withAlpha } from "@monorise-team/tokens";
import ArrowLeft from "lucide-react-native/icons/arrow-left";
import ChevronRight from "lucide-react-native/icons/chevron-right";
import Circle from "lucide-react-native/icons/circle";
import CircleAlert from "lucide-react-native/icons/circle-alert";
import CircleCheck from "lucide-react-native/icons/circle-check";
import Info from "lucide-react-native/icons/info";
import TriangleAlert from "lucide-react-native/icons/triangle-alert";
import { useEffect, type ComponentType, type ReactNode } from "react";
import {
  AccessibilityInfo,
  Animated,
  Pressable,
  StyleSheet,
  Text,
  useAnimatedValue,
  View,
  type StyleProp,
  type TextProps,
  type ViewStyle,
} from "react-native";
import { Card } from "./surfaces.js";
import { useMobileTheme, type MobileColors } from "./theme.js";

/** Ikona z `lucide-react-native` (te same ikony co w przeglądarce). */
export type IconComponent = ComponentType<{ color?: string; size?: number }>;

export type AppTextVariant = "title" | "heading" | "body" | "secondary" | "muted" | "caption" | "error";

const TEXT_COLOR: Record<AppTextVariant, keyof MobileColors> = {
  title: "text",
  heading: "text",
  body: "text",
  secondary: "textSecondary",
  muted: "textMuted",
  caption: "textMuted",
  error: "dangerText",
};

export interface AppTextProps extends TextProps {
  variant?: AppTextVariant;
}

/** Tekst w kolorach motywu; rośnie razem z rozmiarem czcionki ustawionym w telefonie. */
export function AppText({ variant = "body", style, ...props }: AppTextProps) {
  const { colors, textShadow } = useMobileTheme();
  const heading = variant === "title" || variant === "heading";
  return (
    <Text
      accessibilityRole={heading ? "header" : undefined}
      {...props}
      style={[text[variant], textShadow, { color: colors[TEXT_COLOR[variant]] }, style]}
    />
  );
}

export type ButtonVariant = "primary" | "outline" | "secondary" | "danger";

export interface ButtonProps {
  label: string;
  onPress: () => void;
  /** Wypełniony akcentem (primary), z obrysem (outline), sam tekst (secondary) albo niebezpieczny (danger). */
  variant?: ButtonVariant;
  /** Mały przycisk do akcji przy wierszu listy; cel dotyku nadal ma 44 punkty. */
  size?: "md" | "sm";
  /** Ikona przed tekstem. */
  icon?: IconComponent;
  disabled?: boolean;
  /** Trwa praca: przycisk nie reaguje, a czytnik ekranu mówi, że jest zajęty. */
  busy?: boolean;
  style?: StyleProp<ViewStyle>;
}

export function Button({
  label,
  onPress,
  variant = "primary",
  size = "md",
  icon: Icon,
  disabled = false,
  busy = false,
  style,
}: ButtonProps) {
  const { colors, radius } = useMobileTheme();
  const looks: Record<ButtonVariant, { background?: string; border?: string; foreground: string }> = {
    primary: { background: colors.accent, foreground: colors.onAccent },
    outline: { border: colors.border, foreground: colors.text },
    secondary: { foreground: colors.textSecondary },
    danger: { background: colors.danger, foreground: colors.onDanger },
  };
  const { background, border, foreground } = looks[variant];
  const inactive = disabled || busy;
  const small = size === "sm";
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: inactive, busy }}
      disabled={inactive}
      hitSlop={small ? { top: 6, bottom: 6 } : undefined}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        small ? styles.buttonSmall : null,
        { borderRadius: radius.control, borderColor: border ?? "transparent" },
        { backgroundColor: background ?? (pressed ? colors.pressed : "transparent") },
        pressed ? styles.pressed : null,
        inactive ? styles.inactive : null,
        style,
      ]}
    >
      {Icon ? <Icon size={small ? 15 : 18} color={foreground} /> : null}
      <Text style={[styles.buttonLabel, small ? styles.buttonLabelSmall : null, { color: foreground }]}>{label}</Text>
    </Pressable>
  );
}

export interface IconButtonProps {
  icon: IconComponent;
  /** Co robi przycisk; czyta to czytnik ekranu. */
  label: string;
  onPress: () => void;
  disabled?: boolean;
}

/** Przycisk z samą ikoną, np. powrót albo wylogowanie w nagłówku. */
export function IconButton({ icon: Icon, label, onPress, disabled = false }: IconButtonProps) {
  const { colors, radius } = useMobileTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.iconButton,
        { borderRadius: radius.control },
        pressed ? { backgroundColor: colors.pressed } : null,
        disabled ? styles.inactive : null,
      ]}
    >
      <Icon size={20} color={colors.textSecondary} />
    </Pressable>
  );
}

export type Tone = "neutral" | "accent" | "success" | "warning" | "danger";

const toneColor = (colors: MobileColors, tone: Exclude<Tone, "neutral">): string => colors[tone];

/** Mała etykieta: licznik nieprzeczytanych, stan, kategoria. */
export function Badge({ label, tone = "neutral" }: { label: string; tone?: Tone }) {
  const { colors } = useMobileTheme();
  const [background, foreground] =
    tone === "neutral"
      ? [colors.control, colors.textSecondary]
      : tone === "accent"
        ? [colors.accent, colors.onAccent]
        : [withAlpha(toneColor(colors, tone), 0.18), colors.text];
  return (
    <View style={[styles.badge, { backgroundColor: background }]}>
      <Text style={[styles.badgeLabel, { color: foreground }]}>{label}</Text>
    </View>
  );
}

export interface IconLabelProps {
  icon: IconComponent;
  label: string;
  /** Znaczenie, np. `danger` dla minionego terminu. */
  tone?: Tone;
  /** Pełne zdanie dla czytnika ekranu, gdy sam tekst nie wystarczy, np. „Termin minął: 18 grudnia”. */
  description?: string;
}

/** Ikona z krótkim tekstem pod tytułem wiersza: termin, projekt, priorytet. */
export function IconLabel({ icon: Icon, label, tone = "neutral", description }: IconLabelProps) {
  const { colors } = useMobileTheme();
  const color = tone === "neutral" ? colors.textMuted : tone === "danger" ? colors.dangerText : toneColor(colors, tone);
  return (
    <View accessible={description ? true : undefined} aria-label={description} style={styles.iconLabel}>
      <Icon size={14} color={color} />
      <AppText
        variant="muted"
        numberOfLines={2}
        style={[styles.shrink, styles.numbers, tone === "neutral" ? null : [styles.medium, { color: colors.text }]]}
      >
        {label}
      </AppText>
    </View>
  );
}

/** Inicjały osoby w stałym kolorze, tym samym co w przeglądarce. */
export function Avatar({ name, seed = name, size = 32 }: { name: string; seed?: string; size?: number }) {
  return (
    <View
      role="img"
      accessible
      aria-label={name}
      style={[styles.avatar, { width: size, height: size, borderRadius: size / 2, backgroundColor: avatarColor(seed) }]}
    >
      <Text allowFontScaling={false} style={[styles.avatarLabel, { fontSize: Math.round(size * 0.38) }]}>
        {initials(name)}
      </Text>
    </View>
  );
}

const BANNER_ICON: Record<Tone, IconComponent> = {
  neutral: Info,
  accent: Info,
  success: CircleCheck,
  warning: TriangleAlert,
  danger: CircleAlert,
};

export interface BannerProps {
  tone?: Tone;
  title?: string;
  message: string;
}

/** Komunikat na karcie, np. błąd zapisu; ostrzeżenie i błąd czytnik ekranu czyta od razu. */
export function Banner({ tone = "neutral", title, message }: BannerProps) {
  const { colors, radius } = useMobileTheme();
  const alert = tone === "warning" || tone === "danger";
  const Icon = BANNER_ICON[tone];
  const color = tone === "neutral" ? null : toneColor(colors, tone);
  return (
    <View
      role={alert ? "alert" : "status"}
      accessible
      accessibilityLiveRegion={alert ? "assertive" : "polite"}
      style={[
        styles.banner,
        {
          borderRadius: radius.row,
          borderColor: color ? withAlpha(color, 0.3) : colors.border,
          backgroundColor: color ? withAlpha(color, 0.12) : colors.control,
        },
      ]}
    >
      <Icon size={18} color={color ?? colors.textMuted} />
      <View style={styles.bannerText}>
        {title ? <AppText style={styles.strong}>{title}</AppText> : null}
        <AppText variant="secondary">{message}</AppText>
      </View>
    </View>
  );
}

export function Separator() {
  const { colors } = useMobileTheme();
  return <View style={[styles.separator, { backgroundColor: colors.separator }]} />;
}

export interface ScreenHeaderProps {
  title: string;
  /** Pod tytułem, np. osoba i firma. */
  subtitle?: string;
  /** Przed tytułem, gdy ekran nie ma powrotu, np. `ProductIcon`. */
  leading?: ReactNode;
  /** Powrót do poprzedniego ekranu. */
  onBack?: () => void;
  /** Przyciski po prawej, zwykle `IconButton`. */
  children?: ReactNode;
}

/** Nagłówek ekranu jako osobna szklana karta nad treścią. */
export function ScreenHeader({ title, subtitle, leading, onBack, children }: ScreenHeaderProps) {
  return (
    <Card style={[styles.header, onBack ? null : styles.headerPlain]}>
      {onBack ? <IconButton icon={ArrowLeft} label="Wróć" onPress={onBack} /> : leading}
      <View style={styles.headerText}>
        <AppText variant="heading" numberOfLines={1}>
          {title}
        </AppText>
        {subtitle ? (
          <AppText variant="muted" numberOfLines={1}>
            {subtitle}
          </AppText>
        ) : null}
      </View>
      {children}
    </Card>
  );
}

export interface SectionHeaderProps {
  title: string;
  /** Liczba pozycji w grupie. */
  count?: number;
  tone?: Tone;
}

/** Nagłówek grupy na liście, np. „Po terminie” z liczbą zadań. */
export function SectionHeader({ title, count, tone = "neutral" }: SectionHeaderProps) {
  return (
    <View style={styles.section}>
      <AppText variant="caption" accessibilityRole="header">
        {title}
      </AppText>
      {count === undefined ? null : <Badge label={String(count)} tone={tone} />}
    </View>
  );
}

export interface ListItemProps {
  title: string;
  /** Lewa kolumna, np. `Avatar` albo ikona stanu. */
  leading?: ReactNode;
  /** Prawa strona tytułu, np. godzina. */
  meta?: string;
  subtitle?: string;
  /** Pod tytułem, np. etykiety. */
  children?: ReactNode;
  /** Pogrubienie nieprzeczytanego. */
  unread?: boolean;
  /** Z akcją wiersz jest przyciskiem ze strzałką. */
  onPress?: () => void;
  /** Przytrzymanie, zwykle początek zaznaczania; czytnik ekranu ma je jako akcję „Zaznacz”. */
  onLongPress?: () => void;
  /** Podane w trakcie zaznaczania: wiersz jest polem wyboru ze znacznikiem zamiast strzałki. */
  selected?: boolean;
}

const LONG_PRESS = [{ name: "longpress", label: "Zaznacz" }];

/** Wiersz listy w karcie: awatar albo ikona, tytuł, podtytuł i godzina. */
export function ListItem({
  title,
  leading,
  meta,
  subtitle,
  children,
  unread = false,
  onPress,
  onLongPress,
  selected,
}: ListItemProps) {
  const { colors } = useMobileTheme();
  const selecting = selected !== undefined;
  const content = (
    <>
      {leading}
      <View style={styles.rowText}>
        <View style={styles.rowTitle}>
          <AppText numberOfLines={2} style={[styles.rowTitleText, unread ? styles.strong : null]}>
            {title}
          </AppText>
          {meta ? (
            <AppText variant="muted" style={styles.numbers}>
              {meta}
            </AppText>
          ) : null}
        </View>
        {subtitle ? (
          <AppText variant="muted" numberOfLines={2}>
            {subtitle}
          </AppText>
        ) : null}
        {children}
      </View>
      {selecting ? (
        selected ? (
          <CircleCheck size={20} color={colors.accentText} />
        ) : (
          <Circle size={20} color={colors.textMuted} />
        )
      ) : onPress ? (
        <ChevronRight size={18} color={colors.textMuted} />
      ) : null}
    </>
  );
  if (!onPress) return <View style={styles.row}>{content}</View>;
  return (
    <Pressable
      role={selecting ? "checkbox" : "button"}
      aria-checked={selected}
      accessibilityActions={onLongPress && !selecting ? LONG_PRESS : undefined}
      onAccessibilityAction={onLongPress}
      onPress={onPress}
      onLongPress={onLongPress}
      style={({ pressed }) => [
        styles.row,
        selected ? { backgroundColor: colors.selected } : pressed ? { backgroundColor: colors.pressed } : null,
      ]}
    >
      {content}
    </Pressable>
  );
}

export interface EmptyStateProps {
  icon?: IconComponent;
  title: string;
  description?: string;
  action?: ButtonProps;
}

/** Pusty stan: co tu będzie i jak to zapełnić. */
export function EmptyState({ icon: Icon, title, description, action }: EmptyStateProps) {
  const { colors } = useMobileTheme();
  return (
    <View style={styles.empty}>
      {Icon ? (
        <View style={[styles.emptyIcon, { backgroundColor: colors.control }]}>
          <Icon size={24} color={colors.textMuted} />
        </View>
      ) : null}
      <AppText variant="heading" style={styles.centered}>
        {title}
      </AppText>
      {description ? (
        <AppText variant="muted" style={styles.centered}>
          {description}
        </AppText>
      ) : null}
      {action ? <Button {...action} /> : null}
    </View>
  );
}

/** Szkielet ładowania w kształcie docelowej treści; nie miga, gdy telefon ogranicza ruch. */
export function Skeleton({ style }: { style?: StyleProp<ViewStyle> }) {
  const { colors, radius } = useMobileTheme();
  const opacity = useAnimatedValue(1);
  useEffect(() => {
    let pulse: Animated.CompositeAnimation | undefined;
    let mounted = true;
    void AccessibilityInfo.isReduceMotionEnabled().then((reduced) => {
      if (reduced || !mounted) return;
      const to = (toValue: number) =>
        Animated.timing(opacity, { toValue, duration: 1000, useNativeDriver: true, isInteraction: false });
      pulse = Animated.loop(Animated.sequence([to(0.5), to(1)]));
      pulse.start();
    });
    return () => {
      mounted = false;
      pulse?.stop();
    };
  }, [opacity]);
  return (
    <Animated.View
      aria-hidden
      style={[styles.skeleton, { borderRadius: radius.row, backgroundColor: colors.control, opacity }, style]}
    />
  );
}

export interface TabBarTab<Key extends string> {
  key: Key;
  label: string;
  icon: IconComponent;
  /** Licznik na ikonie, np. nieprzeczytane w skrzynce. */
  count?: number;
}

export interface TabBarProps<Key extends string> {
  tabs: readonly TabBarTab<Key>[];
  active: Key;
  onChange: (key: Key) => void;
}

/** Dolny pasek zakładek: odpowiednik paska bocznego z przeglądarki, jako druga szklana karta pod treścią. */
export function TabBar<Key extends string>({ tabs, active, onChange }: TabBarProps<Key>) {
  const { colors, radius } = useMobileTheme();
  return (
    <Card style={styles.tabs}>
      <View role="tablist" style={styles.tabList}>
        {tabs.map(({ key, label, icon: Icon, count = 0 }) => {
          const selected = key === active;
          const color = selected ? colors.accentText : colors.textSecondary;
          return (
            <Pressable
              key={key}
              accessibilityRole="tab"
              accessibilityState={{ selected }}
              accessibilityLabel={count > 0 ? `${label}, ${count}` : label}
              onPress={() => onChange(key)}
              style={({ pressed }) => [
                styles.tab,
                { borderRadius: radius.row },
                selected ? { backgroundColor: colors.selected } : pressed ? { backgroundColor: colors.pressed } : null,
              ]}
            >
              <Icon size={20} color={color} />
              <Text numberOfLines={1} maxFontSizeMultiplier={1.4} style={[styles.tabLabel, { color }]}>
                {label}
              </Text>
              {count > 0 ? (
                <View style={styles.tabCount}>
                  <Badge tone="accent" label={count > 99 ? "99+" : String(count)} />
                </View>
              ) : null}
            </Pressable>
          );
        })}
      </View>
    </Card>
  );
}

const text = StyleSheet.create({
  title: { fontSize: 24, lineHeight: 30, fontWeight: "600", letterSpacing: -0.3 },
  heading: { fontSize: 16, lineHeight: 22, fontWeight: "600" },
  body: { fontSize: 15, lineHeight: 21 },
  secondary: { fontSize: 14, lineHeight: 20 },
  muted: { fontSize: 13, lineHeight: 18 },
  caption: { fontSize: 11, lineHeight: 16, fontWeight: "600", letterSpacing: 0.4, textTransform: "uppercase" },
  error: { fontSize: 14, lineHeight: 20 },
});

const styles = StyleSheet.create({
  // 44 punkty to najmniejszy wygodny cel dotyku (wytyczne Apple i Google).
  button: {
    minHeight: 44,
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderWidth: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  buttonSmall: { minHeight: 32, paddingHorizontal: 10, paddingVertical: 4, gap: 6 },
  buttonLabelSmall: { fontSize: 13 },
  iconButton: { width: 44, height: 44, alignItems: "center", justifyContent: "center" },
  buttonLabel: { fontSize: 15, fontWeight: "500", textAlign: "center", flexShrink: 1 },
  pressed: { transform: [{ scale: 0.985 }], opacity: 0.9 },
  inactive: { opacity: 0.5 },
  strong: { fontWeight: "600" },
  medium: { fontWeight: "500" },
  shrink: { flexShrink: 1 },
  iconLabel: { flexDirection: "row", alignItems: "center", gap: 4, flexShrink: 1 },
  header: { flexDirection: "row", alignItems: "center", gap: 4, padding: 6, minHeight: 58 },
  headerPlain: { gap: 10, paddingLeft: 14 },
  headerText: { flex: 1, gap: 1 },
  section: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 16,
    paddingTop: 14,
    paddingBottom: 6,
  },
  centered: { textAlign: "center" },
  numbers: { fontVariant: ["tabular-nums"] },
  badge: {
    minHeight: 20,
    minWidth: 20,
    borderRadius: 10,
    paddingHorizontal: 6,
    alignItems: "center",
    justifyContent: "center",
    alignSelf: "flex-start",
  },
  badgeLabel: { fontSize: 11, fontWeight: "600", fontVariant: ["tabular-nums"] },
  avatar: { alignItems: "center", justifyContent: "center" },
  avatarLabel: { color: "#ffffff", fontWeight: "600" },
  banner: { flexDirection: "row", gap: 10, paddingHorizontal: 14, paddingVertical: 10, borderWidth: 1 },
  bannerText: { flex: 1, gap: 2 },
  separator: { height: 1 },
  row: {
    minHeight: 44,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  rowText: { flex: 1, gap: 2 },
  rowTitle: { flexDirection: "row", alignItems: "baseline", gap: 8 },
  rowTitleText: { flex: 1 },
  empty: { alignItems: "center", justifyContent: "center", gap: 8, paddingHorizontal: 24, paddingVertical: 40 },
  emptyIcon: { width: 48, height: 48, borderRadius: 16, alignItems: "center", justifyContent: "center" },
  skeleton: { height: 16 },
  tabs: { padding: 6 },
  tabList: { flexDirection: "row", gap: 4 },
  tab: { flex: 1, minHeight: 48, alignItems: "center", justifyContent: "center", gap: 3, paddingVertical: 6 },
  tabLabel: { fontSize: 11, fontWeight: "500" },
  tabCount: { position: "absolute", top: 2, left: "50%", marginLeft: 6 },
});

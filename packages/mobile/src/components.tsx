import { AuthError, OAuthError, SignInCancelledError } from "@monorise-team/auth/app";
import { useState, type ReactNode } from "react";
import {
  ActivityIndicator,
  Pressable,
  StatusBar,
  StyleSheet,
  Text,
  View,
  type StyleProp,
  type TextProps,
  type ViewStyle,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useMobileTheme, type MobileColors } from "./theme.js";

/** Cały ekran: tło motywu, marginesy bezpieczne i pasek stanu w kolorze pasującym do trybu. */
export function Screen({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const { colors, mode } = useMobileTheme();
  return (
    <SafeAreaView style={[styles.fill, { backgroundColor: colors.screen }, style]}>
      <StatusBar barStyle={mode === "dark" ? "light-content" : "dark-content"} />
      {children}
    </SafeAreaView>
  );
}

export function Card({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const { colors, radius } = useMobileTheme();
  return (
    <View
      style={[
        styles.card,
        { backgroundColor: colors.card, borderColor: colors.cardBorder, borderRadius: radius.card },
        style,
      ]}
    >
      {children}
    </View>
  );
}

export type AppTextVariant = "title" | "heading" | "body" | "muted" | "error";

const TEXT_COLOR: Record<AppTextVariant, keyof MobileColors> = {
  title: "text",
  heading: "text",
  body: "text",
  muted: "textMuted",
  error: "dangerText",
};

export interface AppTextProps extends TextProps {
  variant?: AppTextVariant;
}

/** Tekst w kolorach motywu; rośnie razem z rozmiarem czcionki ustawionym w telefonie. */
export function AppText({ variant = "body", style, ...props }: AppTextProps) {
  const { colors } = useMobileTheme();
  const heading = variant === "title" || variant === "heading";
  return (
    <Text
      accessibilityRole={heading ? "header" : undefined}
      {...props}
      style={[styles[variant], { color: colors[TEXT_COLOR[variant]] }, style]}
    />
  );
}

export interface ButtonProps {
  label: string;
  onPress: () => void;
  variant?: "primary" | "secondary" | "danger";
  disabled?: boolean;
  /** Trwa praca: przycisk nie reaguje, a czytnik ekranu mówi, że jest zajęty. */
  busy?: boolean;
  style?: StyleProp<ViewStyle>;
}

export function Button({ label, onPress, variant = "primary", disabled = false, busy = false, style }: ButtonProps) {
  const { colors, radius } = useMobileTheme();
  const [background, foreground] = {
    primary: [colors.accent, colors.onAccent],
    secondary: [colors.control, colors.text],
    danger: [colors.danger, colors.onDanger],
  }[variant];
  const inactive = disabled || busy;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: inactive, busy }}
      disabled={inactive}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        { backgroundColor: background, borderRadius: radius.control },
        pressed ? styles.pressed : null,
        inactive ? styles.inactive : null,
        style,
      ]}
    >
      <Text style={[styles.buttonLabel, { color: foreground }]}>{label}</Text>
    </Pressable>
  );
}

/** Kółko na środku ekranu, gdy dane jeszcze się pobierają. */
export function Loading({ label = "Wczytywanie" }: { label?: string }) {
  const { colors } = useMobileTheme();
  return (
    <View style={styles.loading}>
      <ActivityIndicator accessibilityLabel={label} color={colors.accent} />
    </View>
  );
}

export interface NoticeProps {
  title: string;
  text: string;
  action?: { label: string; onPress: () => void; busy?: boolean };
}

/** Karta z wyjaśnieniem zamiast treści ekranu, np. „Brak dostępu do KivoTasks”. */
export function Notice({ title, text, action }: NoticeProps) {
  return (
    <Card style={styles.notice}>
      <AppText variant="title">{title}</AppText>
      <AppText variant="muted">{text}</AppText>
      {action ? <Button {...action} /> : null}
    </Card>
  );
}

/** Komunikat po nieudanym logowaniu; `null`, gdy osoba sama zamknęła ekran logowania. */
function signInError(error: unknown): string | null {
  if (error instanceof SignInCancelledError) return null;
  if (error instanceof AuthError) return error.message;
  if (error instanceof OAuthError) return "Nie udało się zalogować. Spróbuj ponownie.";
  return "Brak połączenia z Monorise. Sprawdź internet i spróbuj ponownie.";
}

export interface SignInCardProps {
  /** Nazwa produktu, np. `productNames.kivotasks`. */
  product: string;
  /** Zwykle `session.signIn` z `createAppSession`. */
  onSignIn: () => Promise<void>;
}

/** Ekran przed zalogowaniem, taki sam we wszystkich aplikacjach. */
export function SignInCard({ product, onSignIn }: SignInCardProps) {
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function start() {
    setBusy(true);
    setError(null);
    try {
      await onSignIn();
    } catch (reason) {
      setError(signInError(reason));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card style={styles.signIn}>
      <AppText variant="title">Zaloguj się do {product}</AppText>
      <AppText variant="muted">Logujesz się kontem Monorise, tym samym co w przeglądarce.</AppText>
      {error ? (
        <AppText variant="error" accessibilityRole="alert">
          {error}
        </AppText>
      ) : null}
      <Button label={busy ? "Logowanie…" : "Zaloguj się kontem Monorise"} busy={busy} onPress={() => void start()} />
    </Card>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  card: { borderWidth: 1, padding: 16, gap: 8 },
  title: { fontSize: 20, fontWeight: "600" },
  heading: { fontSize: 16, fontWeight: "600" },
  body: { fontSize: 15 },
  muted: { fontSize: 13 },
  error: { fontSize: 14 },
  // 44 punkty to najmniejszy wygodny cel dotyku (wytyczne Apple i Google).
  button: { minHeight: 44, paddingHorizontal: 16, paddingVertical: 10, alignItems: "center", justifyContent: "center" },
  buttonLabel: { fontSize: 15, fontWeight: "600", textAlign: "center" },
  pressed: { opacity: 0.8 },
  inactive: { opacity: 0.45 },
  loading: { flex: 1, alignItems: "center", justifyContent: "center", padding: 24 },
  notice: { margin: 16, marginTop: 32, padding: 20, gap: 12 },
  signIn: { margin: 16, marginTop: 80, padding: 20, gap: 12 },
});

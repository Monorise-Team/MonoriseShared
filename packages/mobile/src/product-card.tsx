import { AuthError, OAuthError, SignInCancelledError, type SignInOptions } from "@monorise-team/auth/app";
import { productNames } from "@monorise-team/tokens";
import ScanQrCode from "lucide-react-native/icons/scan-qr-code";
import { useState, type ReactNode } from "react";
import { ScrollView, StyleSheet, View } from "react-native";
import { ProductTitle, type PhoneProduct } from "./brand.js";
import { AppText, Banner, Button, Skeleton, type BannerProps, type ButtonProps } from "./components.js";
import { Card } from "./surfaces.js";

/** Karta na środku ekranu z ikoną i nazwą produktu: logowanie, wczytywanie, brak dostępu. */
export function ProductCard({ product, children }: { product: PhoneProduct; children: ReactNode }) {
  return (
    <ScrollView style={styles.scroll} contentContainerStyle={styles.center} alwaysBounceVertical={false}>
      <Card style={styles.card}>
        <ProductTitle product={product} />
        {children}
      </Card>
    </ScrollView>
  );
}

/** Ekran początkowy, gdy sesja i dane jeszcze się wczytują. */
export function LoadingCard({ product }: { product: PhoneProduct }) {
  return (
    <ProductCard product={product}>
      <View accessible aria-busy aria-label={`Wczytywanie ${productNames[product]}`} style={styles.lines}>
        <Skeleton style={styles.lineTitle} />
        <Skeleton />
        <Skeleton style={styles.lineShort} />
        <Skeleton style={styles.lineButton} />
      </View>
    </ProductCard>
  );
}

export interface NoticeCardProps extends BannerProps {
  product: PhoneProduct;
  /** Nagłówek, np. „Brak dostępu do KivoTasks”. */
  heading: string;
  /** Osoba i firma, np. „Jan Kowalski · Acme”. */
  person?: string;
  /** Pierwszy przycisk jest główny, kolejne spokojne. */
  actions?: readonly Omit<ButtonProps, "variant">[];
}

/** Wyjaśnienie zamiast treści aplikacji: brak dostępu, błąd wczytania, za stara wersja. */
export function NoticeCard({ product, heading, person, actions = [], ...banner }: NoticeCardProps) {
  return (
    <ProductCard product={product}>
      <View style={styles.heading}>
        <AppText variant="title">{heading}</AppText>
        {person ? <AppText variant="muted">{person}</AppText> : null}
      </View>
      <Banner {...banner} />
      {actions.length > 0 ? (
        <View style={styles.actions}>
          {actions.map((action, index) => (
            <Button key={action.label} {...action} variant={index === 0 ? "primary" : "secondary"} />
          ))}
        </View>
      ) : null}
    </ProductCard>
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
  product: PhoneProduct;
  /** Jedno albo dwa zdania o produkcie, takie jak na ekranie logowania w przeglądarce. */
  description?: string;
  /** Zwykle `session.signIn` z `createAppSession`. */
  onSignIn: (options?: SignInOptions) => Promise<void>;
  /**
   * Skaner z `createQrScanner` (`@monorise-team/mobile/scanner`): treść kodu QR albo `null`, gdy osoba go
   * zamknęła. Bez skanera karta nie pokazuje przycisku „Zaloguj kodem QR”.
   */
  onScanQrCode?: (() => Promise<string | null>) | undefined;
}

/** Ekran przed zalogowaniem, taki sam we wszystkich aplikacjach. */
export function SignInCard({
  product,
  description = "Logujesz się kontem Monorise, tym samym co w przeglądarce.",
  onSignIn,
  onScanQrCode,
}: SignInCardProps) {
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<"account" | "qr" | null>(null);

  async function start(options?: SignInOptions) {
    setBusy(options ? "qr" : "account");
    setError(null);
    try {
      await onSignIn(options);
    } catch (reason) {
      setError(signInError(reason));
    } finally {
      setBusy(null);
    }
  }

  // Podczas skanowania przyciski działają: iPhone nie mówi, że ktoś zsunął okno skanera.
  async function scan(onScan: () => Promise<string | null>) {
    setError(null);
    let qrCode: string | null;
    try {
      qrCode = await onScan();
    } catch (reason) {
      setError(signInError(reason));
      return;
    }
    if (qrCode !== null) await start({ qrCode });
  }

  return (
    <ProductCard product={product}>
      <AppText variant="title">Zaloguj się do {productNames[product]}</AppText>
      <AppText variant="secondary">{description}</AppText>
      {error ? <Banner tone="danger" message={error} /> : null}
      <Button
        label={busy === "account" ? "Logowanie…" : "Zaloguj się kontem Monorise"}
        busy={busy === "account"}
        disabled={busy === "qr"}
        onPress={() => void start()}
      />
      {onScanQrCode ? (
        <View style={styles.qr}>
          <Button
            label={busy === "qr" ? "Logowanie…" : "Zaloguj kodem QR"}
            variant="outline"
            icon={ScanQrCode}
            busy={busy === "qr"}
            disabled={busy === "account"}
            onPress={() => void scan(onScanQrCode)}
          />
          <AppText variant="muted">
            Kod zobaczysz na komputerze: otwórz tam swoje konto Monorise i wybierz „Zaloguj telefon”.
          </AppText>
        </View>
      ) : null}
    </ProductCard>
  );
}

const styles = StyleSheet.create({
  scroll: { flex: 1 },
  center: { flexGrow: 1, justifyContent: "center", alignItems: "center", padding: 24 },
  card: { width: "100%", maxWidth: 448, padding: 28, gap: 16 },
  heading: { gap: 4 },
  lines: { gap: 12 },
  lineTitle: { height: 28, width: "66%" },
  lineShort: { width: "83%" },
  lineButton: { height: 44, marginTop: 8 },
  qr: { gap: 8 },
  actions: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
});

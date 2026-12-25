/**
 * Skaner kodu QR do logowania (ADR-0126). Osobna ścieżka (`@monorise-team/mobile/scanner`), żeby aplikacja bez
 * skanera nie musiała instalować `expo-camera`. Aparat obsługuje skaner systemowy, więc aplikacja nie dostaje
 * obrazu, tylko treść kodu, i niczego nie zapisuje.
 */
import { AuthError } from "@monorise-team/auth/app";
import { Camera, CameraView } from "expo-camera";
import { Platform } from "react-native";

/** Otwiera skaner i zwraca treść kodu QR albo `null`, gdy osoba go zamknęła. */
export type ScanQrCode = () => Promise<string | null>;

/** Tyle iPhone chowa okno skanera. Przeglądarka z logowaniem nie otworzy się nad znikającym oknem. */
const IOS_CLOSING_MS = 600;

/** Kod błędu `expo-camera` na Androidzie po zamknięciu skanera. */
const CANCELLED = "ERR_BARCODE_SCANNING_CANCELLED";

/**
 * Skaner dla `SignInCard`. Utwórz go raz, obok sesji. `undefined` oznacza telefon bez skanera systemowego, np.
 * Androida bez usług Google: wtedy zostaje zwykłe logowanie.
 */
export function createQrScanner(): ScanQrCode | undefined {
  if (!CameraView.isModernBarcodeScannerAvailable) return undefined;
  const ios = Platform.OS === "ios";
  let opening = false;
  /** Kończy poprzednie skanowanie: iPhone nie mówi aplikacji, że ktoś zsunął okno skanera. */
  let abandon: (() => void) | undefined;

  return async function scanQrCode() {
    // Drugie stuknięcie, zanim skaner się pokaże.
    if (opening) return null;
    opening = true;
    abandon?.();

    let finish!: (content: string | null) => void;
    const scanned = new Promise<string | null>((resolve) => {
      finish = resolve;
    });
    abandon = () => finish(null);
    const subscription = CameraView.onModernBarcodeScanned(({ data }) => finish(data));
    try {
      try {
        // Na Androidzie skanuje aplikacja Google, więc nasza nie potrzebuje zgody na aparat.
        if (ios && !(await Camera.requestCameraPermissionsAsync()).granted) {
          throw new AuthError(
            "PERMISSION_DENIED",
            "Aplikacja nie ma dostępu do aparatu. Włącz go w ustawieniach telefonu albo zaloguj się kontem Monorise.",
          );
        }
        // iPhone odpowiada od razu po otwarciu skanera, a Android dopiero po zeskanowaniu albo zamknięciu.
        await CameraView.launchScanner({ barcodeTypes: ["qr"] });
      } finally {
        opening = false;
      }
      const content = await scanned;
      if (ios && content !== null) {
        await CameraView.dismissScanner();
        await new Promise<void>((resolve) => setTimeout(() => resolve(), IOS_CLOSING_MS));
      }
      return content;
    } catch (error) {
      if (error instanceof AuthError) throw error;
      if ((error as { code?: unknown } | null)?.code === CANCELLED) return null;
      throw new AuthError(
        "UNAUTHENTICATED",
        "Nie udało się otworzyć skanera. Spróbuj ponownie za chwilę albo zaloguj się kontem Monorise.",
        { cause: error },
      );
    } finally {
      subscription.remove();
    }
  };
}

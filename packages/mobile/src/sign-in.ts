import { createAppSignIn, type SignInProvider } from "@monorise-team/auth/app";
import * as Crypto from "expo-crypto";
import * as Linking from "expo-linking";
import * as WebBrowser from "expo-web-browser";

export interface ExpoSignInOptions {
  /** Adres logowania Core, np. `https://auth.monorise.studio`. */
  issuer: string;
  /** Klient aplikacji na telefon z Core, np. `kivotasks-mobile`. */
  clientId: string;
  /** Schemat adresu aplikacji z `app.config.ts`, np. `kivotasks`. */
  scheme: string;
  /** API, do których aplikacja dostanie tokeny; pierwsze to API produktu, zwykle dalej Core API. */
  resources: readonly [string, ...string[]];
}

/**
 * Logowanie kontem Monorise na telefonie (RFC 8252): ekran logowania Core otwiera się w przeglądarce systemowej
 * (ASWebAuthenticationSession na iOS, Custom Tabs na Androidzie), a aplikacja nigdy nie widzi hasła. Powrót idzie
 * pod `<scheme>://oauth/callback`, a w Expo Go pod adres `exp://` serwera Metro.
 */
export function createExpoSignIn({ issuer, clientId, scheme, resources }: ExpoSignInOptions): SignInProvider {
  return createAppSignIn({
    issuer,
    clientId,
    resources,
    redirectUri: Linking.createURL("oauth/callback", { scheme }),
    platform: {
      async openSignIn(url, redirectUri) {
        const result = await WebBrowser.openAuthSessionAsync(url, redirectUri);
        return result.type === "success" && "url" in result ? result.url : null;
      },
      randomBytes: (size) => Crypto.getRandomValues(new Uint8Array(size)),
      sha256: async (data) =>
        // Kopia, bo expo-crypto przyjmuje tylko zwykły ArrayBuffer.
        new Uint8Array(await Crypto.digest(Crypto.CryptoDigestAlgorithm.SHA256, new Uint8Array(data))),
    },
  });
}

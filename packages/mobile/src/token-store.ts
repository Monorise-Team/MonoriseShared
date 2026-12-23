import type { TokenStore } from "@monorise-team/auth/app";
import * as SecureStore from "expo-secure-store";

/** Token nie przechodzi z kopią zapasową na inny telefon i jest dostępny tylko przy odblokowanym ekranie. */
const OPTIONS: SecureStore.SecureStoreOptions = {
  keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
};

/**
 * Token odświeżania w systemowym sejfie telefonu: Keychain na iOS, Keystore na Androidzie (ADR-0050).
 *
 * @param key nazwa wpisu, osobna dla każdej aplikacji, np. `kivotasks.refresh-token`
 */
export function createSecureTokenStore(key: string): TokenStore {
  return {
    async read() {
      try {
        return await SecureStore.getItemAsync(key, OPTIONS);
      } catch {
        // Nieczytelny wpis (np. po odtworzeniu telefonu z kopii) oznacza ponowne logowanie, a nie zawieszoną aplikację.
        return null;
      }
    },
    async write(refreshToken) {
      if (refreshToken === null) await SecureStore.deleteItemAsync(key, OPTIONS);
      else await SecureStore.setItemAsync(key, refreshToken, OPTIONS);
    },
  };
}

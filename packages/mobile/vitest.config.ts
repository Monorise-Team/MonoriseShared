import { defineConfig } from "vitest/config";

export default defineConfig({
  // Testy rysują ekrany w przeglądarce: react-native-web i pliki `.web.js` zamiast natywnych elementów telefonu.
  resolve: {
    alias: {
      "react-native": "react-native-web",
      // Wersja `.web` react-native-svg szuka rejestru obrazów, którego React Native już nie instaluje.
      "@react-native/assets-registry/registry": "react-native-web/dist/modules/AssetRegistry",
    },
    mainFields: ["module", "main"],
    extensions: [".web.js", ".js", ".ts", ".tsx", ".json"],
  },
  test: {
    environment: "jsdom",
    server: {
      deps: { inline: [/react-native-safe-area-context/, /react-native-svg/, /lucide-react-native/, /expo-blur/] },
    },
  },
});

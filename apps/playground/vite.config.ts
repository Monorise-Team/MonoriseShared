import { fileURLToPath } from "node:url";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

/** Biblioteki dla telefonu mają osobne pliki `.web.js` na przeglądarkę. */
const extensions = [".web.js", ".mjs", ".js", ".ts", ".tsx", ".json"];

const alias = {
  "react-native": "react-native-web",
  "expo-navigation-bar": fileURLToPath(new URL("src/navigation-bar.ts", import.meta.url)),
  // Wersja `.web` react-native-svg szuka rejestru obrazów, którego React Native już nie instaluje.
  "@react-native/assets-registry/registry": "react-native-web/dist/modules/AssetRegistry",
};

export default defineConfig({
  plugins: [react(), tailwindcss()],
  // Elementy ekranów telefonu (`@monorise-team/mobile/ui`) rysuje w przeglądarce react-native-web.
  resolve: { alias, extensions },
  // Animacje react-native-web przy zatrzymaniu sięgają po `global`, którego przeglądarka nie ma.
  define: { global: "globalThis" },
  // react-native-svg importuje moduły natywne, których react-native-web nie ma; w przeglądarce ich nie używa.
  optimizeDeps: { rolldownOptions: { resolve: { extensions }, shimMissingExports: true } },
  build: { rolldownOptions: { shimMissingExports: true } },
});

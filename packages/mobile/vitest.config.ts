import { defineConfig } from "vitest/config";

export default defineConfig({
  // Testy rysują ekrany w przeglądarce: react-native-web i pliki `.web.js` zamiast natywnych elementów telefonu.
  resolve: {
    alias: { "react-native": "react-native-web" },
    mainFields: ["module", "main"],
    extensions: [".web.js", ".js", ".ts", ".tsx", ".json"],
  },
  test: {
    environment: "jsdom",
    server: { deps: { inline: [/react-native-safe-area-context/] } },
  },
});

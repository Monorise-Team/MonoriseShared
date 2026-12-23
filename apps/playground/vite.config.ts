import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

/** Biblioteki dla telefonu mają osobne pliki `.web.js` na przeglądarkę. */
const extensions = [".web.js", ".mjs", ".js", ".ts", ".tsx", ".json"];

export default defineConfig({
  plugins: [react(), tailwindcss()],
  // Elementy ekranów telefonu (`@monorise-team/mobile/ui`) rysuje w przeglądarce react-native-web.
  resolve: { alias: { "react-native": "react-native-web" }, extensions },
  optimizeDeps: { rolldownOptions: { resolve: { extensions } } },
});

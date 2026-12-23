import { monorise } from "@monorise-team/config/eslint";

export default monorise({
  ignores: ["src/generated/**", "src/admin/generated/**"],
  tsconfigRootDir: import.meta.dirname,
});

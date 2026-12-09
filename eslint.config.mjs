import { defineConfig, globalIgnores } from "eslint/config";
import next from "eslint-config-next";

export default defineConfig([
  ...next,
  globalIgnores([".next/**", "node_modules/**", "storage/**"]),
  { rules: { "react/no-unescaped-entities": "off", "react-hooks/set-state-in-effect": "off" } }, // data hooks legitimately seed form state from fetched data
]);

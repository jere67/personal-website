import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

export default defineConfig([
  ...nextVitals,
  ...nextTs,
  // .playwright-mcp holds local browser-test scripts and captures; it is not part of the site.
  globalIgnores([".next/**", "out/**", "build/**", "next-env.d.ts", ".playwright-mcp/**"]),
]);

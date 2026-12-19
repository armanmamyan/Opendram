import js from "@eslint/js";
import eslintPluginPrettier from "eslint-plugin-prettier/recommended";
import globals from "globals";
import reactHooks from "eslint-plugin-react-hooks";
import reactRefresh from "eslint-plugin-react-refresh";
import tseslint from "typescript-eslint";

/**
 * Renderer boundary: the window is plain React and only talks to
 * `window.casp`. Any import that would pull Node, Electron or the engine's
 * Node-side modules into the renderer is a lint error.
 */
const forbiddenInRenderer = [
  {
    name: "electron",
    message: "The renderer is sandboxed. Use window.casp.invoke().",
  },
  {
    name: "fs",
    message: "No filesystem in the renderer. Ask the engine via window.casp.",
  },
  {
    name: "node:fs",
    message: "No filesystem in the renderer. Ask the engine via window.casp.",
  },
  { name: "path", message: "No Node modules in the renderer." },
  { name: "node:path", message: "No Node modules in the renderer." },
  {
    name: "@apollo/engine",
    allowTypeImports: true,
    message:
      "Only types from @apollo/engine; values must come from @apollo/engine/schema.",
  },
  {
    name: "@apollo/engine/serve",
    message: "The engine transport is main-process only.",
  },
];

export default tseslint.config(
  {
    ignores: [
      "out",
      "dist",
      "node_modules",
      "**/node_modules",
      ".agents",
      "scripts/cloudflare-deploy-redirect.mjs",
    ],
  },
  {
    extends: [js.configs.recommended, ...tseslint.configs.recommended],
    files: ["**/*.{ts,tsx}"],
    languageOptions: {
      ecmaVersion: 2020,
      globals: globals.browser,
    },
    plugins: {
      "react-hooks": reactHooks,
      "react-refresh": reactRefresh,
    },
    rules: {
      ...reactHooks.configs.recommended.rules,
      "react-refresh/only-export-components": [
        "warn",
        { allowConstantExport: true },
      ],
      "@typescript-eslint/no-unused-vars": "off",
    },
  },
  {
    files: ["src/renderer/**/*.{ts,tsx}", "src/preload/**/*.ts"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          paths: forbiddenInRenderer,
          patterns: [
            {
              group: [
                "@apollo/engine/serve",
                "**/packages/engine/src/vault/**",
                "**/packages/engine/src/exports/**",
                "**/packages/engine/src/seed/**",
                "**/packages/engine/src/cli/**",
              ],
              message:
                "Only engine types (schema/protocol) may reach the renderer.",
            },
          ],
        },
      ],
      "no-restricted-globals": [
        "error",
        { name: "require", message: "No require() in the renderer." },
      ],
    },
  },
  {
    // The preload legitimately imports electron; keep the rest of the guard.
    files: ["src/preload/**/*.ts"],
    rules: {
      "no-restricted-imports": [
        "error",
        { paths: forbiddenInRenderer.filter((p) => p.name !== "electron") },
      ],
    },
  },
  eslintPluginPrettier,
);

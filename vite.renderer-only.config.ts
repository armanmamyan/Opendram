import path from "node:path";
import { fileURLToPath } from "node:url";
import tailwindcss from "@tailwindcss/vite";
import viteReact from "@vitejs/plugin-react";
import { defineConfig } from "vite";

/**
 * Renderer in a plain browser (Phase B workflow). `window.casp` is absent, so
 * the client falls back to the HTTP dev bridge (`yarn bridge`) which runs the
 * real engine on 127.0.0.1:4310.
 */
const appDir = path.dirname(fileURLToPath(import.meta.url));
const uiSrc = path.resolve(appDir, "./packages/ui/src");
const kitSrc = path.resolve(appDir, "./packages/kit/src");
const protocolSrc = path.resolve(appDir, "./packages/protocol/src");
const engineSrc = path.resolve(appDir, "./packages/engine/src");
const rendererSrc = path.join(appDir, "src/renderer");

export default defineConfig({
  root: rendererSrc,
  server: { port: 8090, strictPort: true },
  plugins: [viteReact(), tailwindcss()],
  resolve: {
    dedupe: [
      "react",
      "react-dom",
      "react/jsx-runtime",
      "react/jsx-dev-runtime",
    ],
    alias: [
      { find: "@/lib/utils", replacement: path.join(uiSrc, "lib/utils.ts") },
      {
        find: "@/components/ui",
        replacement: path.join(uiSrc, "components/ui"),
      },
      {
        find: "@/hooks/use-mobile",
        replacement: path.join(uiSrc, "hooks/use-mobile.tsx"),
      },
      { find: /^@apollo\/kit$/, replacement: path.join(kitSrc, "index.ts") },
      {
        find: /^@apollo\/protocol$/,
        replacement: path.join(protocolSrc, "index.ts"),
      },
      {
        find: /^@apollo\/ui\/styles\.css$/,
        replacement: path.join(uiSrc, "styles.css"),
      },
      { find: /^@apollo\/ui$/, replacement: path.join(uiSrc, "index.ts") },
      {
        find: /^@apollo\/engine\/schema$/,
        replacement: path.join(engineSrc, "schema/index.ts"),
      },
      {
        find: /^@apollo\/engine\/deal$/,
        replacement: path.join(engineSrc, "deal/index.ts"),
      },
      {
        find: /^@apollo\/engine\/protocol$/,
        replacement: path.join(engineSrc, "protocol/index.ts"),
      },
      {
        find: /^@apollo\/engine$/,
        replacement: path.join(engineSrc, "index.ts"),
      },
      { find: "@renderer", replacement: rendererSrc },
    ],
  },
});

import { builtinModules } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { supabaseBundles } from "./scripts/supabase-bundles.ts";

/** Electron and Node builtins must stay external in main/preload; supplying our own rollupOptions drops the defaults. */
const NODE_EXTERNALS = [
  "electron",
  /^electron\/.+/,
  ...builtinModules.flatMap((m) => [m, `node:${m}`]),
];
import tailwindcss from "@tailwindcss/vite";
import viteReact from "@vitejs/plugin-react";
import { defineConfig, externalizeDepsPlugin } from "electron-vite";

const appDir = path.dirname(fileURLToPath(import.meta.url));
const uiSrc = path.resolve(appDir, "./packages/ui/src");
const kitSrc = path.resolve(appDir, "./packages/kit/src");
const protocolSrc = path.resolve(appDir, "./packages/protocol/src");
const engineSrc = path.resolve(appDir, "./packages/engine/src");
const rendererSrc = path.join(appDir, "src/renderer");

/** Shared aliases so `@/components/ui/*` from @apollo/ui resolves in every target. */
const uiAliases = [
  { find: "@/lib/utils", replacement: path.join(uiSrc, "lib/utils.ts") },
  { find: "@/components/ui", replacement: path.join(uiSrc, "components/ui") },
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
    find: /^@apollo\/engine\/kyc$/,
    replacement: path.join(engineSrc, "kyc/index.ts"),
  },
  {
    find: /^@apollo\/engine\/serve$/,
    replacement: path.join(engineSrc, "protocol/serve.ts"),
  },
  { find: /^@apollo\/engine$/, replacement: path.join(engineSrc, "index.ts") },
];

/**
 * pdfkit loads its built-in faces with `require("#standard-fonts/…")`.
 * That package import only resolves while the file still lives in
 * node_modules/pdfkit. Once the engine is bundled, Node looks next to the
 * chunk and PDFDocument throws, which the engine reports as an unexpected error.
 * Inline the font modules so the packaged app can still build a PDF.
 */
function bundlePdfkitStandardFonts() {
  return {
    name: "bundle-pdfkit-standard-fonts",
    transform(code: string, id: string) {
      const file = id.split("?")[0] ?? id;
      if (!file.endsWith(`${path.sep}pdfkit.node.mjs`)) return null;
      const fontDir = path.resolve(path.dirname(file), "standard-fonts");
      const names = new Set<string>();
      const replaced = code
        .replace(
          /require\$1\('#standard-fonts\/([A-Za-z]+)'\)/g,
          (_match, name: string) => {
            names.add(name);
            return `__pdfkitStdFont_${name}`;
          },
        )
        .replace(
          /const require\$1 = createRequire\(import\.meta\.url\);\n/,
          "",
        );
      if (names.size === 0) return null;
      const imports = [...names]
        .map((name) => {
          const fontFile = path.join(fontDir, `${name}.cjs`);
          return `import __pdfkitStdFont_${name} from ${JSON.stringify(fontFile)};`;
        })
        .join("\n");
      return { code: `${imports}\n${replaced}`, map: null };
    },
  };
}

/**
 * Build guard: the renderer must never resolve Node builtins, Electron, or the
 * engine's Node-side modules. A hit is a build failure, not a warning.
 */
function rendererBoundaryTrap() {
  const banned = /^(node:|fs$|path$|os$|crypto$|electron$|child_process$|url$)/;
  const bannedEngineDirs = /packages\/engine\/src\/(vault|exports|seed|cli)\//;
  return {
    name: "casp-renderer-boundary",
    enforce: "pre" as const,
    resolveId(source: string, importer: string | undefined) {
      if (banned.test(source)) {
        throw new Error(
          `Renderer boundary: "${source}" imported by ${importer ?? "?"}. The window is sandboxed; use window.casp.invoke().`,
        );
      }
      return null;
    },
    load(id: string) {
      if (bannedEngineDirs.test(id)) {
        throw new Error(
          `Renderer boundary: engine module ${id} reached the renderer. Import types from @apollo/engine or values from @apollo/engine/schema or @apollo/engine/deal only.`,
        );
      }
      return null;
    },
  };
}

/**
 * index.html allows loopback connections for the dev server, HMR and the
 * browser dev bridge. A built renderer only talks to main over IPC, so the
 * production CSP drops them.
 */
function productionCsp() {
  return {
    name: "casp-production-csp",
    apply: "build" as const,
    transformIndexHtml(html: string) {
      const next = html.replace(/connect-src [^;"]*/, "connect-src 'self'");
      if (next === html)
        throw new Error(
          "productionCsp: connect-src directive not found in index.html",
        );
      return next;
    },
  };
}

export default defineConfig({
  main: {
    plugins: [
      supabaseBundles(appDir),
      externalizeDepsPlugin({ exclude: ["@apollo/engine"] }),
    ],
    resolve: { alias: uiAliases },
    build: {
      rollupOptions: {
        external: NODE_EXTERNALS,
        plugins: [bundlePdfkitStandardFonts()],
        input: {
          index: path.join(appDir, "src/main/index.ts"),
          "engine-worker": path.join(appDir, "src/main/engine-worker.ts"),
        },
      },
    },
  },
  preload: {
    plugins: [externalizeDepsPlugin()],
    build: {
      rollupOptions: {
        external: NODE_EXTERNALS,
        input: { index: path.join(appDir, "src/preload/index.ts") },
        output: { format: "cjs", entryFileNames: "[name].cjs" },
      },
    },
  },
  renderer: {
    root: rendererSrc,
    plugins: [
      rendererBoundaryTrap(),
      productionCsp(),
      viteReact(),
      tailwindcss(),
    ],
    resolve: {
      dedupe: [
        "react",
        "react-dom",
        "react/jsx-runtime",
        "react/jsx-dev-runtime",
      ],
      alias: [
        // Only the *types* of the engine may reach the renderer. Anything that
        // pulls Node modules in is a build error by design.
        ...uiAliases,
        { find: "@renderer", replacement: rendererSrc },
      ],
    },
    build: {
      rollupOptions: { input: { index: path.join(rendererSrc, "index.html") } },
    },
  },
});

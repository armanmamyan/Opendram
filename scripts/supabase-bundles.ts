import { build, type Plugin } from "esbuild";
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import type { Plugin as VitePlugin } from "vite";

export function supabaseBundles(appDir: string): VitePlugin {
  const suffixes = ["?supabase-function", "?neon-function"];
  const engine = path.join(appDir, "packages/engine");
  const functions = path.join(appDir, "supabase/functions");
  const desktopOnly: Plugin = {
    name: "supabase-engine",
    setup(builder) {
      builder.onResolve({ filter: /^\.\/secrets\.ts$/ }, (args) =>
        args.importer === path.join(appDir, "src/main/sumsub.ts")
          ? { path: path.join(functions, "secrets.ts") }
          : undefined,
      );
      builder.onResolve({ filter: /^\.\.\/exports\/index\.ts$/ }, (args) =>
        args.resolveDir === path.join(engine, "src/protocol")
          ? { path: path.join(functions, "desktop-exports.ts") }
          : undefined,
      );
    },
  };

  return {
    name: "opendram-supabase-bundles",
    enforce: "pre",
    resolveId(id, importer) {
      if (suffixes.some((suffix) => id.endsWith(suffix)) && importer)
        return path.resolve(path.dirname(importer), id);
      return null;
    },
    async load(id) {
      const suffix = suffixes.find((value) => id.endsWith(value));
      if (!suffix) return null;
      const entry = id.slice(0, -suffix.length);
      const packRoot = path.join(engine, "resources/packs");
      const packs = Object.fromEntries(
        await Promise.all(
          (await readdir(packRoot))
            .filter((name) => name.endsWith(".yaml"))
            .map(async (name) => {
              const file = path.join(packRoot, name);
              this.addWatchFile(file);
              return [name, await readFile(file, "utf8")];
            }),
        ),
      );
      const bundle = await build({
        entryPoints: [entry],
        platform: "node",
        format: "esm",
        target: suffix === "?neon-function" ? "node24" : "es2022",
        bundle: true,
        minify: true,
        metafile: true,
        write: false,
        external: ["npm:*", "node:*"],
        plugins: [desktopOnly],
        banner: entry.endsWith("/workspace.ts")
          ? {
              js: `
          import { createRequire } from "node:module";
          import { mkdirSync, writeFileSync } from "node:fs";
          import { fileURLToPath } from "node:url";
          import { dirname } from "node:path";
          const __filename = fileURLToPath(import.meta.url);
          const __dirname = dirname(__filename);
          const require = createRequire(import.meta.url);
          import process from "node:process";
          const packDir = "/tmp/opendram-packs";
          mkdirSync(packDir, { recursive: true });
          for (const [name, content] of Object.entries(${JSON.stringify(packs)}))
            writeFileSync(packDir + "/" + name, content);
          process.env.CASP_PACKS_DIR = packDir;
        `,
            }
          : undefined,
      });
      for (const file of Object.keys(bundle.metafile.inputs))
        this.addWatchFile(path.resolve(file));
      return `export default ${JSON.stringify(bundle.outputFiles[0]?.text ?? "")};`;
    },
  };
}

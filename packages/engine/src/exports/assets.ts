import path from "node:path";
import { fileURLToPath } from "node:url";

/**
 * Assets live in packages/engine/assets in the repo. Packaged desktop builds
 * ship them under resources/ and point here via environment variables.
 */
function assetDir(envVar: string, name: string): string {
  const fromEnv = process.env[envVar];
  if (fromEnv && fromEnv.trim()) return fromEnv;
  return import.meta.url
    ? path.resolve(
        path.dirname(fileURLToPath(import.meta.url)),
        `../../assets/${name}`,
      )
    : path.resolve(`assets/${name}`);
}

/** Noto fonts embedded into PDF exports (CASP_FONT_DIR when packaged). */
export const FONT_DIR = assetDir("CASP_FONT_DIR", "fonts");
/** Brand mark drawn on PDF/XLSX exports (CASP_BRAND_DIR when packaged). */
export const BRAND_DIR = assetDir("CASP_BRAND_DIR", "brand");

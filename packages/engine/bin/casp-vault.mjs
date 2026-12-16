#!/usr/bin/env node
// casp-vault CLI. Runs the TypeScript sources directly on Node >= 22.18
// (type stripping is on by default), so no build step is needed for local use.
import { main } from "../src/cli/main.ts";

main(process.argv.slice(2)).then(
  (code) => process.exit(code),
  (err) => {
    console.error(err instanceof Error ? err.message : String(err));
    process.exit(1);
  },
);

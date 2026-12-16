/**
 * Entry for the engine utilityProcess. Nothing here but wiring: the engine
 * package owns all vault behaviour; this file only attaches it to the port.
 */
import { serveFromParentPort } from "@apollo/engine/serve";

const engine = serveFromParentPort({ actor: "desktop" });
if (!engine) {
  process.stderr.write(
    "engine-worker: no parentPort; this file must run as an Electron utilityProcess\n",
  );
  process.exit(1);
}

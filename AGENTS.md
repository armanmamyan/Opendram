# Open Dram

Electron desktop app for Open Dram, with the `casp-vault` engine in `packages/engine`. For where to make a change, see `.agents/skills/open-dram-desktop/SKILL.md`.

- Renderer is sandboxed (`contextIsolation` + `sandbox`). No Node, no `fs`.
- Talk to data only through `window.casp.invoke` (`src/renderer/src/lib/casp.ts`).
- Engine worker: `src/main/engine-worker.ts` → `@apollo/engine`.
- New ops start in `packages/engine/src/protocol/ops.ts`.
- One React component per `.tsx` file. Filename matches the component (`CasesList.tsx` → `export function CasesList`).
- Types, hooks, and helpers that are not components live in `.ts` files in the same folder.
- A folder `index.ts` may re-export many names but must contain no JSX and no logic.
- Private siblings (used only inside the folder) are omitted from the barrel.
- The ledger spec is `docs/CASP_LEDGER_DIRECTIONAL.md`; code comments cite it by section.

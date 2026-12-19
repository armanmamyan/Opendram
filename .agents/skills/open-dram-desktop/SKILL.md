---
name: open-dram-desktop
description: Work on the Open Dram Electron desktop app and the casp-vault engine. Use when editing src/, packages/engine, vault format, IPC, renderer state, Help/AI tooling, jurisdiction packs, or when the user asks to change how AI tools attach to a vault. Triggers: desktop app, Electron, vault, AGENTS.md in a vault, proposals, casp-vault, engine ops.
---

# Open Dram desktop + vault engine

Read `/AGENTS.md` in the repo root first.

## Where to edit

| Change                               | File                                                                                                |
| ------------------------------------ | --------------------------------------------------------------------------------------------------- |
| New engine op                        | `packages/engine/src/protocol/ops.ts` then `engine.ts`                                              |
| Vault on-disk layout                 | `packages/engine/src/vault/paths.ts`                                                                |
| Agent files shipped into every vault | `packages/engine/src/vault/docs.ts` + `writeAgentPack` in `vault.ts`                                |
| Proposal apply/list                  | `packages/engine/src/vault/proposals.ts`                                                            |
| Renderer data fetch                  | `src/renderer/src/lib/store.ts` (`useOp`, `useApp`) and `src/renderer/src/lib/AppStateProvider.tsx` |
| IPC / host ops                       | `src/shared/host-ops.ts`, `src/main/ipc.ts`                                                         |
| Preload bridge                       | `src/preload/index.ts` (keep it tiny)                                                               |
| User-visible copy                    | `src/renderer/src/i18n/{en,hy,ru}.ts` together                                                      |

## Rules

1. Renderer is sandboxed. Never `import` `fs`, `path`, `electron`, or `packages/engine/src/vault`. Use `call` / `invoke` from `lib/casp.ts`.
2. One IPC door: `casp:invoke(op, payload)`. Main must keep `isTrustedSender` and `isKnownOp` / `isHostOp` checks.
3. Posted transactions are append-only. Corrections are a new row with `replacesId`, never an in-place edit.
4. Vault-side AI instructions have **one home**: `docs.ts` generators. Do not hand-edit a vault in this repo; there isn't one.
5. React 19: no `forwardRef`; keep previous `useOp` data on refetch; `useTransition` for mutations in the UI.
6. After engine changes run `yarn test:engine`. Before a pull request run `yarn typecheck`, `yarn lint` and `yarn test`.

## Operator-facing AI

Users point Claude Code / Codex / Cursor / Copilot / Grok at the **vault folder**, not the app install. The engine writes `AGENTS.md`, `CLAUDE.md` and `.agents/skills/open-dram-vault/SKILL.md` on `vault.create` (and fills them in on `vault.open` if missing). Agents should write narratives in Markdown bodies and new records as `proposals/*.json`. The operator applies proposals in **Help → Use with AI tools**.

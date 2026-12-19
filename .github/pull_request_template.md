## Summary

<!-- What changed and why (one focused change per PR). Link issues: Fixes #123 -->

## How to test

<!-- Steps you ran. Include OS if UI-only change matters. -->

## Screenshots / recordings

<!-- Optional. No customer data, vault paths, or secrets. -->

## Checklist

- [ ] I read [CONTRIBUTING.md](../CONTRIBUTING.md) and followed the [Code of Conduct](../CODE_OF_CONDUCT.md).
- [ ] This PR is opened from a **fork** branch against `main` (not a direct push to `main`).
- [ ] Scope is limited to **one logical change** (or I explained why it must be bundled).
- [ ] No secrets, certificates, `.env*` files, real customer data, or production URLs/credentials.
- [ ] I did **not** bump `package.json` version, change `appId` / update feed URL, release workflows, or branding ([TRADEMARKS.md](../TRADEMARKS.md)) unless the maintainer requested it.
- [ ] Local checks pass:
  - [ ] `yarn lint`
  - [ ] `yarn typecheck`
  - [ ] `yarn test` (and `yarn test:engine` if `packages/engine` changed)
  - [ ] `yarn build` (recommended; CI runs this)
- [ ] User-visible copy updates include **en, hy, and ru** under `src/renderer/src/i18n/` (or engine copy exports) where applicable.
- [ ] Renderer changes stay sandboxed: no Node/`fs` in the renderer; data via `window.casp.invoke` only.
- [ ] New engine ops are declared in `packages/engine/src/protocol/ops.ts` and wired through IPC allowlists.
- [ ] I am **not** reporting or fixing a security issue here ([SECURITY.md](../SECURITY.md) → private advisory).

## License

By submitting this pull request, I license my contribution under the [Apache License 2.0](../LICENSE) (inbound = outbound).
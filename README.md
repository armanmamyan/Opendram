# Open Dram

Open Dram is a local-first operations ledger for crypto-asset service providers (CASPs), built as an Electron desktop app for macOS and Windows. A vault is a folder on your computer: records are plain files you own, and the vault folder is the database.

## Features

- **Ledger**: subjects (people and legal entities), wallets, transactions, orders, rates and cases, with links between them.
- **Tamper-evident history**: transactions are hash-chained; the chain can be verified from the app.
- **Compliance workflow**: risk assessments, jurisdiction packs (`packages/engine/resources/packs`), and KYC/KYT through Sumsub using your own Sumsub credentials, stored in the OS keychain.
- **Exports**: PDF dossiers and spreadsheet exports, including regulator reporting formats.
- **Team workspaces**: optional shared workspaces hosted in your own Supabase or Neon project. The app bundles the backend functions and migrations from `supabase/` and `neon/` and deploys them into that project.
- **Languages**: Armenian, Russian and English.
- **Auto-update** for official builds.

## Requirements

- Node.js 24 or newer (`engines` in `package.json`; CI uses Node 24)
- Yarn 1 (classic)
- macOS or Windows to run and package the app. Lint, typecheck, tests and `yarn build` also run on Linux.

## Development

```sh
yarn install
yarn dev          # Electron app with hot reload
```

Renderer-only mode, for UI work in a browser:

```sh
yarn bridge       # local engine bridge on 127.0.0.1:4310
yarn dev:web      # renderer in a browser
```

Configuration comes from environment variables or `.env.*` files. Copy [`.env.example`](.env.example) to `.env.development` and adjust it. Every value is optional for local development.

## Checks

Run these before opening a pull request. CI runs the same ones:

```sh
yarn lint
yarn typecheck
yarn test
yarn build
```

## Local package

```sh
yarn dist:local                # unsigned, no update feed: never distribute
yarn dist:local --mac --arm64  # one platform and arch
```

Output goes to `dist/`. Local packages are unsigned and do not auto-update. On first open, macOS asks you to allow the app (System Settings → Privacy & Security → **Open Anyway**), and Windows shows a SmartScreen warning.

## Repository layout

| Path                | Contents                                                                                                               |
| ------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| `src/main`          | Electron main process: windows, IPC, auth, updater, telemetry, Sumsub, team workspace provisioning                     |
| `src/preload`       | Preload bridge exposed to the renderer                                                                                 |
| `src/renderer`      | React UI                                                                                                               |
| `src/shared`        | Types and helpers shared by main and renderer                                                                          |
| `packages/engine`   | Vault engine: `casp-vault/1` folder format, validation, hash chain, exports, KYC adapters, seed data, `casp-vault` CLI |
| `packages/kit`      | Shared React components                                                                                                |
| `packages/ui`       | UI primitives (based on shadcn/ui) and styles                                                                          |
| `packages/protocol` | Engine protocol types                                                                                                  |
| `supabase/`         | Edge Functions and migrations deployed into a team's Supabase project                                                  |
| `neon/`             | Functions and schema deployed into a team's Neon project                                                               |
| `scripts/`          | Packaging, icon and release helpers                                                                                    |
| `test/`             | Desktop tests (Node test runner)                                                                                       |
| `build/`            | Packaging resources: icons, entitlements                                                                               |

## Hosted features

Some features use the Open Dram hosted service at `MAIN_VITE_API_URL`, with the sign-in page at `MAIN_VITE_WEB_ORIGIN`:

- account sign-in, plan and entitlements;
- a vault heartbeat (sends the vault ID) when you open a vault while signed in;
- telemetry (see below).

Sumsub KYC/KYT calls go straight from the app to Sumsub with your own keys. Team workspaces talk only to your own Supabase or Neon project.

Builds made without https values for `MAIN_VITE_API_URL` and `MAIN_VITE_WEB_ORIGIN` run local-only: sign-in, hosted features and telemetry are off, and everything else works. In development (`yarn dev`), the defaults point at `localhost`.

## Telemetry

- **Official builds:** on by default (opt-out). The first-run screen says so, and you can turn it off in **Settings → Privacy**. Turning it off discards anything not yet sent.
- **Development builds (`yarn dev`):** off, unless `MAIN_VITE_TELEMETRY=on`.
- **Builds without https service origins** (for example `yarn dist:local` without the `MAIN_VITE_*` values): off, with no way to turn it on.
- **Builds with `MAIN_VITE_TELEMETRY=off`:** off, and the setting is hidden.

What is sent: a random install ID, app version, platform, OS release, locale, plan, desk role, and whether you are signed in. Also counts and failure codes of app operations with p95 latency, record counts as size buckets (for example `10-99`), error class names with `file:line` stack frames (directories removed), update and crash events, and one-time onboarding milestones. Record contents, names, paths, amounts and free text are never included.

Where and when: `POST <MAIN_VITE_API_URL>/v1/telemetry`, batched every 5 minutes and on quit. Unsent events stay on disk and are retried on the next launch. When you are signed in, the request carries your access token. Source: [`src/main/telemetry.ts`](src/main/telemetry.ts), [`src/shared/telemetry.ts`](src/shared/telemetry.ts).

## Team workspaces on Supabase

1. Create a dedicated project in your organization's Supabase account. Copy its project reference and publishable key.
2. Create a short-lived personal access token scoped to that project. It needs access to read and apply migrations, update the project's Auth configuration, and deploy and delete Edge Functions and their secrets. The setup wizard uses the token for this run only. See [Supabase token permissions](https://supabase.com/docs/guides/platform/personal-access-tokens).
3. In the app, open **Team workspaces** from the vault chooser or **Settings → Team workspaces**. Select **Set up a workspace**, enter the credentials and seat limit, then accept the first owner's invitation.
4. If you are moving a local vault, import it into the new workspace before you record any changes. To resume an interrupted import, select the same source. Keep the source as a recovery copy.
5. Create one-time invitations in **Manage workspaces** and share them privately. Each active member and pending invitation takes up a seat.

Workspace records, accounts and attachments live in the selected Supabase project. The project administrator controls billing and infrastructure access. Owners can export a backup with records and attachment bytes, import it into an empty replacement project and re-invite members. In the replacement project's workspace, enter the Sumsub credentials again.

The installer bundles the migrations and function sources. **Update project setup** applies missing migrations and redeploys the workspace function with a fresh project-scoped token. Try a disposable project before you rely on a workspace for production records.

## Team workspaces on Neon (pilot)

Start with `MAIN_VITE_NEON_PILOT=true yarn dev` to show the Neon setup option. Pilot packages need the same variable at build time.

1. Create a dedicated Neon project in a region that supports Functions and Object Storage. Copy the project ID and create a project-scoped API key. See [Neon API keys](https://neon.com/docs/manage/api-keys).
2. Open **Team workspaces → Set up a workspace**, select **Neon**, and enter the project ID, key, owner email and seat limit. Review the default branch and database in the confirmation dialog.
3. Set the owner password using the link the wizard opens. Share invitation and recovery links privately. Each link expires after one hour and works once.
4. To redeploy or recover owner access, open **Update project setup** or **Recover owner access** and provide a project-scoped key again.

Your organization's Neon project holds the records, accounts and evidence, and Neon bills any usage directly.

## Official builds and updates

Only the maintainer produces signed and notarized binaries and the update feed they check, through a tag-triggered release workflow. Builds you make yourself have no update feed and never auto-update. The maintainer's release steps are in [`docs/MAINTAINER-SETUP.md`](docs/MAINTAINER-SETUP.md).

## Contributing and security

- [CONTRIBUTING.md](CONTRIBUTING.md)
- [SECURITY.md](SECURITY.md): report vulnerabilities privately, not in public issues
- [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md)

## License

Copyright 2026 Arman Mamyan. Licensed under the [Apache License 2.0](LICENSE). Third-party notices are in [NOTICE](NOTICE).

The Apache License does not cover the Open Dram name, logos and icons. Forks must rebrand before they distribute binaries. See [TRADEMARKS.md](TRADEMARKS.md).

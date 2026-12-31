# Open Dram

Open Dram is a local-first operations ledger for crypto-asset service providers (CASPs), built as an Electron desktop app for macOS and Windows. A vault is a folder on your computer: records are plain files you own, and the vault folder is the database.

## Features

- **Ledger**: subjects (people and legal entities), wallets, transactions, orders, rates and cases, with links between them.
- **Tamper-evident history**: transactions are hash-chained; the chain can be verified from the app.
- **AI chat**: ask about your records with the AI tools installed on your computer (Codex, Claude, Cursor and others), signed in with your own accounts in Settings → Providers.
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

1. Create a dedicated Supabase project. In **Connect**, copy its Project URL and **Publishable key** (`sb_publishable_…`). You can also find the key under **Settings → API Keys**. Never paste a secret key (`sb_secret_…`) or a legacy `service_role` key into Open Dram.
2. Go to [Access Tokens](https://supabase.com/dashboard/account/tokens) and generate a **personal access token (PAT)** for this project only. Set the PAT’s [expiry](https://supabase.com/docs/reference/api/introduction) to cover the setup session. Choose **Read and write** for **Migrations**, **Auth config**, **Project settings**, **Edge Functions** and **Edge function secrets**. Leave other permissions unselected. [Supabase token permissions](https://supabase.com/docs/guides/platform/personal-access-tokens)
3. Choose **Set up a workspace** on the opening screen, or open **Team workspace** in the sidebar. Enter your email, workspace name and team size. Count yourself and everyone you plan to invite.
4. Enter the project URL or ID, publishable key and scoped PAT (`sbp_fc…`). Choose **Connect project**. Once connected, revoke the PAT in Supabase and set your workspace password in Open Dram. If you’re moving an existing local vault, import it before anyone edits the shared ledger. Keep the original folder as a backup.
5. In **Team and invites**, enter a teammate’s email, choose a role and select **Create invite link**. Copy the one-time link and send it privately. Open Dram does not email it. Each pending invitation reserves one seat. To replace a lost link, cancel the pending invitation first.

**Joining a team**. Open the link in Open Dram or choose **Join with a link** and paste it. Set your own password. You don’t need a Supabase account.

**If the password was saved but the workspace didn’t open**, keep the dialog open and select **Try again**. Open Dram reuses the verified session without submitting the password again. During owner setup or recovery, open **Update project setup** if the workspace function needs to be redeployed. Enter a scoped PAT for the same project, apply the update, revoke the PAT, then select **Try again**.

**Returning**. Open the workspace from the start screen or the sidebar switcher. If the session has ended, enter your email and password. Signing out ends the session and keeps the workspace on the device. **Forget this workspace**, on the sign-in screen, removes it.

**Forgot password**. Choose **Forgot password?** and **Send reset email**. Open Dram then shows **Check your email**. If the email has a code, type it there. If it has a link, open it on the same computer, or paste the link into that screen if the app doesn’t open. Either works for one hour. You can request another email after 60 seconds. Use the latest one. Choose and confirm a new password, then select **Update password and sign in** to open the workspace.

**Reset emails**. They contain a link unless an owner turns on codes. Supabase’s built-in mailer [only reaches members of the Supabase organization](https://supabase.com/docs/guides/auth/auth-smtp) and has a low hourly limit, so set up custom SMTP in the project for reset emails to reach the whole team. Once SMTP is set up, an owner can open **Password reset emails** on the team page, choose **Email a code** and enter a scoped PAT with **Read and write** for **Auth config** and **Project settings**. Open Dram replaces the project’s recovery email subject and template, so save a customized template first. **Email a link** restores Supabase’s standard reset email.

**Without email**. A member asks an owner for a recovery link, created on the team page, and opens it with **I have a recovery link**. An owner who is locked out chooses **Recover owner access** on the same screen and needs a scoped PAT.

**On another device**. Choose **Copy sign-in link** on the team page and open or paste the link on the new device. Check the address it shows, then enter your own email and password. The link is needed once per device. It holds the project address and publishable key, with no password or token, so it can be reused. Without a link, choose **Enter connection details manually**. Never send a teammate the setup token.

Workspace records, accounts and attachments live in the selected Supabase project. The project administrator controls billing and infrastructure access. Owners can export a backup with records and attachment bytes, import it into an empty replacement project and re-invite members. In the replacement project's workspace, enter the Sumsub credentials again.

**Setup and maintenance** use the Supabase Management API. Open Dram checks the scoped PAT format, sends it only to the Management API and never saves it. Supabase enforces the project and permission scopes. Revoke the PAT after setup or if you abandon setup. **Recover owner access** needs the same permissions. **Update project setup** applies missing migrations, updates Auth settings and redeploys the workspace function. It needs the same permissions except **Edge function secrets**.

Open Dram generates its own secret for setup and recovery. The setup function rejects it after five minutes, even if cleanup fails. This timeout does not revoke the PAT or expire a [project API key](https://supabase.com/docs/guides/getting-started/api-keys). For normal use the desktop sends the publishable key and each member’s Supabase Auth session JWT. Neither custom JWT signing keys nor direct database credentials are needed.

Try a disposable project before you rely on a workspace for production records.

## Team workspaces on Neon (pilot)

Start with `MAIN_VITE_NEON_PILOT=true yarn dev` to show the Neon setup option. Pilot packages need the same variable at build time.

1. Create a dedicated Neon project in a region that supports Functions and Object Storage. Copy the project ID and create a project-scoped API key. See [Neon API keys](https://neon.com/docs/manage/api-keys).
2. Choose **Set up a workspace**, enter the owner email, workspace name and team size, then select **Neon** and enter the project ID and key. Review the default branch and database in the confirmation dialog.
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

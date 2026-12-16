# Maintainer setup

Owner-only checklist. The maintainer does every step by hand. Nothing here is automated, and contributors never need any of it.

## 1. Publish the repository

1. Review the tree one last time: `git status`, no `.env*` files except `.env.example`, no certificates, no `notarization/`, no customer data.
2. Scan for secrets: `gitleaks detect --source . --no-banner -v` (and `gitleaks detect --no-git` before the first commit). Fix every finding before you continue.
3. Make a single initial commit, so the private history is not published.
4. Create the public repository on GitHub (`armanmamyan/<repo>`) with no README, license or `.gitignore` (they are already in the tree).
5. Push `main`.

## 2. Access

- **Settings → Collaborators and teams:** give no one Write, Maintain or Admin. Contributors work from forks.

## 3. Branch ruleset on `main`

**Settings → Rules → Rulesets → New branch ruleset**

- Target: default branch (`main`). Enforcement: Active.
- Require a pull request before merging.
- Require status checks to pass: `ci` (the job in `.github/workflows/ci.yml`), and require branches to be up to date.
- Block force pushes.
- Restrict deletions.
- Bypass list: Repository admin only.

## 4. Tag ruleset on `desktop-v*`

**Settings → Rules → Rulesets → New tag ruleset**

- Target: tag pattern `desktop-v*`. Enforcement: Active.
- Restrict creations, restrict updates, restrict deletions.
- Bypass list: Repository admin only.

## 5. Environment `desktop-release`

**Settings → Environments → New environment** `desktop-release`

- Required reviewers: the maintainer (`armanmamyan`). Untick "Prevent self-review".
- Deployment branches and tags: **Selected branches and tags** → add tag pattern `desktop-v*` (no branches).
- Put the release secrets and variables **only here**, never as repository or organization secrets:

  Environment secrets:

  | Name                                       | Value                                                                      |
  | ------------------------------------------ | -------------------------------------------------------------------------- |
  | `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY` | R2 API token, Object Read & Write, this bucket only                        |
  | `MAC_CSC_LINK`, `MAC_CSC_KEY_PASSWORD`     | base64 Developer ID Application `.p12` and its password (optional for now) |
  | `APPLE_API_KEY_P8`                         | full text of the App Store Connect `.p8` key (optional for now)            |
  | `APPLE_API_KEY_ID`, `APPLE_API_ISSUER`     | that key's Key ID and Issuer ID (optional for now)                         |
  | `WIN_CSC_LINK`, `WIN_CSC_KEY_PASSWORD`     | base64 code-signing `.pfx` and its password (optional for now)             |

  Environment variables:

  | Name                   | Value                                                                          |
  | ---------------------- | ------------------------------------------------------------------------------ |
  | `MAIN_VITE_API_URL`    | `https://` API origin                                                          |
  | `MAIN_VITE_WEB_ORIGIN` | `https://` website origin                                                      |
  | `OPENDRAM_UPDATE_URL`  | `https://updates.opendram.io/desktop/` (public URL of `R2_BUCKET`/`R2_PREFIX`) |
  | `R2_ACCOUNT_ID`        | Cloudflare account ID                                                          |
  | `R2_BUCKET`            | bucket name                                                                    |
  | `R2_PREFIX`            | folder in the bucket, e.g. `desktop` (may be empty)                            |

  These names match `.github/workflows/desktop-release.yml`. Every job in that workflow that reads them runs in this environment, so each release asks for approval at `check`, then `mac` + `windows`, then `publish`.

Signing material: create a **Developer ID Application** certificate, export it from Keychain as `.p12`, then `base64 -i cert.p12 | pbcopy`. App Store Connect → Users and Access → Integrations → **Team Keys** for the `.p8`. Windows: `base64 -i cert.pfx | pbcopy`.

## 6. Actions settings

**Settings → Actions → General**

- Fork pull request workflows from outside collaborators: **Require approval for all outside collaborators**.
- Workflow permissions: **Read repository contents and packages permissions** (read-only `GITHUB_TOKEN`).
- Untick **Allow GitHub Actions to create and approve pull requests**.

## 7. Security features

**Settings → Code security**

- Private vulnerability reporting: enable.
- Secret scanning: enable, with **Push protection**.
- Dependabot alerts: enable (security updates optional).

## 8. Credentials and the old repository

- Create new R2 API tokens for this repository, scoped to the release bucket only (Object Read & Write), and store them only in the `desktop-release` environment.
- Revoke the R2 tokens used by the old private monorepo.
- In the old private repository, delete the desktop release secrets and variables and remove `.github/workflows/desktop-release.yml`, so only this repository can publish to the update feed.
- If signing certificates or the App Store Connect key were ever stored in the old repository, consider rotating them as well.

## 9. Release procedure

1. Merge everything for the release into `main` through pull requests.
2. Bump `version` in `package.json` (`0.1.2` → `0.1.3` for fixes, `0.2.0` for features) in a pull request and merge it.
3. Tag a commit on `main` and push the tag:

   ```sh
   git fetch origin
   git tag desktop-v0.1.3 origin/main
   git push origin desktop-v0.1.3
   ```

4. GitHub → **Actions** → **Desktop release**. Approve the `desktop-release` environment for `check`, then for `mac` + `windows` (30–60 min, notarization is the slow part), then for `publish`.
5. Verify:

   ```sh
   curl -s https://updates.opendram.io/desktop/latest-mac.yml | head -1
   curl -s https://updates.opendram.io/desktop/latest.yml | head -1
   ```

   Both should print the new version. The fixed website download links (`Open-Dram-mac-arm64.dmg`, `Open-Dram-mac-x64.dmg`, `Open-Dram-Setup.exe`) serve the new installers within 5 minutes.

Installed apps check 15 seconds after launch and every 4 hours, download in the background, and install on quit.

### Rules

- **Never reuse a version.** The workflow refuses a version already on R2. Fix a broken release by releasing the next version.
- **Failed before `publish`?** Nothing reached users. Fix it, then delete and recreate the tag (as admin, bypassing the tag ruleset):

  ```sh
  git tag -d desktop-v0.1.3
  git push origin :refs/tags/desktop-v0.1.3
  ```

- **Bad release already out?** Ship a fix as the next version. To pause the rollout meanwhile, re-upload the previous release's `latest.yml` / `latest-mac.yml` from that run's artifacts (kept 14 days).
- **Never change** `appId` in `electron-builder.yml` or the update URL: installed apps keep checking the URL they were built with.
- **macOS** auto-update needs every version signed and notarized with the same Developer ID. **Windows**: once you sign, keep signing with the same certificate subject.

### Releasing without CI

Only if GitHub Actions is unavailable. Install `awscli`, put the R2 values in `.env.r2` at the repository root (gitignored), build with `yarn dist:mac` / `yarn dist:win`, then run `yarn release:upload`. The script uploads in the same order as the workflow and refuses a version that is already on R2.

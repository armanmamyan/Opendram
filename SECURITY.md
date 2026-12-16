# Security policy

## Reporting a vulnerability

Do **not** open a public issue, discussion or pull request for a security problem.

Report it privately through GitHub: go to this repository's **Security** tab → **Report a vulnerability**. This opens a private advisory visible only to you and the maintainer.

Please include:

- what is affected (component, file, version or commit);
- steps to reproduce, or a proof of concept;
- the impact you expect;
- any suggested fix.

You will get an acknowledgement as soon as the maintainer can review it. Please give reasonable time for a fix before you disclose anything publicly. Credit is given in the advisory unless you prefer otherwise.

## Scope

In scope:

- the desktop app (`src/`) and its packages (`packages/`);
- the backend functions and migrations the app deploys into a team's Supabase or Neon project (`supabase/`, `neon/`);
- the build, code-signing and release pipeline, including the auto-update feed and how the app verifies and installs updates;
- anything that could expose vault records, credentials stored in the OS keychain, or tokens.

Out of scope:

- vulnerabilities in third-party services (Sumsub, Supabase, Neon, Cloudflare) themselves; report those to the vendor;
- builds that you or others made from modified sources;
- issues that need an already compromised machine or administrator access.

## Supported versions

Only the latest release receives security fixes. Please check that the problem still exists in the latest release or on `main` before you report it.

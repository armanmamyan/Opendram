# Contributing to Open Dram

Bug reports, fixes and improvements are welcome. Please read this first.

## Workflow

1. Fork the repository and create a branch from `main`.
2. Make your change. Keep pull requests small and focused on one thing. Open an issue first for larger changes, so the approach can be agreed before you write the code.
3. Run the checks locally (requires Node.js 24+ and Yarn 1):

   ```sh
   yarn install
   yarn lint
   yarn typecheck
   yarn test
   ```

   CI runs the same checks plus `yarn build` on every pull request.

4. Open a pull request against `main` and fill in the template. Describe what changed and why, and how you tested it.

## Rules

- **No secrets.** Never commit `.env` files, API keys, tokens, certificates (`.p8`, `.p12`, `.pfx`, `.pem`) or real customer data. Use [`.env.example`](.env.example) for configuration names, and use obviously fake sample data (`example.com` addresses, RFC 5737 IP addresses such as `192.0.2.1`, made-up names).
- **Security issues** go through private reporting, not issues or pull requests. See [SECURITY.md](SECURITY.md).
- Follow the [Code of Conduct](CODE_OF_CONDUCT.md).

## License of contributions

By submitting a contribution, you agree that it is licensed under the [Apache License 2.0](LICENSE), the same license as the project (inbound = outbound, as described in section 5 of the license). You confirm that you have the right to submit it under that license.

## Maintainer responsibilities

The maintainer alone:

- reviews and merges pull requests into `main`;
- bumps the version in `package.json`;
- creates `desktop-v*` tags and publishes releases;
- runs the release workflow (`.github/workflows/desktop-release.yml`) and `yarn release:upload`, which sign builds and publish them to the official update feed.

Contributors do not need any release credentials. Pull requests should not change the version number, the update feed URL, the app ID or the branding (see [TRADEMARKS.md](TRADEMARKS.md)) unless the maintainer asked for it.

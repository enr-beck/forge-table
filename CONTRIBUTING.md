# Contributing to forge-table

Thanks for your interest! forge-table is a small hobby project for playing with friends. Bug reports, ideas and pull requests are welcome, but answers may take a while.

## Report a bug

First check [Troubleshooting](docs/hosting.md#troubleshooting). Then open an [issue](https://github.com/enr-beck/forge-table/issues) with:

- what you did, what you expected and what happened instead
- the cards involved and the phase of the turn, if it happened in a game
- for drafts and sealed: the set and the seed (and the pick log, if you have it)
- your forge-table version or commit, browser and operating system
- error messages from the gateway's terminal or the browser console

**Wrong card behaviour?** All rules and cards come from [Forge](https://github.com/Card-Forge/forge). If the same thing goes wrong in Forge itself, please report it there. If it works in Forge but not here, it is our bug.

**Security problem**, for example a way to see an opponent's hidden cards? Please don't open a public issue. [Report it privately](https://github.com/enr-beck/forge-table/security/advisories/new) instead.

## Suggest a feature

Look through the [ideas](planning/backlog.md) first, then open an issue. Not planned:

- a public service with accounts or matchmaking: forge-table is for private groups
- own rules or card logic: that belongs in Forge

## Contribute code

For anything larger than a small fix, please open an issue before you start, so that we agree on the approach.

1. Fork the repository and set it up as in the [Quick start](README.md#quick-start).
2. Create a branch from `main`.
3. Make your change, with tests. [Development](docs/development.md) explains the layout, how to run things and how to test.
4. Run the [checks](#checks) and open a pull request against `main`.

Keep a pull request to one topic. Say what changes and why, and add a screenshot if it is visible.

### Ground rules

- **Only Forge knows the rules.** The gateway translates, the web client displays. Neither decides what is legal.
- **Hidden cards stay hidden.** The gateway sends each player only what that player may see, using Forge's own visibility checks. `HiddenInfoTest` must pass.
- **Protocol changes need both sides:** `packages/protocol` (TypeScript) and `forgetable.gateway.protocol` (Java), plus a fixture and a test. Raise the protocol version once per pull request, in `version.ts` and `ProtocolVersion.java`.
- **`vendor/forge` stays unmodified.** Fixes to Forge go to the Forge project.
- **Operational limits are settings:** `FT_*` environment variables with their default in the `Config` class and in `.env.example`.
- **No visible text in the code:** add it to both `en.json` and `de.json` in `apps/web/src/i18n`. If you don't speak German, say so in the pull request.
- **Colours** are CSS variables in `apps/web/src/theme.css`.
- **Plain code:** TypeScript `strict`, no `any` without a comment giving the reason. Keep Java small and simple, without frameworks for dependency injection.
- **English** for code, comments, docs and commit messages.
- **No card images, logos or other Wizards of the Coast artwork** in the repository, except in the screenshots in `docs/images`. Tests must not load images from Scryfall.

Add user-visible changes, new settings and protocol versions to `CHANGELOG.md` under `[Unreleased]`, and update the docs if behaviour changes.

A new entry under *Added* also needs a look at the texts for the project's web page, `TEXTS` in `scripts/website.mjs`. Read them; if they should mention the feature, change them and run `npm run website`. If they still fit, write `Website texts: not affected, because <reason>` as a line of its own into the description of the pull request. A check asks for one of the two.

### Checks

Run these before you open a pull request. CI runs them again on the pull request; for your first one, a maintainer has to start it.

```bash
# Web client and protocol (fix formatting with: npm run format)
cd forge-table
npm run format:check
npm run lint
npm run typecheck
npm test
npm run build

# Gateway, if you changed Java code or the protocol (fix formatting with: mvn -q spotless:apply)
cd apps/gateway
mvn -q spotless:check
mvn -q test

# Smoke test: two browsers play up to the first turn (once before: npx playwright install chromium)
cd ../web
npm run e2e
```

If you could not run one of them, just say so in the pull request.

## Licence

forge-table is licensed under GPL-3.0-or-later (see [LICENSE](LICENSE)). By contributing, you agree that your contribution is published under the same licence. Only submit code that you have the right to share.

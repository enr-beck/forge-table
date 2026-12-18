# Changelog

All notable changes to this project are documented here.
The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project uses [Semantic Versioning](https://semver.org/).

## [Unreleased]

## [0.1.0] - unreleased

### Added
- Monorepo scaffold: `apps/gateway` (Java 17, Maven), `apps/web` (React + Vite + TypeScript), `packages/protocol`, Forge as git submodule in `vendor/forge`.
- `scripts/build-forge.sh` to install the required Forge modules into the local Maven repository.
- Headless Forge bootstrap (`HeadlessGuiBase`, `ForgeBootstrap`) and plain-text deck lists (`DeckText`, `ForgeDecks`).
- `AiVsAiMain`: runs one AI-vs-AI constructed game without a GUI and prints the result.
- Protocol version contract test between TypeScript and Java.
- GitHub Actions CI for gateway and web.

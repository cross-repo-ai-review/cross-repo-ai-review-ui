<p align="center">
  <img src="docs/banner.png" alt="Cross-Repo AI Review: the intelligence that connects and secures your ecosystem" width="720" />
</p>

# Cross-Repo AI Review: admin UI

[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)
![Status: alpha](https://img.shields.io/badge/status-alpha-orange.svg)

The admin interface of [Cross-Repo AI Review](https://github.com/cross-repo-ai-review/cross-repo-ai-review), an AI pull-request reviewer that knows who else uses your code. Connect GitHub, add repos, watch the brain, manage model providers, read reviews and explore who uses what.

> **Alpha (`v0.1.0-alpha.1`).** It works end to end with the hub of the same release. See the [hub's README](https://github.com/cross-repo-ai-review/cross-repo-ai-review#readme) for what the project does, how well it works, and what is next.

## What you can do in it

- **Who Uses This.** Ask what depends on a component, function, API route, event or table, with the consumers listed with file and line.
- **Reviews.** Read each pull request review: the verdict, every affected use with its evidence, fixes, what the model checked, and which findings a compiler confirmed. Re-run a review.
- **Repos and scans.** Add repos and their tracked branch, scan them, see each brain version and why a scan failed. A repo's page shows its effective settings and where each value comes from, with a recommended review prompt for repos that have none.
- **Merge gate.** Switch a repo from advisory to blocking, with a reminder to mark the check as required, and see overrides and timeouts recorded.
- **AI providers.** Add a local, API or agent-CLI provider, mark it local or external, and test the connection.
- **Analytics.** What the agent caught, by confidence, outcome, repo and contract.
- **Settings and people.** Platform settings with defaults and their source, GitHub App and email setup, Slack or Teams notices per repo, local accounts with roles, and the audit log.

Phone support is best effort: the UI is designed for a desktop first and checked at 360, 768, 1024 and 1440 px, in light and dark themes, with the keyboard only and an accessibility check.

## How it fits

The UI is a static single-page app. It talks only to the hub's API under `/api/v1`, with a short-lived session cookie set by the hub. It has no database and keeps no secrets or tokens in the browser. Its API client is generated from the `openapi.json` of the hub release it is paired with (`api/openapi.json`), so a breaking API change fails the UI build instead of the browser.

## Run it

The easiest way is the hub's Docker Compose file, which builds this repository's image next to the hub: follow the [quick start](https://github.com/cross-repo-ai-review/cross-repo-ai-review#quick-start) and open `http://localhost:8081`. To work on the UI itself, see [CONTRIBUTING.md](CONTRIBUTING.md).

## Stack

React, TypeScript, Vite, Tailwind CSS, React Router, TanStack Query, a client typed by `openapi-typescript` and called with `openapi-fetch`, MSW for mocks, Vitest with React Testing Library, and Playwright with `axe` for the main flows.

## Contributing

Contributions are welcome. Everyone can fork and open a pull request; the maintainer reviews and merges. Start with [CONTRIBUTING.md](CONTRIBUTING.md) and the project [roadmap](https://github.com/cross-repo-ai-review/cross-repo-ai-review/blob/main/ROADMAP.md). Questions go to the [Discussions](https://github.com/cross-repo-ai-review/cross-repo-ai-review/discussions), and security reports to the private form in [SECURITY.md](SECURITY.md).

## License

[MIT](LICENSE) © 2026 Prostil Hardi

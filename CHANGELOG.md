# Changelog

All notable changes to the admin UI. Entries under *Unreleased* move to a version heading at release.

## [Unreleased]

Add new entries here, at the top of the matching heading. A bullet is a few short sentences.

- **The image is scanned and published by a workflow** (`publish-image.yml`), on a version tag or by hand. The image's packages are upgraded at build time (`apk upgrade`, nginx named), which cleared 16 findings of the image scan (4 critical in nginx) that the base image does not carry the fixes for yet.

## [0.1.0-alpha.1] - not yet released

The first public release, an **alpha**, paired with hub 0.1.0-alpha.1 and API 0.56.0 (`api/openapi.json`). What the project does and how well it works: [the hub's README](https://github.com/cross-repo-ai-review/cross-repo-ai-review#readme).

### Added

- **Who Uses This**, to ask what depends on a component, function, route, event or table, with the consumers listed with file and line.
- **Reviews**: the verdict, every affected use with its evidence and fixes, what the model checked, uses a compiler confirmed ("Verified by the compiler"), places the scan could not link ("May also be affected"), and **Re-run review**.
- **Repos and scans**, with a repo's effective settings and where each value comes from, a recommended review prompt for repos that have none, and the merge gate (advisory or blocking, with a reminder to mark the check as required).
- **AI Providers**, with local or external marking and a connection test.
- **Analytics**, **Audit Log**, **Settings** (every platform setting with its default and source), **GitHub** and **Email** setup, Slack or Teams notices per repo, and local accounts with roles and a forced password change at first sign-in.
- Light and dark themes, a keyboard-first, accessibility-checked design, and a container image (the static app behind nginx).

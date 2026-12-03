# Contributing

Thanks for your interest in the Cross-Repo AI Review admin UI. Anyone can contribute: report a bug, suggest a screen or a fix, improve the docs, or send code.

## The short version

1. **Look first.** Search the [issues](https://github.com/cross-repo-ai-review/cross-repo-ai-review-ui/issues) and the project [roadmap](https://github.com/cross-repo-ai-review/cross-repo-ai-review/blob/main/ROADMAP.md). For anything bigger than a small fix, open an issue or a [discussion](https://github.com/cross-repo-ai-review/cross-repo-ai-review/discussions) first, so the design can be agreed before you write it. If a screen needs an API endpoint or field that does not exist, open the issue in the [hub repository](https://github.com/cross-repo-ai-review/cross-repo-ai-review/issues).
2. **Fork** this repository, clone your fork, and create a branch named `feat/...`, `fix/...` or `docs/...`.
3. **Make the change**, with tests, following [`CLAUDE.md`](CLAUDE.md) (the development rules and the definition of done).
4. **Run the checks** in the commands below on your machine.
5. **Open a pull request** against `main` and fill in the template, including what you did **not** test.
6. **Review.** The maintainer reviews every pull request and is the only person who merges. Push more commits to the same branch to address comments; the history is squashed on merge, and approvals are reset when you push.

Nobody can push to `main` directly: every change goes through a pull request and the CI checks. The first time you contribute, GitHub holds your workflow runs until a maintainer approves them. By contributing you agree that your work is released under the project's [MIT licence](LICENSE).

## Prerequisites

- Node.js 24 (see [`.nvmrc`](.nvmrc); `nvm use` picks it up)
- pnpm, through Corepack: `corepack enable`

```sh
pnpm install            # also sets up the pre-commit hook
pnpm dev                # Vite on http://localhost:5173; /api and /auth go to the hub
pnpm test
```

The dev server proxies `/api` and `/auth` to the hub at `http://localhost:3000`; set `HUB_URL` to use another one. To sign in from `pnpm dev`, run the hub (backend repo, `pnpm dev`) with `PUBLIC_URL` set to the Vite address, because the hub only accepts sign-ins and changes whose `Origin` is its `PUBLIC_URL`:

```sh
PUBLIC_URL=http://localhost:5173 pnpm dev        # in the backend repo
HUB_URL=http://localhost:3000 pnpm dev           # here, if the hub is not on port 3000
```

To try email without a real mail server, run a catcher (`docker run -d -p 1025:1025 -p 8025:8025 axllent/mailpit`), enter host `localhost`, port `1025`, encryption "No encryption" and no login in Email settings, and read the messages at `http://localhost:8025`.

A new hub has one account, `admin` with the password `admin`; the UI asks for a new password at the first sign-in. People are added by an admin by email, which needs the hub's email settings (UI screens for both come next). The UI never uses the hub's `ADMIN_TOKEN`. Tests never need a hub: they run against a mock server (MSW).

## Commands

| Command | What it does |
| --- | --- |
| `pnpm dev` | Run the dev server with reload |
| `pnpm build` | Type-check and build the static app into `dist/` |
| `pnpm typecheck` | Type-check source, tests and scripts |
| `pnpm lint` | ESLint, failing on any warning |
| `pnpm format` | Format with Prettier (`pnpm format:check` to check only) |
| `pnpm test` | Run all tests once, groups side by side (`pnpm test:watch` to keep them running). `pnpm test --project app` (or `ui`, `features`, `tooling`) runs one group, as CI does in parallel jobs. The groups are lists of folders in [`vitest.groups.ts`](vitest.groups.ts): a test in a folder that no group lists, or a group missing from the CI matrix, fails `src/test/groups.test.ts` |
| `pnpm e2e` | Run the browser flows (Playwright) at a phone and a desktop width, with the accessibility check. The first time, `pnpm exec playwright install chromium`. They mock the hub, so nothing else needs to run. |
| `docker build -t cross-repo-ai-review-ui .` | Build the container image: the static app behind nginx, which also sends `/api` and `/auth` to the hub (`-e HUB_UPSTREAM=http://host.docker.internal:3000`). To run the browser flows against it, with its real headers: `E2E_BASE_URL=http://localhost:8080 pnpm e2e`. See the comments in the [`Dockerfile`](Dockerfile) for the read-only form. |
| `pnpm api:sync [tag]` | Copy the backend's `openapi.json` into `api/openapi.json`: from the backend's `main`, or from a release tag once there is one. Needs `GITHUB_TOKEN` (a public repository can be read with any token) |
| `pnpm api:generate` | Regenerate the typed client schema `src/api/schema.d.ts` from `api/openapi.json`; commit both |

## Working with the backend

The UI never hand-writes API types. `api/openapi.json` is a committed copy of the backend's spec and `src/api/schema.d.ts` is generated from it; CI fails if they differ. Until the backend publishes a release the copy comes from its `main` branch; after that, from the release's `openapi.json`. If a screen needs an endpoint or field that does not exist, open an issue in the backend repo first.

## Pull requests

- One concern per PR, under about 400 changed lines where possible.
- [Conventional Commits](https://www.conventionalcommits.org) for commit messages; branches named `feat/...` or `fix/...`.
- Fill in the PR template, including what you did **not** test.
- UI changes are checked at 360, 768, 1024 and 1440 px, in light and dark theme, with the keyboard only.
- Ask in an issue before adding a dependency or changing CI.
- You can have several pull requests open, but keep them independent, so they can be merged in any order.
- Add a short entry to `CHANGELOG.md` under *Unreleased*.

## Releasing (maintainers)

A release is a version tag on a commit merged to `main` that passed CI. Tag the UI before the hub: the hub's Compose file and chart pin this image by digest.

1. In a pull request, set `version` in `package.json` (for example `0.1.0-alpha.1`) and merge it.
2. Tag the merge commit and push the tag: `git tag v0.1.0-alpha.1 && git push origin v0.1.0-alpha.1`.
3. The **Publish image** workflow checks that the tag is on `main`, that CI passed on the commit and that `package.json` matches, scans the image (HIGH and CRITICAL findings with a fix fail the run), pushes `ghcr.io/<owner>/cross-repo-ai-review-ui` for amd64 and arm64 with the version tag, and creates the GitHub Release (a pre-release when the version has a pre-release part). Its summary shows the digest.
4. Pin that digest in the hub repository, in a pull request.
5. First release only: make the package public in the organisation's Packages settings. GHCR packages start private.

## Reporting security issues

**Do not open a public issue for a vulnerability.** Use GitHub's private vulnerability reporting (the **Report a vulnerability** button on the Security tab). See [`SECURITY.md`](SECURITY.md).

## Code of Conduct

Everyone taking part follows the [Code of Conduct](CODE_OF_CONDUCT.md). Who decides what is in [`GOVERNANCE.md`](GOVERNANCE.md), and where to ask for help is in [`SUPPORT.md`](SUPPORT.md).

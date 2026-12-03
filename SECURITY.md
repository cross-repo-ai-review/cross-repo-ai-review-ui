# Security policy

The admin UI is a static web app that talks to the hub's API with a short-lived session cookie. It stores no secrets and no tokens in the browser, but a flaw in it could still expose what an admin can see or do, so security reports are welcome and taken seriously.

## Supported versions

This is an alpha. Only the latest release, and the latest commit on `main`, are supported. The UI is released together with the hub, and its API version is pinned in `api/openapi.json`.

## Reporting a vulnerability

**Please do not open a public issue or pull request for a vulnerability.** Report it privately:

1. Go to this repository's **Security** tab and choose **Report a vulnerability** (https://github.com/cross-repo-ai-review/cross-repo-ai-review-ui/security/advisories/new).
2. Say what is affected, the impact, and how to reproduce it. Include the version or commit.
3. Do not include tokens, keys or another person's data.

Only the maintainers can see the report. We aim to acknowledge it within 5 working days and to tell you what we plan to do within 14. A problem in the hub itself (the API, the workers, the scan) belongs in the [hub's security policy](https://github.com/cross-repo-ai-review/cross-repo-ai-review/blob/main/SECURITY.md).

## Scope

In scope: this repository's source, its container image and its nginx configuration. Out of scope: the hub, GitHub, and issues that need an attacker who already has admin access.

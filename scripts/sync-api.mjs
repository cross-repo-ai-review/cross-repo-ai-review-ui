// Copies the hub's openapi.json into api/openapi.json. Until the backend publishes a release, it
// reads the file from the backend's main branch; pass a tag (`pnpm api:sync v0.1.0`) to read the
// release asset instead. The GitHub token comes from GITHUB_TOKEN or GH_TOKEN and is never printed.
import { mkdir, writeFile } from 'node:fs/promises';

const repo = 'cross-repo-ai-review/cross-repo-ai-review';
const tag = process.argv[2];
const token = process.env.GITHUB_TOKEN ?? process.env.GH_TOKEN;
if (!token) {
  console.error('Set GITHUB_TOKEN (read access to the backend repo) and run again.');
  process.exit(1);
}

const headers = { Authorization: `Bearer ${token}`, 'X-GitHub-Api-Version': '2022-11-28' };
let response;
if (tag) {
  const release = await fetch(`https://api.github.com/repos/${repo}/releases/tags/${tag}`, {
    headers,
  });
  if (!release.ok) throw new Error(`Release ${tag}: HTTP ${release.status}`);
  const asset = (await release.json()).assets.find((a) => a.name === 'openapi.json');
  if (!asset) throw new Error(`Release ${tag} has no openapi.json asset`);
  response = await fetch(asset.url, {
    headers: { ...headers, Accept: 'application/octet-stream' },
  });
} else {
  response = await fetch(`https://api.github.com/repos/${repo}/contents/openapi.json?ref=main`, {
    headers: { ...headers, Accept: 'application/vnd.github.raw+json' },
  });
}
if (!response.ok) throw new Error(`Could not read openapi.json: HTTP ${response.status}`);

const text = await response.text();
const spec = JSON.parse(text);
await mkdir('api', { recursive: true });
await writeFile('api/openapi.json', text);
console.log(
  `api/openapi.json is now API version ${spec.info.version}${tag ? ` (release ${tag})` : ' (backend main)'}.`,
);

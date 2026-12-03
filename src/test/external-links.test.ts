import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

// The rule (CLAUDE.md, section 4): a link that leaves the tool (Google Cloud Console, Microsoft's
// guides, GitHub, a provider's docs) opens in a new tab, so the person keeps their place. A link
// inside the tool is a React Router `Link`, never an `<a>`. So every `<a>` in a screen is an
// outside link, and must say so with `target="_blank"` and `rel` with `noopener` or `noreferrer`
// (the opened page must not get a handle on this one).

function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return sourceFiles(path);
    return /\.tsx$/.test(name) && !/\.test\.tsx$/.test(name) ? [path] : [];
  });
}

/** Every `<a>` in a source file that does not open in a new tab safely, with where it is. */
export function badLinksIn(source: string, file: string): string[] {
  return [...source.matchAll(/<a\b[\s\S]*?<\/a>/g)]
    .filter((m) => {
      const element = m[0];
      return !(
        /target=(?:"_blank"|\{'_blank'\})/.test(element) &&
        /rel=(?:"[^"]*|\{'[^']*)\b(?:noopener|noreferrer)\b/.test(element)
      );
    })
    .map(
      (m) => `${file}:${String(source.slice(0, m.index).split('\n').length)}: ${m[0].slice(0, 60)}`,
    );
}

describe('links that leave the tool open in a new tab', () => {
  it('lets a link with target and rel through, and finds one without', () => {
    const ok = '<a href={URL} target="_blank" rel="noreferrer">Guide</a>';
    const both =
      '<a\n  href="https://x.example"\n  target="_blank"\n  rel="noopener noreferrer"\n>Guide</a>';
    expect(badLinksIn(ok, 'src/a.tsx')).toEqual([]);
    expect(badLinksIn(both, 'src/a.tsx')).toEqual([]);
    expect(badLinksIn('<a href="https://x.example">Guide</a>', 'src/a.tsx')).toHaveLength(1);
    expect(
      badLinksIn('<a href="https://x.example" target="_blank">Guide</a>', 'src/a.tsx'),
    ).toHaveLength(1);
    expect(
      badLinksIn('<a href="https://x.example" rel="noreferrer">Guide</a>', 'src/a.tsx'),
    ).toHaveLength(1);
    expect(
      badLinksIn('<a href="/repos" target="_blank" rel="nofollow">x</a>', 'src/a.tsx'),
    ).toHaveLength(1);
  });

  it('is true of every link in the screens', () => {
    const found = sourceFiles('src').flatMap((file) =>
      badLinksIn(readFileSync(file, 'utf8'), file),
    );
    expect(found).toEqual([]);
  });
});

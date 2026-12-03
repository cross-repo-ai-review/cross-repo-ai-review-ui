import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

// The rule (CLAUDE.md, section 4): colour comes from the theme tokens (`text-fg-muted`, `bg-surface`,
// `border-danger`), never a raw palette colour, because a raw one does not change with the theme.
// A raw dark grey was readable on white and failed the contrast check on the dark theme.
const RAW =
  /\b(?:text|bg|border|ring|outline|fill|stroke|from|to|via|divide|placeholder|accent|caret|decoration|shadow)-(?:slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose|white|black)(?:-\d{2,3})?\b|#[0-9a-fA-F]{3,8}\b/g;

/** Where a raw colour is the design: the gradients of toasts and of the system banner, and the white text on them. */
const GRADIENTS = new Set(['src/components/toast.tsx', 'src/features/system/system-banner.tsx']);
/** A black overlay behind a drawer or the navigation drawer, the same in both themes. */
const SCRIM = /^bg-black(?:\/\d+)?$/;

function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return sourceFiles(path);
    return /\.tsx$/.test(name) && !/\.test\.tsx$/.test(name) ? [path] : [];
  });
}

/** Every raw colour class in a source file that is not allowed there, with where it is. */
export function rawColoursIn(source: string, file: string): string[] {
  if (GRADIENTS.has(file)) return [];
  return source.split('\n').flatMap((line, index) =>
    [...line.matchAll(RAW)]
      .map((m) => m[0])
      .filter((colour) => !SCRIM.test(colour))
      .map((colour) => `${file}:${String(index + 1)}: ${colour}`),
  );
}

describe('the theme tokens are the only colours', () => {
  it('finds a raw colour, and lets the scrim and the gradients through', () => {
    expect(rawColoursIn('<p className="text-gray-700">', 'src/a.tsx')).toEqual([
      'src/a.tsx:1: text-gray-700',
    ]);
    expect(rawColoursIn('<p className="bg-white text-[#fff]">', 'src/a.tsx')).toEqual([
      'src/a.tsx:1: bg-white',
      'src/a.tsx:1: #fff',
    ]);
    expect(rawColoursIn('<div className="fixed bg-black/40">', 'src/a.tsx')).toEqual([]);
    expect(rawColoursIn('<p className="text-fg-muted border-danger">', 'src/a.tsx')).toEqual([]);
    expect(rawColoursIn('from-red-800 text-white', 'src/components/toast.tsx')).toEqual([]);
  });

  it('holds in every screen and component', () => {
    const found = sourceFiles('src').flatMap((file) =>
      rawColoursIn(readFileSync(file, 'utf8'), file),
    );
    expect(found).toEqual([]);
  });
});

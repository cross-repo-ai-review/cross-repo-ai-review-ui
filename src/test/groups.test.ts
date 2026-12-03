import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { groups } from '../../vitest.groups';

function testFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return testFiles(path);
    return /\.test\.tsx?$/.test(entry.name) ? [path] : [];
  });
}

describe('test groups', () => {
  it('put every test file in exactly one group', () => {
    const folders = Object.values(groups).flat();
    const orphans = testFiles('src').filter(
      (file) => folders.filter((folder) => file.startsWith(`${folder}/`)).length !== 1,
    );
    expect(orphans, 'add the folder to vitest.groups.ts').toEqual([]);
  });

  it('only list folders that exist', () => {
    for (const folder of Object.values(groups).flat()) {
      expect(() => readdirSync(folder), folder).not.toThrow();
    }
  });

  it('run every group in the CI matrix', () => {
    const ci = readFileSync('.github/workflows/ci.yml', 'utf8');
    const listed = /group: \[([^\]]*)\]/
      .exec(ci)?.[1]
      ?.split(',')
      .map((name) => name.trim());
    expect(listed?.sort()).toEqual(Object.keys(groups).sort());
  });
});

import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import ts from 'typescript';
import { describe, expect, it } from 'vitest';

// The rule (CLAUDE.md, section 4): no sentence has a semicolon, write a comma instead. The screens
// are checked as they render (copy-rules.test.tsx); this checks the source, so text that only shows
// up in some state (a failure toast, a hint under a field) is covered too. Only text is looked at:
// string literals, template text and JSX text. Code, types and comments may use semicolons.
const SKIP = /\.test\.tsx?$|schema\.d\.ts$/;

function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return sourceFiles(path);
    return /\.tsx?$/.test(name) && !SKIP.test(name) ? [path] : [];
  });
}

/** Every piece of text in a source file that contains a semicolon, with where it is. */
export function semicolonsIn(source: string, file = 'file.tsx'): string[] {
  const tree = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const found: string[] = [];
  const check = (node: ts.Node, raw: string) => {
    // The semicolon that ends an HTML entity (&amp;) is not punctuation.
    const text = raw.replace(/&#?\w+;/g, '');
    if (!text.includes(';')) return;
    const { line } = tree.getLineAndCharacterOfPosition(node.getStart(tree));
    found.push(`${file}:${String(line + 1)}: ${text.trim().slice(0, 80)}`);
  };
  const visit = (node: ts.Node) => {
    if (
      ts.isStringLiteral(node) ||
      ts.isNoSubstitutionTemplateLiteral(node) ||
      ts.isTemplateHead(node) ||
      ts.isTemplateMiddle(node) ||
      ts.isTemplateTail(node)
    )
      check(node, node.text);
    else if (ts.isJsxText(node)) check(node, node.text);
    ts.forEachChild(node, visit);
  };
  visit(tree);
  return found;
}

describe('no semicolons in text', () => {
  it('finds them in strings, templates and JSX text, and not in code or comments', () => {
    expect(semicolonsIn("const a = 'one; two';")).toHaveLength(1);
    expect(semicolonsIn('const a = `x; ${b}`;')).toHaveLength(1);
    expect(semicolonsIn('const a = `${b} then; c`;')).toHaveLength(1);
    expect(semicolonsIn('const a = <p>one; two</p>;')).toHaveLength(1);
    expect(semicolonsIn("const a = <input hint='one; two' />;")).toHaveLength(1);
    expect(semicolonsIn('const a = <p>Tom &amp; Jerry&apos;s</p>;')).toEqual([]);
    expect(
      semicolonsIn("type T = { a: string; b: number }; // a; b\nconst a = 'one, two';"),
    ).toEqual([]);
  });

  it('holds for every source file of the app', () => {
    const offenders = sourceFiles('src').flatMap((file) =>
      semicolonsIn(readFileSync(file, 'utf8'), file),
    );
    expect(offenders).toEqual([]);
  });
});

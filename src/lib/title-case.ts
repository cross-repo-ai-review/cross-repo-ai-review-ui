// Titles and the labels of form fields are written in Title Case (CLAUDE.md, section 4). Words this
// short stay lower case unless they are first or last.
const SMALL = new Set([
  'a',
  'an',
  'and',
  'as',
  'at',
  'but',
  'by',
  'for',
  'in',
  'nor',
  'of',
  'on',
  'or',
  'per',
  'the',
  'to',
  'up',
]);
const ACRONYMS = new Map([['id', 'ID']]);

function capitalised(word: string): string {
  const letter = word.search(/[A-Za-z]/);
  if (letter === -1) return word;
  return word.slice(0, letter) + word.charAt(letter).toUpperCase() + word.slice(letter + 1);
}

/**
 * Title Case: every word starts with a capital except short articles, prepositions and
 * conjunctions in the middle. A word that already has a capital after its first letter (GitHub,
 * URL, ID) or a digit, or that starts with `.` or `/`, is left as it was written.
 */
export function titleCase(text: string): string {
  const words = text.split(' ');
  return words
    .map((word, index) => {
      const bare = word.replace(/^[("'“]+|[)"'”.,:;!?…]+$/g, '');
      if (bare === '') return word;
      if (/[A-Z].*[A-Z]|[a-z][A-Z]|\d|^[./]/.test(bare)) return word;
      const acronym = ACRONYMS.get(bare.toLowerCase());
      if (acronym !== undefined) return word.replace(bare, acronym);
      const edge = index === 0 || index === words.length - 1;
      return SMALL.has(bare.toLowerCase()) && !edge ? word.toLowerCase() : capitalised(word);
    })
    .join(' ');
}

/** True when the text already follows the rule. */
export const isTitleCase = (text: string): boolean => titleCase(text) === text;

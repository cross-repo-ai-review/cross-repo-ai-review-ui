import { describe, expect, it } from 'vitest';
import { isTitleCase, titleCase } from './title-case';

describe('titleCase', () => {
  it.each([
    ['github connection', 'Github Connection'],
    ['GitHub Connection', 'GitHub Connection'],
    ['Email settings', 'Email Settings'],
    ['Could not load the repos', 'Could Not Load the Repos'],
    ['No GitHub App Is Connected', 'No GitHub App Is Connected'],
    ['You Do Not Have Access to This Page', 'You Do Not Have Access to This Page'],
    ['Send a Test Email', 'Send a Test Email'],
    ['Does this repo have a review prompt?', 'Does This Repo Have a Review Prompt?'],
    ['Check One Repo (Optional)', 'Check One Repo (Optional)'],
    ['Rows per Page', 'Rows per Page'],
    ['Send the Test To', 'Send the Test To'],
    ['Send From', 'Send From'],
    ['Repo ID', 'Repo ID'],
    ['the end', 'The End'],
    ['Cross-Repo AI Review', 'Cross-Repo AI Review'],
  ])('writes "%s" as "%s"', (text, expected) => {
    expect(titleCase(text)).toBe(expected);
  });

  it('leaves words with capitals inside, digits or a leading dot as they were written', () => {
    expect(titleCase('choose the .pem file')).toBe('Choose the .pem File');
    expect(titleCase('use TLS on port 465')).toBe('Use TLS on Port 465');
    expect(titleCase('open eBay')).toBe('Open eBay');
  });

  it('is stable: a title in Title Case is returned unchanged', () => {
    for (const title of [
      'Add Person',
      'Test the Connection',
      'The Connected App',
      'Remove the GitHub App',
    ])
      expect(isTitleCase(title)).toBe(true);
    expect(titleCase(titleCase('remove the github app'))).toBe(titleCase('remove the github app'));
  });

  it('says whether a text follows the rule', () => {
    expect(isTitleCase('Add Person')).toBe(true);
    expect(isTitleCase('Add person')).toBe(false);
  });
});

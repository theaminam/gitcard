import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  isValidUsername,
  parseUsernameInput,
  formatCompactNumber,
  formatExactNumber,
  truncateText,
  sanitizeHttpsUrl,
  escapeHtml,
  getLanguageColor,
  getInitials,
  parseQueryState,
  buildShareUrl,
} from '../js/utils.js';

describe('username validation and URL parsing', () => {
  it('accepts valid plain usernames, @handles, and github.com URLs', () => {
    assert.deepEqual(parseUsernameInput('octocat'), { ok: true, username: 'octocat' });
    assert.deepEqual(parseUsernameInput('  @torvalds  '), { ok: true, username: 'torvalds' });
    assert.deepEqual(parseUsernameInput('https://github.com/sindresorhus'), {
      ok: true,
      username: 'sindresorhus',
    });
    assert.deepEqual(parseUsernameInput('http://www.github.com/octocat/?tab=repositories'), {
      ok: true,
      username: 'octocat',
    });
    assert.deepEqual(parseUsernameInput('github.com/a-b-c'), { ok: true, username: 'a-b-c' });
    assert.deepEqual(parseUsernameInput('A'), { ok: true, username: 'A' });
    assert.deepEqual(parseUsernameInput('a'.repeat(39)), { ok: true, username: 'a'.repeat(39) });
  });

  it('rejects invalid usernames, consecutive/edge hyphens, non-GitHub URLs, and repo paths', () => {
    const invalidInputs = [
      '',
      '   ',
      '@',
      '@@octocat',
      '-octocat',
      'octocat-',
      'octo--cat',
      'octo_cat',
      'octo cat',
      'a'.repeat(40),
      'https://gitlab.com/octocat',
      'https://github.com/',
      'https://github.com/octocat/Hello-World',
      'github.com/octocat/repo/issues',
      'javascript:alert(1)',
    ];

    for (const input of invalidInputs) {
      const result = parseUsernameInput(input);
      assert.equal(result.ok, false, `Expected "${input}" to be rejected`);
      assert.ok(result.error.length > 0);
    }
  });

  it('validates exact GitHub username regex boundaries', () => {
    assert.equal(isValidUsername('0'), true);
    assert.equal(isValidUsername('a-1-b'), true);
    assert.equal(isValidUsername('a'.repeat(39)), true);
    assert.equal(isValidUsername('a'.repeat(40)), false);
    assert.equal(isValidUsername('-a'), false);
    assert.equal(isValidUsername('a-'), false);
    assert.equal(isValidUsername('a--b'), false);
  });
});

describe('number and text formatting', () => {
  it('formats numbers compactly and preserves exact formatting', () => {
    assert.equal(formatCompactNumber(0), '0');
    assert.equal(formatCompactNumber(999), '999');
    assert.equal(formatCompactNumber(1000), '1k');
    assert.equal(formatCompactNumber(12400), '12.4k');
    assert.equal(formatCompactNumber(125400), '125k');
    assert.equal(formatCompactNumber(999999), '1M');
    assert.equal(formatCompactNumber(1520000), '1.5M');
    assert.equal(formatExactNumber(12431), '12,431');
  });

  it('truncates long text cleanly with ellipsis', () => {
    assert.equal(truncateText('Short bio', 20), 'Short bio');
    assert.equal(truncateText('   Extra   spaces   here  ', 50), 'Extra spaces here');
    assert.equal(truncateText('A very long developer biography', 12), 'A very long…');
    assert.equal(truncateText(null, 12), '');
  });

  it('sanitizes URLs to https only and escapes HTML safely', () => {
    assert.equal(sanitizeHttpsUrl('https://github.com/octocat'), 'https://github.com/octocat');
    assert.equal(sanitizeHttpsUrl('http://github.com/octocat'), null);
    assert.equal(sanitizeHttpsUrl('javascript:alert(1)'), null);
    assert.equal(sanitizeHttpsUrl('data:text/html,<script>'), null);
    assert.equal(escapeHtml('<img src="x" onerror=\'1\'>&'), '&lt;img src=&quot;x&quot; onerror=&#39;1&#39;&gt;&amp;');
  });

  it('maps recognizable GitHub language colors and deterministic fallbacks', () => {
    assert.equal(getLanguageColor('JavaScript'), '#F1E05A');
    assert.equal(getLanguageColor('TypeScript'), '#3178C6');
    assert.equal(getLanguageColor('Python'), '#3572A5');
    assert.equal(getLanguageColor('Rust'), '#DEA584');
    assert.equal(getLanguageColor('Other'), '#6E7781');
    const custom1 = getLanguageColor('UnusualLangXYZ');
    const custom2 = getLanguageColor('unusuallangxyz');
    assert.equal(custom1, custom2);
    assert.match(custom1, /^#[0-9A-F]{6}$/i);
  });

  it('extracts initials cleanly', () => {
    assert.equal(getInitials('Linus Torvalds', 'torvalds'), 'LT');
    assert.equal(getInitials('', 'octocat'), 'OC');
    assert.equal(getInitials('Sindre', 'sindresorhus'), 'SI');
  });
});

describe('query state and subpath-safe share URLs', () => {
  it('parses user and battle query parameters', () => {
    assert.deepEqual(parseQueryState(''), { mode: 'profile', user: null });
    assert.deepEqual(parseQueryState('?user=octocat'), { mode: 'profile', user: 'octocat' });
    assert.deepEqual(parseQueryState('?battle=octocat,torvalds'), {
      mode: 'battle',
      battleUsers: ['octocat', 'torvalds'],
    });
  });

  it('preserves GitHub Pages subpath when building share URLs', () => {
    const subpathHref = 'https://example.github.io/gitcard/?user=old';
    assert.equal(
      buildShareUrl(subpathHref, { mode: 'profile', user: 'octocat' }),
      'https://example.github.io/gitcard/?user=octocat',
    );
    assert.equal(
      buildShareUrl(subpathHref, { mode: 'battle', users: ['octocat', 'torvalds'] }),
      'https://example.github.io/gitcard/?battle=octocat%2Ctorvalds',
    );
  });
});

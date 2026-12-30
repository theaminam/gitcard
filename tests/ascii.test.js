import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  ASCII_COLS,
  ASCII_ROWS,
  buildFallbackPortrait,
  renderAsciiLines,
} from '../js/ascii.js';

describe('ASCII portrait fallback and theme ramps', () => {
  it('builds an exact-dimension framed ASCII monogram fallback', () => {
    const portrait = buildFallbackPortrait('Ada Lovelace', 'adalovelace');
    assert.equal(portrait.source, 'fallback');
    assert.equal(portrait.cols, ASCII_COLS);
    assert.equal(portrait.rows, ASCII_ROWS);
    assert.equal(portrait.initials, 'AL');
    assert.equal(portrait.lines.length, ASCII_ROWS);
    for (const line of portrait.lines) {
      assert.equal(line.length, ASCII_COLS);
    }
    assert.ok(portrait.lines.some((line) => line.includes('@adalovelace')));
  });

  it('truncates long usernames cleanly inside the fallback ASCII frame', () => {
    const longLogin = 'a-very-long-github-username-39-chars-01';
    const portrait = buildFallbackPortrait('', longLogin);
    assert.equal(portrait.lines.length, ASCII_ROWS);
    for (const line of portrait.lines) {
      assert.equal(line.length, ASCII_COLS);
    }
  });

  it('inverts luminance character mapping cleanly between dark and light themes', () => {
    const synthetic = {
      source: 'avatar',
      cols: 2,
      rows: 1,
      grid: new Uint8Array([0, 255]),
    };

    const dark = renderAsciiLines(synthetic, { isLightTheme: false });
    const light = renderAsciiLines(synthetic, { isLightTheme: true });
    assert.deepEqual(dark, [' @']);
    assert.deepEqual(light, ['@ ']);
  });
});

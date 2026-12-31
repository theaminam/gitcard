import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  ASCII_COLS,
  ASCII_ROWS,
  buildFallbackPortrait,
  computeSquareCrop,
  processRgbaToPortraitGrid,
  renderAsciiLines,
} from '../js/ascii.js';

describe('ASCII portrait fallback, aspect ratio, and theme ramps', () => {
  it('uses an exact 2:1 character grid for square portrait aspect preservation', () => {
    assert.equal(ASCII_COLS / ASCII_ROWS, 2);
  });

  it('computes square crops without distortion and biases tall portraits upward', () => {
    assert.deepEqual(computeSquareCrop(200, 200), { sx: 0, sy: 0, side: 200 });
    assert.deepEqual(computeSquareCrop(400, 200), { sx: 100, sy: 0, side: 200 });
    const tall = computeSquareCrop(200, 400);
    assert.equal(tall.side, 200);
    assert.equal(tall.sx, 0);
    assert.equal(tall.sy, 70); // 35% from top keeps head/eyes centered
  });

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

  it('keeps transparent PNG background pixels empty on both dark and light themes', () => {
    // 2x1 RGBA buffer: left pixel transparent, right pixel bright opaque
    const rgba = new Uint8ClampedArray([
      0, 0, 0, 0,
      240, 240, 240, 255,
    ]);
    const processed = processRgbaToPortraitGrid(rgba, 2, 1, 2, 1);
    const portrait = { source: 'avatar', ...processed };

    const dark = renderAsciiLines(portrait, { isLightTheme: false });
    const light = renderAsciiLines(portrait, { isLightTheme: true });
    assert.equal(dark[0][0], ' ');
    assert.equal(light[0][0], ' ');
  });

  it('stretches low-contrast images across the dynamic range via percentile normalization', () => {
    // 4x2 synthetic low-contrast gradient (values between 90 and 160)
    const w = 4;
    const h = 2;
    const rgba = new Uint8ClampedArray(w * h * 4);
    for (let i = 0; i < w * h; i += 1) {
      const v = 90 + i * 10;
      rgba[i * 4] = v;
      rgba[i * 4 + 1] = v;
      rgba[i * 4 + 2] = v;
      rgba[i * 4 + 3] = 255;
    }
    const processed = processRgbaToPortraitGrid(rgba, w, h, w, h);
    const min = Math.min(...processed.grid);
    const max = Math.max(...processed.grid);
    assert.ok(min < 25, `expected dark end stretched near 0, got ${min}`);
    assert.ok(max > 230, `expected bright end stretched near 255, got ${max}`);
  });
});

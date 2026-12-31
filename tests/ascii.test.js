import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  ASCII_COLS,
  ASCII_ROWS,
  analyzeSourceBuffer,
  buildFallbackPortrait,
  computeSquareCrop,
  getAdaptiveAsciiDimensions,
  processRgbaToPortraitGrid,
  renderAsciiLines,
} from '../js/ascii.js';

describe('ASCII portrait algorithm, adaptive resolution, and theme ramps', () => {
  it('uses an exact 2:1 character grid and adapts resolution cleanly by viewport', () => {
    assert.equal(ASCII_COLS / ASCII_ROWS, 2);
    for (const vw of [320, 375, 430, 768, 1024, 1280, 1440, 1920]) {
      const full = getAdaptiveAsciiDimensions(vw, { compact: false });
      const compact = getAdaptiveAsciiDimensions(vw, { compact: true });
      assert.equal(full.cols / full.rows, 2);
      assert.equal(compact.cols / compact.rows, 2);
      assert.ok(full.cols >= compact.cols);
    }
    assert.ok(getAdaptiveAsciiDimensions(1920).cols > getAdaptiveAsciiDimensions(320).cols);
  });

  it('computes square crops without distortion and biases tall portraits upward', () => {
    assert.deepEqual(computeSquareCrop(200, 200), { sx: 0, sy: 0, side: 200 });
    assert.deepEqual(computeSquareCrop(400, 200), { sx: 100, sy: 0, side: 200 });
    const tall = computeSquareCrop(200, 400);
    assert.equal(tall.side, 200);
    assert.equal(tall.sx, 0);
    assert.equal(tall.sy, 60); // 30% from top keeps head/eyes centered
  });

  it('builds exact-dimension framed ASCII monogram fallbacks at default and adaptive sizes', () => {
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

    // Dynamic fallback resizing
    const mobileLines = renderAsciiLines(portrait, { cols: 44, rows: 22 });
    assert.equal(mobileLines.length, 22);
    for (const line of mobileLines) {
      assert.equal(line.length, 44);
    }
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

  it('detects flat-white cutout illustrations and keeps outer backdrop empty on dark themes', () => {
    // 16x16 white canvas with a dark 6x6 centered square silhouette (like an icon/Octocat)
    const w = 16;
    const h = 16;
    const rgba = new Uint8ClampedArray(w * h * 4);
    for (let y = 0; y < h; y += 1) {
      for (let x = 0; x < w; x += 1) {
        const off = (y * w + x) * 4;
        const isSubject = x >= 5 && x <= 10 && y >= 5 && y <= 10;
        const v = isSubject ? 25 : 255;
        rgba[off] = v;
        rgba[off + 1] = v;
        rgba[off + 2] = v;
        rgba[off + 3] = 255;
      }
    }
    const sourceBuffer = analyzeSourceBuffer(rgba, w, h);
    assert.equal(sourceBuffer.invertDarkIllustration, true);

    const processed = processRgbaToPortraitGrid(rgba, w, h, 16, 8);
    const lines = renderAsciiLines({ source: 'avatar', ...processed }, { isLightTheme: false });
    // Corner outer backdrop must be blank space, while centered silhouette glows with dense ink
    assert.equal(lines[0][0], ' ');
    assert.notEqual(lines[4][8], ' ');
  });

  it('stretches low-contrast images across the dynamic range via CLAHE + percentile normalization', () => {
    const w = 16;
    const h = 8;
    const rgba = new Uint8ClampedArray(w * h * 4);
    for (let y = 0; y < h; y += 1) {
      for (let x = 0; x < w; x += 1) {
        const off = (y * w + x) * 4;
        const v = Math.round(90 + (x / (w - 1)) * 65);
        rgba[off] = v;
        rgba[off + 1] = v;
        rgba[off + 2] = v;
        rgba[off + 3] = 255;
      }
    }
    const processed = processRgbaToPortraitGrid(rgba, w, h, w, h);
    const min = Math.min(...processed.grid);
    const max = Math.max(...processed.grid);
    assert.ok(min < 25, `expected dark end stretched near 0, got ${min}`);
    assert.ok(max > 230, `expected bright end stretched near 255, got ${max}`);
  });
});

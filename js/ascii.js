/**
 * Browser ASCII art portrait generator for Terminal Neofetch cards.
 * Samples the GitHub avatar image with CORS onto a small offscreen canvas,
 * auto-contrasts luminance, and converts to crisp monospace ASCII lines.
 * Falls back cleanly to a framed ASCII initials monogram if the image cannot load.
 */

import { getInitials, sanitizeHttpsUrl, truncateText } from './utils.js';

export const ASCII_COLS = 34;
export const ASCII_ROWS = 18;

const DARK_RAMP = ' .:-=+*#%@';
const LIGHT_RAMP = '@%#*+=-:. ';
const AVATAR_TIMEOUT_MS = 6000;

// Clean 5x7 bitmap glyph table for crisp ASCII fallback initials
const PIXEL_FONT = Object.freeze({
  A: [' ### ', '#   #', '#   #', '#####', '#   #', '#   #', '#   #'],
  B: ['#### ', '#   #', '#   #', '#### ', '#   #', '#   #', '#### '],
  C: [' ####', '#    ', '#    ', '#    ', '#    ', '#    ', ' ####'],
  D: ['#### ', '#   #', '#   #', '#   #', '#   #', '#   #', '#### '],
  E: ['#####', '#    ', '#    ', '#### ', '#    ', '#    ', '#####'],
  F: ['#####', '#    ', '#    ', '#### ', '#    ', '#    ', '#    '],
  G: [' ####', '#    ', '#    ', '# ###', '#   #', '#   #', ' ####'],
  H: ['#   #', '#   #', '#   #', '#####', '#   #', '#   #', '#   #'],
  I: [' ### ', '  #  ', '  #  ', '  #  ', '  #  ', '  #  ', ' ### '],
  J: ['  ###', '   # ', '   # ', '   # ', '#  # ', '#  # ', ' ##  '],
  K: ['#   #', '#  # ', '# #  ', '##   ', '# #  ', '#  # ', '#   #'],
  L: ['#    ', '#    ', '#    ', '#    ', '#    ', '#    ', '#####'],
  M: ['#   #', '## ##', '# # #', '#   #', '#   #', '#   #', '#   #'],
  N: ['#   #', '##  #', '# # #', '#  ##', '#   #', '#   #', '#   #'],
  O: [' ### ', '#   #', '#   #', '#   #', '#   #', '#   #', ' ### '],
  P: ['#### ', '#   #', '#   #', '#### ', '#    ', '#    ', '#    '],
  Q: [' ### ', '#   #', '#   #', '#   #', '# # #', '#  # ', ' ## #'],
  R: ['#### ', '#   #', '#   #', '#### ', '# #  ', '#  # ', '#   #'],
  S: [' ####', '#    ', '#    ', ' ### ', '    #', '    #', '#### '],
  T: ['#####', '  #  ', '  #  ', '  #  ', '  #  ', '  #  ', '  #  '],
  U: ['#   #', '#   #', '#   #', '#   #', '#   #', '#   #', ' ### '],
  V: ['#   #', '#   #', '#   #', '#   #', '#   #', ' # # ', '  #  '],
  W: ['#   #', '#   #', '#   #', '#   #', '# # #', '## ##', '#   #'],
  X: ['#   #', '#   #', ' # # ', '  #  ', ' # # ', '#   #', '#   #'],
  Y: ['#   #', '#   #', ' # # ', '  #  ', '  #  ', '  #  ', '  #  '],
  Z: ['#####', '    #', '   # ', '  #  ', ' #   ', '#    ', '#####'],
  0: [' ### ', '#  ##', '# # #', '# # #', '##  #', '#   #', ' ### '],
  1: ['  #  ', ' ##  ', '  #  ', '  #  ', '  #  ', '  #  ', ' ### '],
  2: [' ### ', '#   #', '    #', '  ## ', ' #   ', '#    ', '#####'],
  3: ['#### ', '    #', '    #', ' ### ', '    #', '    #', '#### '],
  4: ['#   #', '#   #', '#   #', '#####', '    #', '    #', '    #'],
  5: ['#####', '#    ', '#### ', '    #', '    #', '#   #', ' ### '],
  6: [' ### ', '#    ', '#### ', '#   #', '#   #', '#   #', ' ### '],
  7: ['#####', '    #', '   # ', '  #  ', '  #  ', '  #  ', '  #  '],
  8: [' ### ', '#   #', '#   #', ' ### ', '#   #', '#   #', ' ### '],
  9: [' ### ', '#   #', '#   #', ' ####', '    #', '    #', ' ### '],
  '?': [' ### ', '#   #', '    #', '  ## ', '  #  ', '     ', '  #  '],
});

const portraitCache = new Map();

function buildSizedAvatarUrl(avatarUrl) {
  const safe = sanitizeHttpsUrl(avatarUrl);
  if (!safe) return null;
  try {
    const url = new URL(safe);
    if (url.hostname.endsWith('githubusercontent.com')) {
      url.searchParams.set('s', '160');
    }
    return url.href;
  } catch {
    return safe;
  }
}

/**
 * Build a framed ASCII monogram block when an avatar cannot be loaded or sampled.
 * @param {string} name
 * @param {string} login
 * @returns {{ source: 'fallback', cols: number, rows: number, lines: string[], initials: string }}
 */
export function buildFallbackPortrait(name, login) {
  const initials = getInitials(name, login);
  const innerWidth = ASCII_COLS - 2;
  const topBottom = `+${'-'.repeat(innerWidth)}+`;
  const emptyRow = `|${' '.repeat(innerWidth)}|`;

  const chars = initials.split('').map((ch) => PIXEL_FONT[ch] || PIXEL_FONT['?']);
  const glyphRows = [];
  for (let row = 0; row < 7; row += 1) {
    // Double horizontal scale so letters look bold and balanced inside 34 cols
    const combined = chars
      .map((glyph) => glyph[row].replace(/#/g, '##').replace(/ /g, '  '))
      .join('   ');
    const padTotal = Math.max(0, innerWidth - combined.length);
    const padLeft = Math.floor(padTotal / 2);
    const padRight = padTotal - padLeft;
    glyphRows.push(`|${' '.repeat(padLeft)}${combined.slice(0, innerWidth)}${' '.repeat(padRight)}|`);
  }

  const label = truncateText(`@${login || 'github'}`, innerWidth - 4);
  const labelPadTotal = Math.max(0, innerWidth - label.length);
  const labelLeft = Math.floor(labelPadTotal / 2);
  const labelRight = labelPadTotal - labelLeft;
  const labelRow = `|${' '.repeat(labelLeft)}${label}${' '.repeat(labelRight)}|`;

  const lines = [
    topBottom,
    emptyRow,
    emptyRow,
    emptyRow,
    ...glyphRows,
    emptyRow,
    emptyRow,
    labelRow,
    emptyRow,
    emptyRow,
    emptyRow,
    topBottom,
  ].slice(0, ASCII_ROWS);

  return {
    source: 'fallback',
    cols: ASCII_COLS,
    rows: lines.length,
    lines,
    initials,
  };
}

function loadCorsImage(url) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.decoding = 'async';

    let settled = false;
    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      reject(new Error('Avatar load timeout'));
    }, AVATAR_TIMEOUT_MS);

    img.onload = () => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve(img);
    };

    img.onerror = () => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      reject(new Error('Avatar load failed'));
    };

    img.src = url;
  });
}

/**
 * Sample an avatar image into a normalized luminance grid (0..255).
 * Returns a portrait object that can be rendered cleanly on dark or light themes.
 * @param {{ avatarUrl?: string | null, name?: string, login?: string }} profile
 */
export async function generateAsciiPortrait(profile) {
  const login = profile?.login || 'github';
  const name = profile?.name || login;
  const sizedUrl = buildSizedAvatarUrl(profile?.avatarUrl);

  if (!sizedUrl || typeof document === 'undefined') {
    return buildFallbackPortrait(name, login);
  }

  if (portraitCache.has(sizedUrl)) {
    return portraitCache.get(sizedUrl);
  }

  try {
    const img = await loadCorsImage(sizedUrl);
    const canvas = document.createElement('canvas');
    canvas.width = ASCII_COLS;
    canvas.height = ASCII_ROWS;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) {
      return buildFallbackPortrait(name, login);
    }

    // Center-crop square source to fill ASCII grid cleanly
    const side = Math.min(img.naturalWidth || img.width, img.naturalHeight || img.height);
    const sx = ((img.naturalWidth || img.width) - side) / 2;
    const sy = ((img.naturalHeight || img.height) - side) / 2;
    ctx.drawImage(img, sx, sy, side, side, 0, 0, ASCII_COLS, ASCII_ROWS);

    const { data } = ctx.getImageData(0, 0, ASCII_COLS, ASCII_ROWS);
    const rawLum = new Float32Array(ASCII_COLS * ASCII_ROWS);
    let minLum = 255;
    let maxLum = 0;

    for (let i = 0; i < rawLum.length; i += 1) {
      const offset = i * 4;
      const alpha = data[offset + 3] / 255;
      // Blend transparent pixels against dark charcoal baseline
      const r = data[offset] * alpha + 22 * (1 - alpha);
      const g = data[offset + 1] * alpha + 25 * (1 - alpha);
      const b = data[offset + 2] * alpha + 32 * (1 - alpha);
      const lum = 0.299 * r + 0.587 * g + 0.114 * b;
      rawLum[i] = lum;
      if (lum < minLum) minLum = lum;
      if (lum > maxLum) maxLum = lum;
    }

    // Contrast stretch so avatars with subtle lighting remain distinct
    const span = maxLum - minLum;
    const grid = new Uint8Array(rawLum.length);
    for (let i = 0; i < rawLum.length; i += 1) {
      const norm = span > 18 ? ((rawLum[i] - minLum) / span) * 255 : rawLum[i];
      grid[i] = Math.max(0, Math.min(255, Math.round(norm)));
    }

    const portrait = {
      source: 'avatar',
      cols: ASCII_COLS,
      rows: ASCII_ROWS,
      grid,
      initials: getInitials(name, login),
    };

    portraitCache.set(sizedUrl, portrait);
    return portrait;
  } catch {
    return buildFallbackPortrait(name, login);
  }
}

/**
 * Convert a portrait object into ASCII string lines tailored for dark or light terminal themes.
 * @param {object} portrait
 * @param {{ isLightTheme?: boolean }} [options]
 * @returns {string[]}
 */
export function renderAsciiLines(portrait, { isLightTheme = false } = {}) {
  if (!portrait) return buildFallbackPortrait('?', 'github').lines;
  if (portrait.source === 'fallback' && Array.isArray(portrait.lines)) {
    return portrait.lines;
  }

  const ramp = isLightTheme ? LIGHT_RAMP : DARK_RAMP;
  const maxIndex = ramp.length - 1;
  const lines = [];

  for (let row = 0; row < portrait.rows; row += 1) {
    let line = '';
    const rowStart = row * portrait.cols;
    for (let col = 0; col < portrait.cols; col += 1) {
      const lum = portrait.grid[rowStart + col];
      const charIndex = Math.min(maxIndex, Math.floor((lum / 256) * ramp.length));
      line += ramp[charIndex];
    }
    lines.push(line);
  }

  return lines;
}

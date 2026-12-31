/**
 * Browser ASCII art portrait generator for Terminal Neofetch cards.
 * Uses a true 2:1 character grid (44x22) to preserve 1:1 square image proportions,
 * area-averaged supersampling for clean downscaling of any avatar size,
 * percentile contrast normalization + subtle edge enhancement for facial recognition,
 * transparency preservation across dark and light themes,
 * and a crisp framed ASCII initials monogram fallback when an avatar cannot load.
 */

import { getInitials, sanitizeHttpsUrl, truncateText } from './utils.js';

// Exact 2:1 column-to-row ratio matches monospace cell aspect (~0.6em x 1.2em) so avatars stay 1:1 square
export const ASCII_COLS = 44;
export const ASCII_ROWS = 22;

// 15-step perceptually calibrated density ramp (smooth midtones, zero messy text noise)
export const DARK_RAMP = ' .,:;-~=+*oO#%@';
export const LIGHT_RAMP = '@%#Oo*+=~-;:,. ';

const SUPERSAMPLE_FACTOR = 3;
const ALPHA_OPAQUE_THRESHOLD = 38; // ~15% opacity cutoff for transparent PNG backgrounds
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
  7: ['#####', '    #', '   # ', '  #  ', ' #   ', ' #   ', ' #   '],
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
      url.searchParams.set('s', '240');
    }
    return url.href;
  } catch {
    return safe;
  }
}

/**
 * Compute a centered square source crop rectangle, biasing slightly upward on tall
 * portrait photos so faces/heads are never clipped.
 * @param {number} naturalWidth
 * @param {number} naturalHeight
 * @returns {{ sx: number, sy: number, side: number }}
 */
export function computeSquareCrop(naturalWidth, naturalHeight) {
  const w = Math.max(1, naturalWidth || 1);
  const h = Math.max(1, naturalHeight || 1);
  const side = Math.min(w, h);
  const sx = Math.floor((w - side) / 2);
  const sy = h > w ? Math.floor((h - side) * 0.35) : 0;
  return { sx, sy, side };
}

function softSCurve(t) {
  // Subtle S-curve preserving facial midtones while deepening shadows and clarifying highlights
  const k = 1.9;
  const denom = Math.tanh(k * 0.5);
  const curved = 0.5 + (0.5 * Math.tanh(k * (t - 0.5))) / denom;
  return 0.72 * t + 0.28 * curved;
}

/**
 * Pure image-processing pipeline: converts an RGBA pixel buffer into a contrast-normalized,
 * edge-enhanced luminance grid + alpha mask sized to (cols x rows).
 * @param {Uint8ClampedArray | Uint8Array} rgba
 * @param {number} srcWidth
 * @param {number} srcHeight
 * @param {number} [cols]
 * @param {number} [rows]
 * @returns {{ cols: number, rows: number, grid: Uint8Array, alpha: Uint8Array }}
 */
export function processRgbaToPortraitGrid(
  rgba,
  srcWidth,
  srcHeight,
  cols = ASCII_COLS,
  rows = ASCII_ROWS,
) {
  const totalCells = cols * rows;
  const rawLum = new Float32Array(totalCells);
  const alpha = new Uint8Array(totalCells);
  const opaqueValues = [];

  // 1. Area-averaged box downsampling into exact (cols x rows) grid
  for (let row = 0; row < rows; row += 1) {
    const y0 = Math.floor((row * srcHeight) / rows);
    const y1 = Math.max(y0 + 1, Math.floor(((row + 1) * srcHeight) / rows));

    for (let col = 0; col < cols; col += 1) {
      const x0 = Math.floor((col * srcWidth) / cols);
      const x1 = Math.max(x0 + 1, Math.floor(((col + 1) * srcWidth) / cols));

      let weightedLumSum = 0;
      let alphaWeightSum = 0;
      let alphaSum = 0;
      let pixelCount = 0;

      for (let y = y0; y < y1; y += 1) {
        const rowOffset = y * srcWidth;
        for (let x = x0; x < x1; x += 1) {
          const off = (rowOffset + x) * 4;
          const a = rgba[off + 3];
          const aNorm = a / 255;
          // Rec. 709 perceptual luminance (accurate for skin tones and portraits)
          const lum = 0.2126 * rgba[off] + 0.7152 * rgba[off + 1] + 0.0722 * rgba[off + 2];

          weightedLumSum += lum * aNorm;
          alphaWeightSum += aNorm;
          alphaSum += a;
          pixelCount += 1;
        }
      }

      const idx = row * cols + col;
      const avgAlpha = pixelCount > 0 ? Math.round(alphaSum / pixelCount) : 0;
      alpha[idx] = avgAlpha;

      if (avgAlpha >= ALPHA_OPAQUE_THRESHOLD && alphaWeightSum > 0) {
        const cellLum = weightedLumSum / alphaWeightSum;
        rawLum[idx] = cellLum;
        opaqueValues.push(cellLum);
      } else {
        rawLum[idx] = 0;
      }
    }
  }

  // 2. Percentile contrast normalization (p3..p97) so single specular dots never flatten portraits
  let pLow = 0;
  let pHigh = 255;
  if (opaqueValues.length > 0) {
    opaqueValues.sort((a, b) => a - b);
    const lowIdx = Math.floor((opaqueValues.length - 1) * 0.03);
    const highIdx = Math.ceil((opaqueValues.length - 1) * 0.97);
    pLow = opaqueValues[lowIdx];
    pHigh = opaqueValues[highIdx];
  }

  const span = pHigh - pLow;
  const normalized = new Float32Array(totalCells);
  for (let i = 0; i < totalCells; i += 1) {
    if (alpha[i] < ALPHA_OPAQUE_THRESHOLD) {
      normalized[i] = 0;
      continue;
    }
    const stretched =
      span > 16 ? Math.max(0, Math.min(1, (rawLum[i] - pLow) / span)) : rawLum[i] / 255;
    normalized[i] = softSCurve(stretched) * 255;
  }

  // 3. Subtle 3x3 unsharp enhancement on opaque cells to crisp eyes, glasses, hair, and outlines
  const grid = new Uint8Array(totalCells);
  const sharpenAmount = 0.42;

  for (let row = 0; row < rows; row += 1) {
    for (let col = 0; col < cols; col += 1) {
      const idx = row * cols + col;
      if (alpha[idx] < ALPHA_OPAQUE_THRESHOLD) {
        grid[idx] = 0;
        continue;
      }

      let neighborSum = 0;
      let neighborWeight = 0;
      for (let dy = -1; dy <= 1; dy += 1) {
        const ny = row + dy;
        if (ny < 0 || ny >= rows) continue;
        for (let dx = -1; dx <= 1; dx += 1) {
          const nx = col + dx;
          if (nx < 0 || nx >= cols || (dx === 0 && dy === 0)) continue;
          const nIdx = ny * cols + nx;
          if (alpha[nIdx] < ALPHA_OPAQUE_THRESHOLD) continue;
          const weight = dx === 0 || dy === 0 ? 2 : 1;
          neighborSum += normalized[nIdx] * weight;
          neighborWeight += weight;
        }
      }

      const center = normalized[idx];
      const enhanced =
        neighborWeight > 0
          ? center + (center - neighborSum / neighborWeight) * sharpenAmount
          : center;

      grid[idx] = Math.max(0, Math.min(255, Math.round(enhanced)));
    }
  }

  return { cols, rows, grid, alpha };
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
    // Double horizontal scale so letters look bold and well-proportioned inside 44 cols
    const combined = chars
      .map((glyph) => glyph[row].replace(/#/g, '##').replace(/ /g, '  '))
      .join('    ');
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

  // Dynamically balance vertical padding to fit ASCII_ROWS cleanly
  const contentHeight = glyphRows.length + 2 + 1; // 7 glyph + 2 spacer + 1 label = 10
  const innerRows = Math.max(contentHeight, ASCII_ROWS - 2);
  const topPad = Math.floor((innerRows - contentHeight) / 2);
  const bottomPad = Math.max(0, innerRows - contentHeight - topPad);

  const lines = [
    topBottom,
    ...Array(topPad).fill(emptyRow),
    ...glyphRows,
    emptyRow,
    emptyRow,
    labelRow,
    ...Array(bottomPad).fill(emptyRow),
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
 * Sample an avatar image into a normalized, contrast-balanced luminance grid (0..255).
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
    const natW = img.naturalWidth || img.width;
    const natH = img.naturalHeight || img.height;
    if (!natW || !natH) {
      return buildFallbackPortrait(name, login);
    }

    // Fixed supersampled working canvas bounds memory/CPU for arbitrarily large avatars
    const sampleW = ASCII_COLS * SUPERSAMPLE_FACTOR;
    const sampleH = ASCII_ROWS * SUPERSAMPLE_FACTOR;
    const canvas = document.createElement('canvas');
    canvas.width = sampleW;
    canvas.height = sampleH;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) {
      return buildFallbackPortrait(name, login);
    }

    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';

    const { sx, sy, side } = computeSquareCrop(natW, natH);
    ctx.drawImage(img, sx, sy, side, side, 0, 0, sampleW, sampleH);

    const { data } = ctx.getImageData(0, 0, sampleW, sampleH);
    const processed = processRgbaToPortraitGrid(data, sampleW, sampleH, ASCII_COLS, ASCII_ROWS);

    const portrait = {
      source: 'avatar',
      cols: processed.cols,
      rows: processed.rows,
      grid: processed.grid,
      alpha: processed.alpha,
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
 * Transparent pixels always render as clean background spaces on both dark and light themes.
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
  // Slight gamma calibration prevents bright highlights from turning into solid '@' blobs on dark themes
  const gamma = isLightTheme ? 0.96 : 1.08;
  const hasAlpha = portrait.alpha && portrait.alpha.length === portrait.grid.length;
  const lines = [];

  for (let row = 0; row < portrait.rows; row += 1) {
    let line = '';
    const rowStart = row * portrait.cols;
    for (let col = 0; col < portrait.cols; col += 1) {
      const idx = rowStart + col;
      if (hasAlpha && portrait.alpha[idx] < ALPHA_OPAQUE_THRESHOLD) {
        line += ' ';
        continue;
      }
      const lum = portrait.grid[idx];
      const adjusted = lum <= 0 ? 0 : lum >= 255 ? 1 : Math.pow(lum / 255, gamma);
      const charIndex = Math.min(maxIndex, Math.round(adjusted * maxIndex));
      line += ramp[charIndex];
    }
    lines.push(line);
  }

  return lines;
}

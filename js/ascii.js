/**
 * Advanced browser ASCII portrait generator for Terminal Neofetch cards.
 * Pipeline:
 *   1. Smart square crop (upward bias on tall portrait photos to protect faces)
 *   2. Canonical 160x160 offscreen sampling (bounds CPU/memory for huge avatars)
 *   3. Exact sRGB -> Linear RGB area averaging -> CIE L* perceptual lightness
 *   4. Flat-white cutout backdrop detection (keeps logos/illustrations crisp on dark terminals)
 *   5. Adaptive local contrast (CLAHE 4x4 tiles + bilinear interpolation) blended with
 *      p2..p98 global normalization so bright backgrounds/shirts never flatten faces
 *   6. Sobel edge-aware local detail preservation (protects eyes, glasses, mouth, hairlines)
 *   7. Centered monotonic ASCII density ramp with gentle 2x2 Bayer anti-banding
 *   8. Dynamic resolution scaling (44x22 up to 64x32) from the cached canonical source
 *   9. Graceful framed ASCII initials monogram fallback on missing/failed/CORS-blocked avatars
 */

import { getInitials, sanitizeHttpsUrl, truncateText } from './utils.js';

// Default desktop/export 2:1 grid (exact 2:1 ratio matches monospace cell aspect ~0.56em x 1.12em)
export const ASCII_COLS = 60;
export const ASCII_ROWS = 30;

// 13-step symmetric, vertically centered ASCII ramp (zero noisy ascender/descender jitter)
export const DARK_RAMP = ' .:-~=+*oO#%@';
export const LIGHT_RAMP = '@%#Oo*+=~-:. ';

const CANONICAL_SIZE = 160;
const ALPHA_OPAQUE_THRESHOLD = 38; // ~15% opacity cutoff
const AVATAR_TIMEOUT_MS = 6000;

// Precomputed 256-entry exact sRGB -> Linear RGB lookup table
const SRGB_TO_LINEAR = new Float32Array(256);
for (let i = 0; i < 256; i += 1) {
  const c = i / 255;
  SRGB_TO_LINEAR[i] = c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
}

// Subtle 2x2 Bayer ordered matrix centered around 0 to eliminate smooth facial contour banding
const BAYER_2X2 = [
  [-0.375, 0.125],
  [0.375, -0.125],
];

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
      url.searchParams.set('s', '256');
    }
    return url.href;
  } catch {
    return safe;
  }
}

/**
 * Dynamically pick the optimal 2:1 ASCII character grid resolution for the current viewport.
 * @param {number} viewportWidth
 * @param {{ compact?: boolean }} [options]
 * @returns {{ cols: number, rows: number }}
 */
export function getAdaptiveAsciiDimensions(viewportWidth = 1280, { compact = false } = {}) {
  const vw = Number.isFinite(viewportWidth) && viewportWidth > 0 ? viewportWidth : 1280;
  if (compact) {
    if (vw < 375) return { cols: 36, rows: 18 };
    if (vw < 1200) return { cols: 40, rows: 20 };
    return { cols: 44, rows: 22 };
  }
  if (vw < 375) return { cols: 44, rows: 22 };
  if (vw < 768) return { cols: 52, rows: 26 };
  if (vw < 960) return { cols: 54, rows: 27 };
  if (vw < 1600) return { cols: 60, rows: 30 };
  return { cols: 64, rows: 32 };
}

/**
 * Compute a centered square source crop rectangle, biasing slightly upward on tall
 * portrait photos so faces/eyes are never cropped off.
 * @param {number} naturalWidth
 * @param {number} naturalHeight
 * @returns {{ sx: number, sy: number, side: number }}
 */
export function computeSquareCrop(naturalWidth, naturalHeight) {
  const w = Math.max(1, naturalWidth || 1);
  const h = Math.max(1, naturalHeight || 1);
  const side = Math.min(w, h);
  const sx = Math.floor((w - side) / 2);
  const sy = h > w ? Math.floor((h - side) * 0.3) : 0;
  return { sx, sy, side };
}

function linearYToCieLStar(y) {
  const clamped = Math.max(0, Math.min(1, y));
  // Standard CIE L* perceptual lightness scaled to [0, 1]
  const l = clamped > 0.008856 ? 1.16 * Math.cbrt(clamped) - 0.16 : 9.03296296 * clamped;
  return Math.max(0, Math.min(1, l));
}

function smoothstep(edge0, edge1, x) {
  const t = Math.max(0, Math.min(1, (x - edge0) / Math.max(1e-6, edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

/**
 * Analyze an RGBA source buffer once into linear RGB, alpha, CIE L*, and flat-white
 * cutout backdrop classification (e.g., Octocat or logos on pure-white backgrounds).
 */
export function analyzeSourceBuffer(rgba, width, height) {
  const count = width * height;
  const linR = new Float32Array(count);
  const linG = new Float32Array(count);
  const linB = new Float32Array(count);
  const alpha = new Uint8Array(count);
  const cieL = new Float32Array(count);
  const chroma = new Uint8Array(count);

  for (let i = 0; i < count; i += 1) {
    const off = i * 4;
    const r = rgba[off];
    const g = rgba[off + 1];
    const b = rgba[off + 2];
    const a = rgba[off + 3];

    const lr = SRGB_TO_LINEAR[r];
    const lg = SRGB_TO_LINEAR[g];
    const lb = SRGB_TO_LINEAR[b];
    linR[i] = lr;
    linG[i] = lg;
    linB[i] = lb;
    alpha[i] = a;
    cieL[i] = linearYToCieLStar(0.2126 * lr + 0.7152 * lg + 0.0722 * lb);
    chroma[i] = Math.max(r, g, b) - Math.min(r, g, b);
  }

  // Detect solid flat-white cutout backdrop from the 1px outer border
  const backdropMask = new Uint8Array(count);
  let invertDarkIllustration = false;

  if (width >= 8 && height >= 8) {
    let borderTotal = 0;
    let borderNearWhite = 0;
    const seeds = [];

    const checkBorderPixel = (x, y) => {
      const idx = y * width + x;
      if (alpha[idx] < ALPHA_OPAQUE_THRESHOLD) return;
      borderTotal += 1;
      if (cieL[idx] >= 0.9 && chroma[idx] <= 26) {
        borderNearWhite += 1;
        seeds.push(idx);
      }
    };

    for (let x = 0; x < width; x += 1) {
      checkBorderPixel(x, 0);
      checkBorderPixel(x, height - 1);
    }
    for (let y = 1; y < height - 1; y += 1) {
      checkBorderPixel(0, y);
      checkBorderPixel(width - 1, y);
    }

    if (borderTotal > 0 && borderNearWhite / borderTotal >= 0.72) {
      // Iterative BFS flood-fill across connected flat light outer pixels only
      const queue = new Int32Array(count);
      let head = 0;
      let tail = 0;

      for (let i = 0; i < seeds.length; i += 1) {
        const s = seeds[i];
        if (!backdropMask[s]) {
          backdropMask[s] = 1;
          queue[tail] = s;
          tail += 1;
        }
      }

      while (head < tail) {
        const idx = queue[head];
        head += 1;
        const x = idx % width;
        const y = (idx - x) / width;

        const neighbors = [
          x > 0 ? idx - 1 : -1,
          x < width - 1 ? idx + 1 : -1,
          y > 0 ? idx - width : -1,
          y < height - 1 ? idx + width : -1,
        ];

        for (let n = 0; n < 4; n += 1) {
          const nIdx = neighbors[n];
          if (nIdx < 0 || backdropMask[nIdx]) continue;
          if (alpha[nIdx] >= ALPHA_OPAQUE_THRESHOLD && cieL[nIdx] >= 0.85 && chroma[nIdx] <= 32) {
            backdropMask[nIdx] = 1;
            queue[tail] = nIdx;
            tail += 1;
          }
        }
      }

      const backdropCount = tail;
      const backdropRatio = backdropCount / count;

      // Measure foreground median lightness to decide if this is a dark-ink illustration on white
      const fgL = [];
      for (let i = 0; i < count; i += 1) {
        if (!backdropMask[i] && alpha[i] >= ALPHA_OPAQUE_THRESHOLD) {
          fgL.push(cieL[i]);
        }
      }

      if (backdropRatio >= 0.14 && fgL.length > count * 0.05) {
        fgL.sort((a, b) => a - b);
        const medianFg = fgL[Math.floor(fgL.length / 2)];
        // If foreground is dark ink on white (like Octocat or logos), invert foreground on dark themes
        if (medianFg < 0.56) {
          invertDarkIllustration = true;
        } else {
          // Light subject on white backdrop: keep full image untouched
          backdropMask.fill(0);
        }
      } else {
        backdropMask.fill(0);
      }
    }
  }

  return {
    width,
    height,
    linR,
    linG,
    linB,
    alpha,
    backdropMask,
    invertDarkIllustration,
  };
}

/**
 * Contrast-Limited Adaptive Histogram Equalization (CLAHE) with bilinear tile interpolation.
 * Equalizes local contrast inside faces independently of bright shirts or bright walls.
 */
function applyClahe(lGrid, validMask, cols, rows, tilesX = 4, tilesY = 4, clipFactor = 2.2) {
  const bins = 64;
  const txCount = Math.max(1, Math.min(tilesX, Math.floor(cols / 4)));
  const tyCount = Math.max(1, Math.min(tilesY, Math.floor(rows / 4)));
  const cdfs = new Array(txCount * tyCount);

  for (let ty = 0; ty < tyCount; ty += 1) {
    const y0 = Math.floor((ty * rows) / tyCount);
    const y1 = Math.max(y0 + 1, Math.floor(((ty + 1) * rows) / tyCount));

    for (let tx = 0; tx < txCount; tx += 1) {
      const x0 = Math.floor((tx * cols) / txCount);
      const x1 = Math.max(x0 + 1, Math.floor(((tx + 1) * cols) / txCount));

      const hist = new Float32Array(bins);
      let tileCount = 0;

      for (let y = y0; y < y1; y += 1) {
        const rowOff = y * cols;
        for (let x = x0; x < x1; x += 1) {
          const idx = rowOff + x;
          if (!validMask[idx]) continue;
          const b = Math.min(bins - 1, Math.max(0, Math.floor(lGrid[idx] * (bins - 1))));
          hist[b] += 1;
          tileCount += 1;
        }
      }

      const cdf = new Float32Array(bins);
      if (tileCount < 4) {
        // Identity fallback for empty/mostly-transparent tiles
        for (let b = 0; b < bins; b += 1) cdf[b] = b / (bins - 1);
        cdfs[ty * txCount + tx] = cdf;
        continue;
      }

      // Contrast limiting: clip peaks and redistribute excess evenly across bins
      const limit = Math.max(1, (tileCount / bins) * clipFactor);
      let excess = 0;
      for (let b = 0; b < bins; b += 1) {
        if (hist[b] > limit) {
          excess += hist[b] - limit;
          hist[b] = limit;
        }
      }
      const addPerBin = excess / bins;
      let running = 0;
      let firstNonZero = -1;
      for (let b = 0; b < bins; b += 1) {
        running += hist[b] + addPerBin;
        cdf[b] = running;
        if (firstNonZero < 0 && running > 0) firstNonZero = running;
      }
      const denom = Math.max(1e-6, running - firstNonZero);
      for (let b = 0; b < bins; b += 1) {
        cdf[b] = Math.max(0, Math.min(1, (cdf[b] - firstNonZero) / denom));
      }

      cdfs[ty * txCount + tx] = cdf;
    }
  }

  const out = new Float32Array(cols * rows);
  const tileW = cols / txCount;
  const tileH = rows / tyCount;

  for (let y = 0; y < rows; y += 1) {
    const gy = (y + 0.5) / tileH - 0.5;
    const ty0 = Math.max(0, Math.min(tyCount - 1, Math.floor(gy)));
    const ty1 = Math.max(0, Math.min(tyCount - 1, ty0 + 1));
    const wy = Math.max(0, Math.min(1, gy - ty0));

    for (let x = 0; x < cols; x += 1) {
      const idx = y * cols + x;
      if (!validMask[idx]) continue;

      const gx = (x + 0.5) / tileW - 0.5;
      const tx0 = Math.max(0, Math.min(txCount - 1, Math.floor(gx)));
      const tx1 = Math.max(0, Math.min(txCount - 1, tx0 + 1));
      const wx = Math.max(0, Math.min(1, gx - tx0));

      const bin = Math.min(bins - 1, Math.max(0, Math.floor(lGrid[idx] * (bins - 1))));
      const v00 = cdfs[ty0 * txCount + tx0][bin];
      const v10 = cdfs[ty0 * txCount + tx1][bin];
      const v01 = cdfs[ty1 * txCount + tx0][bin];
      const v11 = cdfs[ty1 * txCount + tx1][bin];

      const top = v00 * (1 - wx) + v10 * wx;
      const bot = v01 * (1 - wx) + v11 * wx;
      out[idx] = top * (1 - wy) + bot * wy;
    }
  }

  return out;
}

/**
 * Edge-gated Sobel facial detail preservation:
 * sharpens eyes, glasses, mouth, jawline, and hair boundaries without amplifying flat noise.
 */
function applyEdgeAwareEnhancement(lGrid, validMask, cols, rows, maxGain = 0.52) {
  const out = new Float32Array(cols * rows);

  const sample = (x, y, fallback) => {
    if (x < 0 || x >= cols || y < 0 || y >= rows) return fallback;
    const i = y * cols + x;
    return validMask[i] ? lGrid[i] : fallback;
  };

  for (let y = 0; y < rows; y += 1) {
    for (let x = 0; x < cols; x += 1) {
      const idx = y * cols + x;
      if (!validMask[idx]) continue;

      const c = lGrid[idx];
      const tl = sample(x - 1, y - 1, c);
      const t = sample(x, y - 1, c);
      const tr = sample(x + 1, y - 1, c);
      const l = sample(x - 1, y, c);
      const r = sample(x + 1, y, c);
      const bl = sample(x - 1, y + 1, c);
      const b = sample(x, y + 1, c);
      const br = sample(x + 1, y + 1, c);

      // Sobel gradient magnitude (edge detector)
      const gx = -tl + tr - 2 * l + 2 * r - bl + br;
      const gy = -tl - 2 * t - tr + bl + 2 * b + br;
      const gradMag = Math.hypot(gx, gy) * 0.25;

      // Gaussian-weighted local mean
      const blur = (tl + tr + bl + br + 2 * (t + b + l + r) + 4 * c) / 16;
      const detail = c - blur;

      // Only sharpen meaningful contours (keeps smooth skin/backgrounds noise-free)
      const edgeGate = smoothstep(0.05, 0.26, gradMag);
      const gain = maxGain * edgeGate;

      // Extra slight valley preservation so dark eyes/pupils don't wash out into skin midtones
      const valleyBoost = detail < -0.04 ? detail * 0.22 * edgeGate : 0;

      out[idx] = Math.max(0, Math.min(1, c + detail * gain + valleyBoost));
    }
  }

  return out;
}

/**
 * Sample an analyzed canonical source buffer into any target (cols x rows) ASCII luminance grid.
 */
export function sampleSourceToPortraitGrid(source, cols = ASCII_COLS, rows = ASCII_ROWS) {
  const { width: srcW, height: srcH, linR, linG, linB, alpha, backdropMask, invertDarkIllustration } =
    source;
  const total = cols * rows;
  const cellL = new Float32Array(total);
  const cellAlpha = new Uint8Array(total);
  const cellBackdrop = new Uint8Array(total);
  const validMask = new Uint8Array(total);
  const validValues = [];

  // 1. Exact linear-light area averaging per character cell
  for (let row = 0; row < rows; row += 1) {
    const y0 = Math.floor((row * srcH) / rows);
    const y1 = Math.max(y0 + 1, Math.floor(((row + 1) * srcH) / rows));

    for (let col = 0; col < cols; col += 1) {
      const x0 = Math.floor((col * srcW) / cols);
      const x1 = Math.max(x0 + 1, Math.floor(((col + 1) * srcW) / cols));

      let sumR = 0;
      let sumG = 0;
      let sumB = 0;
      let weightSum = 0;
      let alphaSum = 0;
      let backdropHits = 0;
      let pixCount = 0;

      for (let y = y0; y < y1; y += 1) {
        const rowOff = y * srcW;
        for (let x = x0; x < x1; x += 1) {
          const pIdx = rowOff + x;
          const a = alpha[pIdx];
          alphaSum += a;
          pixCount += 1;

          if (backdropMask[pIdx]) {
            backdropHits += 1;
            continue;
          }

          const aNorm = a / 255;
          if (aNorm > 0) {
            sumR += linR[pIdx] * aNorm;
            sumG += linG[pIdx] * aNorm;
            sumB += linB[pIdx] * aNorm;
            weightSum += aNorm;
          }
        }
      }

      const idx = row * cols + col;
      const avgAlpha = pixCount > 0 ? Math.round(alphaSum / pixCount) : 0;
      cellAlpha[idx] = avgAlpha;

      // Mark cell as flat cutout backdrop if >= 65% of its pixels belong to the outer white backdrop
      if (pixCount > 0 && backdropHits / pixCount >= 0.65) {
        cellBackdrop[idx] = 1;
        cellL[idx] = 1;
        continue;
      }

      if (avgAlpha >= ALPHA_OPAQUE_THRESHOLD && weightSum > 0) {
        const avgY =
          (0.2126 * sumR + 0.7152 * sumG + 0.0722 * sumB) / weightSum;
        const lStar = linearYToCieLStar(avgY);
        cellL[idx] = lStar;
        validMask[idx] = 1;
        validValues.push(lStar);
      } else {
        cellL[idx] = 0;
      }
    }
  }

  // 2. Global percentile normalization (p2..p98) on valid foreground cells
  let pLow = 0;
  let pHigh = 1;
  if (validValues.length > 0) {
    validValues.sort((a, b) => a - b);
    pLow = validValues[Math.floor((validValues.length - 1) * 0.02)];
    pHigh = validValues[Math.ceil((validValues.length - 1) * 0.98)];
  }
  const span = pHigh - pLow;

  const globalNorm = new Float32Array(total);
  for (let i = 0; i < total; i += 1) {
    if (!validMask[i]) continue;
    globalNorm[i] =
      span > 0.07 ? Math.max(0, Math.min(1, (cellL[i] - pLow) / span)) : cellL[i];
  }

  // 3. Adaptive local contrast (CLAHE) blended cleanly with global lightness
  // Photos get stronger local facial recovery; crisp illustrations keep cleaner global tones
  const claheGrid = applyClahe(globalNorm, validMask, cols, rows, 4, 4, 2.2);
  const claheWeight = invertDarkIllustration ? 0.16 : 0.44;
  const globalWeight = 1 - claheWeight;

  const blended = new Float32Array(total);
  for (let i = 0; i < total; i += 1) {
    if (!validMask[i]) continue;
    blended[i] = globalNorm[i] * globalWeight + claheGrid[i] * claheWeight;
  }

  // 4. Sobel edge-aware facial detail preservation
  const enhanced = applyEdgeAwareEnhancement(
    blended,
    validMask,
    cols,
    rows,
    invertDarkIllustration ? 0.35 : 0.56,
  );

  const grid = new Uint8Array(total);
  for (let i = 0; i < total; i += 1) {
    if (cellBackdrop[i]) {
      grid[i] = 255;
    } else if (validMask[i]) {
      grid[i] = Math.max(0, Math.min(255, Math.round(enhanced[i] * 255)));
    } else {
      grid[i] = 0;
    }
  }

  return {
    cols,
    rows,
    grid,
    alpha: cellAlpha,
    backdrop: cellBackdrop,
    invertDarkIllustration,
  };
}

/**
 * Pure image-processing entry point: converts an RGBA pixel buffer directly into a
 * contrast-normalized, CLAHE-balanced, edge-enhanced luminance grid + masks.
 * @param {Uint8ClampedArray | Uint8Array} rgba
 * @param {number} srcWidth
 * @param {number} srcHeight
 * @param {number} [cols]
 * @param {number} [rows]
 */
export function processRgbaToPortraitGrid(
  rgba,
  srcWidth,
  srcHeight,
  cols = ASCII_COLS,
  rows = ASCII_ROWS,
) {
  const source = analyzeSourceBuffer(rgba, srcWidth, srcHeight);
  return sampleSourceToPortraitGrid(source, cols, rows);
}

/**
 * Build a framed ASCII monogram block at any target (cols x rows) when an avatar cannot load.
 * @param {string} name
 * @param {string} login
 * @param {number} [cols]
 * @param {number} [rows]
 * @returns {{ source: 'fallback', cols: number, rows: number, lines: string[], initials: string, name: string, login: string }}
 */
export function buildFallbackPortrait(name, login, cols = ASCII_COLS, rows = ASCII_ROWS) {
  const safeCols = Math.max(28, cols);
  const safeRows = Math.max(14, rows);
  const initials = getInitials(name, login);
  const innerWidth = safeCols - 2;
  const topBottom = `+${'-'.repeat(innerWidth)}+`;
  const emptyRow = `|${' '.repeat(innerWidth)}|`;

  const chars = initials.split('').map((ch) => PIXEL_FONT[ch] || PIXEL_FONT['?']);
  const scaleX = safeCols >= 52 ? 3 : 2;
  const gapStr = safeCols >= 52 ? '     ' : '   ';
  const block = '#'.repeat(scaleX);
  const space = ' '.repeat(scaleX);

  const glyphRows = [];
  for (let row = 0; row < 7; row += 1) {
    const combined = chars
      .map((glyph) => glyph[row].replace(/#/g, block).replace(/ /g, space))
      .join(gapStr);
    const padTotal = Math.max(0, innerWidth - combined.length);
    const padLeft = Math.floor(padTotal / 2);
    const padRight = padTotal - padLeft;
    const lineBody = `${' '.repeat(padLeft)}${combined.slice(0, innerWidth)}${' '.repeat(padRight)}`;
    glyphRows.push(`|${lineBody.slice(0, innerWidth)}|`);
    // Double vertical height slightly on tall 28+ row desktop grids for crisp square proportion
    if (safeRows >= 28 && (row === 0 || row === 3 || row === 6)) {
      glyphRows.push(`|${lineBody.slice(0, innerWidth)}|`);
    }
  }

  const label = truncateText(`@${login || 'github'}`, innerWidth - 4);
  const labelPadTotal = Math.max(0, innerWidth - label.length);
  const labelLeft = Math.floor(labelPadTotal / 2);
  const labelRight = labelPadTotal - labelLeft;
  const labelRow = `|${' '.repeat(labelLeft)}${label}${' '.repeat(labelRight)}|`;

  const spacerRows = safeRows >= 24 ? 2 : 1;
  const contentHeight = glyphRows.length + spacerRows + 1;
  const innerRows = Math.max(contentHeight, safeRows - 2);
  const topPad = Math.floor((innerRows - contentHeight) / 2);
  const bottomPad = Math.max(0, innerRows - contentHeight - topPad);

  const lines = [
    topBottom,
    ...Array(topPad).fill(emptyRow),
    ...glyphRows,
    ...Array(spacerRows).fill(emptyRow),
    labelRow,
    ...Array(bottomPad).fill(emptyRow),
    topBottom,
  ].slice(0, safeRows);

  return {
    source: 'fallback',
    cols: safeCols,
    rows: lines.length,
    lines,
    initials,
    name: name || '',
    login: login || 'github',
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
 * Fetch and sample a GitHub avatar into a reusable canonical 160x160 linear-light source.
 * Subsequent resizes or theme changes re-render dynamically in < 2ms with zero network requests.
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

    const canvas = document.createElement('canvas');
    canvas.width = CANONICAL_SIZE;
    canvas.height = CANONICAL_SIZE;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) {
      return buildFallbackPortrait(name, login);
    }

    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';

    const { sx, sy, side } = computeSquareCrop(natW, natH);
    ctx.drawImage(img, sx, sy, side, side, 0, 0, CANONICAL_SIZE, CANONICAL_SIZE);

    const { data } = ctx.getImageData(0, 0, CANONICAL_SIZE, CANONICAL_SIZE);
    const sourceBuffer = analyzeSourceBuffer(data, CANONICAL_SIZE, CANONICAL_SIZE);
    const defaultSample = sampleSourceToPortraitGrid(sourceBuffer, ASCII_COLS, ASCII_ROWS);

    const renderedCache = new Map();
    renderedCache.set(`${ASCII_COLS}x${ASCII_ROWS}`, defaultSample);

    const portrait = {
      source: 'avatar',
      cols: defaultSample.cols,
      rows: defaultSample.rows,
      grid: defaultSample.grid,
      alpha: defaultSample.alpha,
      backdrop: defaultSample.backdrop,
      invertDarkIllustration: defaultSample.invertDarkIllustration,
      sourceBuffer,
      renderedCache,
      initials: getInitials(name, login),
      name,
      login,
    };

    portraitCache.set(sizedUrl, portrait);
    return portrait;
  } catch {
    return buildFallbackPortrait(name, login);
  }
}

/**
 * Convert a portrait object into crisp ASCII lines at any target (cols x rows),
 * tailored for dark or light terminal themes with transparency & cutout support.
 * @param {object} portrait
 * @param {{ isLightTheme?: boolean, cols?: number, rows?: number }} [options]
 * @returns {string[]}
 */
export function renderAsciiLines(portrait, { isLightTheme = false, cols, rows } = {}) {
  const targetCols = cols || portrait?.cols || ASCII_COLS;
  const targetRows = rows || portrait?.rows || ASCII_ROWS;

  if (!portrait) {
    return buildFallbackPortrait('?', 'github', targetCols, targetRows).lines;
  }

  if (portrait.source === 'fallback') {
    if (
      Array.isArray(portrait.lines) &&
      portrait.cols === targetCols &&
      portrait.rows === targetRows
    ) {
      return portrait.lines;
    }
    return buildFallbackPortrait(portrait.name, portrait.login, targetCols, targetRows).lines;
  }

  // Dynamically resample from canonical 160x160 source if viewport demands a different resolution
  let sample = portrait;
  if (
    portrait.sourceBuffer &&
    (targetCols !== portrait.cols || targetRows !== portrait.rows)
  ) {
    const key = `${targetCols}x${targetRows}`;
    if (portrait.renderedCache && portrait.renderedCache.has(key)) {
      sample = portrait.renderedCache.get(key);
    } else {
      sample = sampleSourceToPortraitGrid(portrait.sourceBuffer, targetCols, targetRows);
      if (portrait.renderedCache) {
        portrait.renderedCache.set(key, sample);
      }
    }
  }

  const ramp = isLightTheme ? LIGHT_RAMP : DARK_RAMP;
  const maxIndex = ramp.length - 1;
  // Balanced gamma preserves dark-mode facial structure without blowing out into solid '@'
  const gamma = isLightTheme ? 0.94 : 1.06;
  const invertSubject = Boolean(!isLightTheme && sample.invertDarkIllustration);

  const hasAlpha = sample.alpha && sample.alpha.length === sample.grid.length;
  const hasBackdrop = sample.backdrop && sample.backdrop.length === sample.grid.length;
  const lines = [];

  for (let row = 0; row < sample.rows; row += 1) {
    let line = '';
    const rowStart = row * sample.cols;
    for (let col = 0; col < sample.cols; col += 1) {
      const idx = rowStart + col;

      // Transparent pixels & detected flat-white cutout outer backdrops stay clean empty space
      if (
        (hasAlpha && sample.alpha[idx] < ALPHA_OPAQUE_THRESHOLD) ||
        (hasBackdrop && sample.backdrop[idx])
      ) {
        line += ' ';
        continue;
      }

      const lumByte = sample.grid[idx];
      let norm = lumByte <= 0 ? 0 : lumByte >= 255 ? 1 : lumByte / 255;

      // For dark-ink illustrations on flat white (e.g., Octocat) rendered on dark themes,
      // invert subject ink so dark lines glow brightly against dark charcoal
      if (invertSubject) {
        norm = 1 - norm;
      }

      let mapped;
      if (norm <= 0) {
        mapped = 0;
      } else if (norm >= 1) {
        mapped = maxIndex;
      } else {
        const gammaAdjusted = Math.pow(norm, gamma);
        // Gentle 2x2 Bayer micro-dither reduces flat cheek contour banding without visual noise
        const dither = BAYER_2X2[row & 1][col & 1] * 0.45;
        mapped = Math.max(0, Math.min(maxIndex, Math.round(gammaAdjusted * maxIndex + dither)));
      }

      line += ramp[mapped];
    }
    lines.push(line);
  }

  return lines;
}

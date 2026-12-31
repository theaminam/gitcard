/**
 * High-resolution 1080x1350 PNG card renderer using the HTML5 Canvas 2D API.
 * Mirrors the locked Terminal Neofetch identity in the active theme (Midnight, Paper, or Aurora)
 * with safe margins, strict text wrapping/truncation, ASCII portrait (with initials fallback),
 * hand-drawn GitCard terminal logo mark, and zero DOM screenshot dependencies.
 */

import {
  ASCII_COLS,
  ASCII_ROWS,
  buildFallbackPortrait,
  generateAsciiPortrait,
  renderAsciiLines,
} from './ascii.js';
import { formatCompactNumber } from './utils.js';

export const EXPORT_WIDTH = 1080;
export const EXPORT_HEIGHT = 1350;

const SANS_FONT = 'system-ui, -apple-system, "Segoe UI", Roboto, Helvetica, Arial, sans-serif';
const MONO_FONT = '"SFMono-Regular", Consolas, "Liberation Mono", Menlo, monospace';

const EXPORT_THEMES = Object.freeze({
  midnight: {
    isLight: false,
    pageBg: '#0F1115',
    surface: '#161920',
    surfaceAlt: '#1C2029',
    barBg: '#12151B',
    border: '#2B313E',
    divider: '#252B36',
    text: '#F2EFE9',
    muted: '#A6AEBC',
    label: '#7AA2F7',
    ascii: '#8CC084',
    accent: '#F05A3E',
    accentSolid: '#E03A1E',
    gold: '#E0AF68',
    matcha: '#8CC084',
    badgeBg: '#202530',
    badgeBorder: '#343C4C',
  },
  paper: {
    isLight: true,
    pageBg: '#F5F2EB',
    surface: '#FFFFFF',
    surfaceAlt: '#F8F6F0',
    barBg: '#EFECE4',
    border: '#D5CFC3',
    divider: '#E4DFD4',
    text: '#17191E',
    muted: '#525866',
    label: '#1F51B5',
    ascii: '#2A6B37',
    accent: '#C22D14',
    accentSolid: '#D13217',
    gold: '#8A5600',
    matcha: '#2A6B37',
    badgeBg: '#F3EFE6',
    badgeBorder: '#CFC8BA',
  },
  aurora: {
    isLight: false,
    pageBg: '#10131C',
    surface: '#161924',
    surfaceAlt: '#1D2231',
    barBg: '#131620',
    border: '#2E364D',
    divider: '#252C40',
    text: '#EDF2FA',
    muted: '#A0ACC6',
    label: '#C4A7FA',
    ascii: '#5ED4C8',
    accent: '#5ED4C8',
    accentSolid: '#6341BD',
    gold: '#E6B86A',
    matcha: '#5ED4C8',
    badgeBg: '#22283B',
    badgeBorder: '#3B4463',
  },
});

const EXPORT_THEME_ALIASES = Object.freeze({
  sumi: 'midnight',
  washi: 'paper',
  tokyo: 'aurora',
});

/* ---------- Canvas Geometry & Text Helpers ---------- */

function roundedRectPath(ctx, x, y, w, h, r) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

function fillRoundedRect(ctx, x, y, w, h, r, fill, stroke = null, lineWidth = 1) {
  roundedRectPath(ctx, x, y, w, h, r);
  if (fill) {
    ctx.fillStyle = fill;
    ctx.fill();
  }
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = lineWidth;
    ctx.stroke();
  }
}

/**
 * Truncate a single line of text to fit strictly within maxWidth pixels.
 */
export function truncateLineToWidth(ctx, text, maxWidth) {
  const clean = String(text || '').replace(/\s+/g, ' ').trim();
  if (!clean) return '';
  if (ctx.measureText(clean).width <= maxWidth) return clean;

  const ellipsis = '…';
  let low = 0;
  let high = clean.length;
  while (low < high) {
    const mid = Math.ceil((low + high) / 2);
    const candidate = clean.slice(0, mid).trimEnd() + ellipsis;
    if (ctx.measureText(candidate).width <= maxWidth) {
      low = mid;
    } else {
      high = mid - 1;
    }
  }
  return low > 0 ? clean.slice(0, low).trimEnd() + ellipsis : ellipsis;
}

function sliceWordPrefixToWidth(ctx, word, maxWidth) {
  let low = 1;
  let high = word.length;
  while (low < high) {
    const mid = Math.ceil((low + high) / 2);
    if (ctx.measureText(word.slice(0, mid)).width <= maxWidth) {
      low = mid;
    } else {
      high = mid - 1;
    }
  }
  return [word.slice(0, low), word.slice(low)];
}

/**
 * Wrap text into at most maxLines lines within maxWidth, truncating the final line with an ellipsis.
 */
export function wrapLinesToWidth(ctx, text, maxWidth, maxLines) {
  const clean = String(text || '').replace(/\s+/g, ' ').trim();
  if (!clean || maxLines <= 0) return [];

  const words = clean.split(' ');
  const lines = [];
  let current = '';

  for (let i = 0; i < words.length; i += 1) {
    const word = words[i];
    const test = current ? `${current} ${word}` : word;

    if (ctx.measureText(test).width <= maxWidth) {
      current = test;
      continue;
    }

    if (lines.length === maxLines - 1) {
      const remaining = [current, ...words.slice(i)].filter(Boolean).join(' ');
      lines.push(truncateLineToWidth(ctx, remaining, maxWidth));
      return lines;
    }

    if (current) {
      lines.push(current);
      current = '';
      // Re-process this word on the next line
      i -= 1;
    } else {
      // Single unbroken word wider than maxWidth: wrap cleanly onto next line without premature ellipsis
      const [head, tail] = sliceWordPrefixToWidth(ctx, word, maxWidth);
      lines.push(head);
      if (tail) {
        words[i] = tail;
        i -= 1;
      }
    }
  }

  if (current) {
    lines.push(truncateLineToWidth(ctx, current, maxWidth));
  }

  return lines.slice(0, maxLines);
}

/**
 * Draw the meaningful GitCard Terminal + Developer ID Card logo mark using Canvas 2D primitives.
 * Matches assets/favicon.svg identically without external image tainting.
 */
export function drawGitCardMark(ctx, x, y, size) {
  const s = size / 64;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(s, s);

  // Terminal rounded square
  fillRoundedRect(ctx, 2, 2, 60, 60, 12, '#0F1115', '#2D333F', 2.5);

  // Three terminal dots
  const dots = [
    [13, '#E03A1E'],
    [22.5, '#E0AF68'],
    [32, '#8CC084'],
  ];
  for (const [cx, color] of dots) {
    ctx.beginPath();
    ctx.arc(cx, 11.5, 3, 0, Math.PI * 2);
    ctx.fillStyle = color;
    ctx.fill();
  }

  // Washi-white horizontal ID card
  fillRoundedRect(ctx, 8, 20, 46, 34, 5, '#F2EFE9', '#161920', 2);

  // Vermillion avatar circle + white silhouette
  ctx.beginPath();
  ctx.arc(20.5, 37, 9.5, 0, Math.PI * 2);
  ctx.fillStyle = '#E03A1E';
  ctx.fill();

  ctx.beginPath();
  ctx.arc(20.5, 33.8, 3.4, 0, Math.PI * 2);
  ctx.fillStyle = '#FFFFFF';
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(14.4, 43.2);
  ctx.bezierCurveTo(15.1, 39.2, 17.5, 37.9, 20.5, 37.9);
  ctx.bezierCurveTo(23.5, 37.9, 25.9, 39.2, 26.6, 43.2);
  ctx.bezierCurveTo(24.9, 44.8, 22.8, 45.6, 20.5, 45.6);
  ctx.bezierCurveTo(18.2, 45.6, 16.1, 44.8, 14.4, 43.2);
  ctx.closePath();
  ctx.fill();

  // Matcha prompt chevron
  ctx.beginPath();
  ctx.moveTo(33.2, 28.4);
  ctx.lineTo(36.6, 31);
  ctx.lineTo(33.2, 33.6);
  ctx.strokeStyle = '#3F883B';
  ctx.lineWidth = 2.6;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.stroke();

  // Three ink stat lines
  fillRoundedRect(ctx, 39.5, 29.4, 10.5, 3.2, 1.5, '#161920');
  fillRoundedRect(ctx, 33.2, 36.1, 16.8, 3.2, 1.5, '#161920');
  fillRoundedRect(ctx, 33.2, 42.8, 11.2, 3.2, 1.5, '#161920');

  // Gold 5-point star overlapping bottom-right
  const pts = [
    [51, 39.5],
    [53.7, 46.1],
    [60.8, 46.7],
    [55.4, 51.3],
    [57.1, 58.2],
    [51, 54.5],
    [44.9, 58.2],
    [46.6, 51.3],
    [41.2, 46.7],
    [48.3, 46.1],
  ];
  ctx.beginPath();
  ctx.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i += 1) {
    ctx.lineTo(pts[i][0], pts[i][1]);
  }
  ctx.closePath();
  ctx.fillStyle = '#E0AF68';
  ctx.fill();
  ctx.strokeStyle = '#0F1115';
  ctx.lineWidth = 2.2;
  ctx.lineJoin = 'round';
  ctx.stroke();

  ctx.restore();
}

function drawGoldStar(ctx, cx, cy, outerR, color) {
  const innerR = outerR * 0.45;
  ctx.beginPath();
  for (let i = 0; i < 10; i += 1) {
    const r = i % 2 === 0 ? outerR : innerR;
    const angle = (Math.PI / 5) * i - Math.PI / 2;
    const px = cx + Math.cos(angle) * r;
    const py = cy + Math.sin(angle) * r;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fillStyle = color;
  ctx.fill();
}

/**
 * Draw the complete 1080x1350 Terminal Neofetch card onto a canvas element.
 */
export function drawProfileCardToCanvas(canvas, profile, portrait, themeName = 'midnight') {
  const resolvedThemeKey = EXPORT_THEME_ALIASES[themeName] || themeName;
  const theme = EXPORT_THEMES[resolvedThemeKey] || EXPORT_THEMES.midnight;
  canvas.width = EXPORT_WIDTH;
  canvas.height = EXPORT_HEIGHT;

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Canvas 2D context is unavailable in this browser.');
  }

  ctx.textBaseline = 'alphabetic';

  // 1. Page background
  ctx.fillStyle = theme.pageBg;
  ctx.fillRect(0, 0, EXPORT_WIDTH, EXPORT_HEIGHT);

  // 2. Outer terminal window container (safe 48px outer margins)
  const winX = 48;
  const winY = 48;
  const winW = EXPORT_WIDTH - 96; // 984
  const winH = EXPORT_HEIGHT - 96; // 1254
  const innerX = winX + 40; // 88
  const innerW = winW - 80; // 904

  fillRoundedRect(ctx, winX, winY, winW, winH, 16, theme.surface, theme.border, 2);

  // 3. Terminal title bar
  ctx.save();
  roundedRectPath(ctx, winX + 1, winY + 1, winW - 2, winH - 2, 15);
  ctx.clip();
  ctx.fillStyle = theme.barBg;
  ctx.fillRect(winX, winY, winW, 64);
  ctx.restore();

  // Hairline under title bar
  ctx.fillStyle = theme.divider;
  ctx.fillRect(winX, winY + 64, winW, 1.5);

  // Three terminal control dots
  const dotY = winY + 32;
  const dotColors = ['#E03A1E', '#E0AF68', '#8CC084'];
  for (let i = 0; i < 3; i += 1) {
    ctx.beginPath();
    ctx.arc(winX + 32 + i * 24, dotY, 7, 0, Math.PI * 2);
    ctx.fillStyle = dotColors[i];
    ctx.fill();
  }

  // Centered window title
  ctx.font = `600 20px ${MONO_FONT}`;
  ctx.fillStyle = theme.muted;
  ctx.textAlign = 'center';
  const winTitle = truncateLineToWidth(ctx, `${profile.login}@github`, 620);
  ctx.fillText(winTitle, EXPORT_WIDTH / 2, winY + 39);
  ctx.textAlign = 'left';

  // Brand mark top-right
  drawGitCardMark(ctx, winX + winW - 56, winY + 16, 32);

  // 4. Identity + ASCII portrait section (y = 144..486)
  const asciiBoxX = innerX;
  const asciiBoxY = 144;
  const asciiBoxW = 336;
  const asciiBoxH = 336;

  fillRoundedRect(ctx, asciiBoxX, asciiBoxY, asciiBoxW, asciiBoxH, 10, theme.surfaceAlt, theme.divider, 1.5);

  const resolvedPortrait =
    portrait || buildFallbackPortrait(profile.name, profile.login, ASCII_COLS, ASCII_ROWS);
  const asciiLines = renderAsciiLines(resolvedPortrait, {
    isLightTheme: theme.isLight,
    cols: ASCII_COLS,
    rows: ASCII_ROWS,
  });
  const cols = asciiLines[0]?.length || ASCII_COLS;

  // Dynamically calibrate monospace font size so the 2:1 ASCII grid fills the 336x336 frame cleanly with zero line overlap
  const maxInner = asciiBoxW - 24; // 312px usable square
  const baseFontPx = 10;
  ctx.font = `500 ${baseFontPx}px ${MONO_FONT}`;
  const measuredRowW = ctx.measureText('M'.repeat(cols)).width || 1;
  const fittedFontPx = Math.min(12.5, Math.max(7.8, baseFontPx * (maxInner / measuredRowW)));
  ctx.font = `500 ${fittedFontPx.toFixed(2)}px ${MONO_FONT}`;
  ctx.fillStyle = theme.ascii;

  const actualRowW = ctx.measureText('M'.repeat(cols)).width;
  const asciiStartX = asciiBoxX + Math.floor((asciiBoxW - actualRowW) / 2);
  // Keep vertical rhythm >= 1.15x font size for crisp line separation while maintaining true square proportions
  const idealSquareLineH = asciiLines.length > 0 ? actualRowW / asciiLines.length : fittedFontPx * 1.16;
  const asciiLineH = Math.min(
    maxInner / Math.max(1, asciiLines.length),
    Math.max(fittedFontPx * 1.15, idealSquareLineH),
  );
  const totalAsciiH = asciiLines.length * asciiLineH;
  const asciiStartY = asciiBoxY + Math.floor((asciiBoxH - totalAsciiH) / 2) + fittedFontPx * 0.85;

  for (let i = 0; i < asciiLines.length; i += 1) {
    ctx.fillText(asciiLines[i], asciiStartX, asciiStartY + i * asciiLineH);
  }

  // Right identity column
  const idX = asciiBoxX + asciiBoxW + 32; // 456
  const idW = innerX + innerW - idX; // 536
  let cursorY = 180;

  // Name (max 2 lines)
  ctx.font = `700 36px ${SANS_FONT}`;
  ctx.fillStyle = theme.text;
  const nameLines = wrapLinesToWidth(ctx, profile.name, idW, 2);
  for (const line of nameLines) {
    ctx.fillText(line, idX, cursorY);
    cursorY += 42;
  }

  // @username
  ctx.font = `500 20px ${MONO_FONT}`;
  ctx.fillStyle = theme.muted;
  ctx.fillText(truncateLineToWidth(ctx, `@${profile.login}`, idW), idX, cursorY);
  cursorY += 36;

  // Developer title (accented monospace, max 2 lines)
  ctx.font = `700 22px ${MONO_FONT}`;
  ctx.fillStyle = theme.label;
  const titleLines = wrapLinesToWidth(ctx, profile.title, idW, 2);
  for (const line of titleLines) {
    ctx.fillText(line, idX, cursorY);
    cursorY += 30;
  }
  cursorY += 6;

  // Bio (optional, max 3 lines)
  if (profile.bio) {
    ctx.font = `400 19px ${SANS_FONT}`;
    ctx.fillStyle = theme.text;
    const bioLines = wrapLinesToWidth(ctx, profile.bio, idW, 3);
    for (const line of bioLines) {
      ctx.fillText(line, idX, cursorY);
      cursorY += 27;
    }
    cursorY += 8;
  }

  // Meta line: Joined YYYY · Location · Company (truncated cleanly)
  const metaParts = [];
  if (profile.joinedYear) metaParts.push(`Joined ${profile.joinedYear}`);
  if (profile.location) metaParts.push(profile.location);
  if (profile.company) metaParts.push(profile.company);
  if (metaParts.length > 0) {
    ctx.font = `500 17px ${MONO_FONT}`;
    ctx.fillStyle = theme.muted;
    const metaY = Math.min(cursorY + 6, asciiBoxY + asciiBoxH - 12);
    ctx.fillText(truncateLineToWidth(ctx, metaParts.join(' · '), idW), idX, metaY);
  }

  // 5. Score & Featured Badges strip (y = 510..606)
  const stripY = 510;
  const stripH = 96;
  fillRoundedRect(ctx, innerX, stripY, innerW, stripH, 10, theme.surfaceAlt, theme.divider, 1.5);

  ctx.font = `600 16px ${MONO_FONT}`;
  ctx.fillStyle = theme.label;
  ctx.fillText('SCORE', innerX + 26, stripY + 34);

  ctx.font = `700 42px ${MONO_FONT}`;
  ctx.fillStyle = theme.accent;
  const scoreStr = String(profile.score.total);
  ctx.fillText(scoreStr, innerX + 26, stripY + 78);
  const scoreW = ctx.measureText(scoreStr).width;

  ctx.font = `500 19px ${MONO_FONT}`;
  ctx.fillStyle = theme.muted;
  ctx.fillText('/ 1,000', innerX + 34 + scoreW, stripY + 76);

  // Featured badges on the right side of the score strip (up to 3, crisp rectangular labels)
  const badges = profile.badges?.featured || [];
  if (badges.length > 0) {
    ctx.font = `600 15px ${MONO_FONT}`;
    const maxBadgeAreaW = innerW - (scoreW + 170);
    let rightEdge = innerX + innerW - 22;
    const badgeH = 34;
    const badgeY = stripY + Math.floor((stripH - badgeH) / 2);

    // Draw right-to-left so badges align cleanly and never collide with score
    const badgeItems = badges.slice(0, 3).map((b) => {
      const label = truncateLineToWidth(ctx, b.name, 190);
      const w = Math.ceil(ctx.measureText(label).width) + 24;
      return { label, w };
    });

    let totalBadgesW = badgeItems.reduce((sum, b) => sum + b.w, 0) + (badgeItems.length - 1) * 10;
    while (badgeItems.length > 0 && totalBadgesW > maxBadgeAreaW) {
      badgeItems.pop();
      totalBadgesW = badgeItems.reduce((sum, b) => sum + b.w, 0) + Math.max(0, badgeItems.length - 1) * 10;
    }

    for (let i = badgeItems.length - 1; i >= 0; i -= 1) {
      const item = badgeItems[i];
      const bx = rightEdge - item.w;
      fillRoundedRect(ctx, bx, badgeY, item.w, badgeH, 4, theme.badgeBg, theme.badgeBorder, 1.5);
      ctx.fillStyle = theme.text;
      ctx.fillText(item.label, bx + 12, badgeY + 22);
      rightEdge = bx - 10;
    }
  }

  // 6. Exact Six Statistics Grid (3x2, y = 630..830)
  const statsY = 630;
  const colGap = 18;
  const rowGap = 18;
  const cellW = Math.floor((innerW - colGap * 2) / 3); // 289
  const cellH = 92;

  const statEntries = [
    ['FOLLOWERS', formatCompactNumber(profile.stats.followers)],
    ['FOLLOWING', formatCompactNumber(profile.stats.following)],
    ['PUBLIC REPOS', formatCompactNumber(profile.stats.publicRepos)],
    ['TOTAL STARS', formatCompactNumber(profile.stats.totalStars)],
    ['FORKS RECEIVED', formatCompactNumber(profile.stats.totalForks)],
    ['PUBLIC GISTS', formatCompactNumber(profile.stats.publicGists)],
  ];

  for (let i = 0; i < statEntries.length; i += 1) {
    const col = i % 3;
    const row = Math.floor(i / 3);
    const cx = innerX + col * (cellW + colGap);
    const cy = statsY + row * (cellH + rowGap);

    fillRoundedRect(ctx, cx, cy, cellW, cellH, 8, theme.surfaceAlt, theme.divider, 1.5);

    ctx.font = `600 14px ${MONO_FONT}`;
    ctx.fillStyle = theme.label;
    ctx.fillText(statEntries[i][0], cx + 20, cy + 32);

    ctx.font = `700 32px ${MONO_FONT}`;
    ctx.fillStyle = theme.text;
    ctx.fillText(statEntries[i][1], cx + 20, cy + 72);
  }

  // 7. Top Repository panel (y = 856..988)
  const repoY = 856;
  const repoH = 132;
  fillRoundedRect(ctx, innerX, repoY, innerW, repoH, 10, theme.surfaceAlt, theme.divider, 1.5);

  ctx.font = `600 15px ${MONO_FONT}`;
  ctx.fillStyle = theme.label;
  ctx.fillText('MOST POPULAR REPOSITORY', innerX + 24, repoY + 32);

  if (profile.topRepo) {
    // Star + fork metrics on top-right
    const starText = `${formatCompactNumber(profile.topRepo.stars)} stars`;
    const forkText = `${formatCompactNumber(profile.topRepo.forks)} forks`;
    const rightMeta = `${starText}  ·  ${forkText}`;
    ctx.font = `600 16px ${MONO_FONT}`;
    ctx.fillStyle = theme.muted;
    ctx.textAlign = 'right';
    ctx.fillText(rightMeta, innerX + innerW - 24, repoY + 32);
    const rightMetaW = ctx.measureText(rightMeta).width;
    ctx.textAlign = 'left';
    drawGoldStar(ctx, innerX + innerW - 24 - rightMetaW - 14, repoY + 26, 8, theme.gold);

    // Repo name + optional language tag
    ctx.font = `700 24px ${MONO_FONT}`;
    ctx.fillStyle = theme.text;
    const langTag = profile.topRepo.language ? `  [${profile.topRepo.language}]` : '';
    const repoTitleLine = truncateLineToWidth(
      ctx,
      `${profile.topRepo.name}${langTag}`,
      innerW - 48,
    );
    ctx.fillText(repoTitleLine, innerX + 24, repoY + 72);

    // Repo description (single clean truncated line)
    ctx.font = `400 18px ${SANS_FONT}`;
    ctx.fillStyle = theme.muted;
    const descText = profile.topRepo.description
      ? truncateLineToWidth(ctx, profile.topRepo.description, innerW - 48)
      : 'No repository description provided.';
    ctx.fillText(descText, innerX + 24, repoY + 106);
  } else {
    ctx.font = `500 19px ${MONO_FONT}`;
    ctx.fillStyle = theme.muted;
    ctx.fillText('No owned non-fork public repositories yet.', innerX + 24, repoY + 80);
  }

  // 8. Repositories by Primary Language (y = 1016..1194)
  const langY = 1016;
  ctx.font = `600 16px ${MONO_FONT}`;
  ctx.fillStyle = theme.label;
  ctx.fillText('REPOSITORIES BY PRIMARY LANGUAGE', innerX, langY + 18);

  if (profile.meta?.reposCapped) {
    ctx.font = `500 13.5px ${MONO_FONT}`;
    ctx.fillStyle = theme.muted;
    ctx.textAlign = 'right';
    ctx.fillText('*Stars, forks, top repo & langs from first 1,000 repos', innerX + innerW, langY + 18);
    ctx.textAlign = 'left';
  }

  const breakdown = profile.languages?.breakdown || [];
  if (breakdown.length > 0) {
    const barY = langY + 34;
    const barH = 18;

    // Clipped flat segmented bar
    ctx.save();
    roundedRectPath(ctx, innerX, barY, innerW, barH, 4);
    ctx.clip();
    let segX = innerX;
    for (let i = 0; i < breakdown.length; i += 1) {
      const item = breakdown[i];
      const remaining = Math.max(0, innerX + innerW - segX);
      const segW =
        i === breakdown.length - 1
          ? remaining
          : Math.min(remaining, Math.max(8, Math.round((item.percentage / 100) * innerW)));
      if (segW > 0) {
        ctx.fillStyle = item.color;
        ctx.fillRect(segX, barY, segW, barH);
        segX += segW;
      }
    }
    ctx.restore();

    // Clean 3-column x 2-row monospace legend
    const legendStartY = barY + 50;
    const legendColW = Math.floor(innerW / 3);
    for (let i = 0; i < breakdown.length; i += 1) {
      const item = breakdown[i];
      const col = i % 3;
      const row = Math.floor(i / 3);
      const lx = innerX + col * legendColW;
      const ly = legendStartY + row * 38;

      fillRoundedRect(ctx, lx, ly - 13, 14, 14, 3, item.color);

      ctx.font = `600 17px ${MONO_FONT}`;
      ctx.fillStyle = theme.text;
      const labelText = truncateLineToWidth(ctx, `${item.name}`, legendColW - 102);
      ctx.fillText(labelText, lx + 22, ly);

      ctx.font = `500 17px ${MONO_FONT}`;
      ctx.fillStyle = theme.muted;
      const nameW = ctx.measureText(labelText).width;
      ctx.fillText(`${item.percentage}%`, lx + 30 + nameW, ly);
    }
  } else {
    ctx.font = `500 18px ${MONO_FONT}`;
    ctx.fillStyle = theme.muted;
    ctx.fillText('No primary language data in owned non-fork repositories.', innerX, langY + 64);
  }

  // 9. Static terminal report sign-off: real profile digest + GitCard credit (y = 1216..1302)
  const ruleY = 1222;
  ctx.font = `700 13px ${MONO_FONT}`;
  ctx.fillStyle = theme.muted;
  const ruleTitle = '── REPORT SUMMARY';
  ctx.fillText(ruleTitle, innerX, ruleY + 4);
  const ruleTitleW = ctx.measureText(ruleTitle).width;

  ctx.strokeStyle = theme.divider;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(innerX + ruleTitleW + 12, ruleY);
  ctx.lineTo(innerX + innerW, ruleY);
  ctx.stroke();

  const footY = 1272;
  // Meaningful real developer digest (tenure + original non-fork count + languages)
  const nonFork = profile.stats?.nonForkRepoCount || 0;
  const langCount = profile.languages?.totalLanguages || 0;
  const digestParts = [];
  if (profile.joinedYear) {
    const yrs = profile.accountAgeYears || 0;
    digestParts.push(yrs === 0 ? '<1 yr on GitHub' : `${yrs} ${yrs === 1 ? 'yr' : 'yrs'} on GitHub`);
  }
  if (profile.meta?.reposCapped) {
    digestParts.push('1,000+ sampled repos');
  } else {
    digestParts.push(`${formatCompactNumber(nonFork)} original ${nonFork === 1 ? 'repo' : 'repos'}`);
  }
  if (langCount > 0) {
    digestParts.push(`${langCount} ${langCount === 1 ? 'language' : 'languages'}`);
  }

  ctx.font = `500 16.5px ${MONO_FONT}`;
  ctx.fillStyle = theme.muted;
  const digestStr = truncateLineToWidth(ctx, digestParts.join('  ·  '), 560);
  ctx.fillText(digestStr, innerX, footY);

  // Right credit with mini brand mark
  ctx.font = `500 17px ${MONO_FONT}`;
  ctx.fillStyle = theme.muted;
  ctx.textAlign = 'right';
  const creditText = 'GitCard · Public GitHub Data';
  ctx.fillText(creditText, innerX + innerW, footY);
  const creditW = ctx.measureText(creditText).width;
  ctx.textAlign = 'left';

  drawGitCardMark(ctx, innerX + innerW - creditW - 34, footY - 19, 24);
}

/**
 * Render the active profile card to a crisp 1080x1350 PNG Blob.
 * Ensures the avatar portrait is sampled (or falls back cleanly to ASCII initials).
 */
export async function exportProfileCardBlob(profile, portrait, themeName = 'midnight') {
  const resolvedPortrait = portrait || (await generateAsciiPortrait(profile));
  const canvas = document.createElement('canvas');
  drawProfileCardToCanvas(canvas, profile, resolvedPortrait, themeName);

  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (!blob) {
        reject(new Error('Could not encode PNG image.'));
        return;
      }
      resolve(blob);
    }, 'image/png');
  });
}

/**
 * Trigger a browser PNG download for the exported GitCard.
 */
export function triggerBlobDownload(blob, filename) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  anchor.style.display = 'none';
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

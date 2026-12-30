/**
 * Pure helper utilities for username parsing, formatting, sanitization,
 * language colors, and shareable URL state. Zero DOM dependency.
 */

export const GITHUB_USERNAME_REGEX = /^[A-Za-z0-9](?:[A-Za-z0-9]|-(?=[A-Za-z0-9])){0,38}$/;

export const GITHUB_LANGUAGE_COLORS = Object.freeze({
  JavaScript: '#F1E05A',
  TypeScript: '#3178C6',
  Python: '#3572A5',
  HTML: '#E34C26',
  CSS: '#563D7C',
  Java: '#B07219',
  C: '#555555',
  'C++': '#F34B7D',
  Go: '#00ADD8',
  Rust: '#DEA584',
  PHP: '#4F5D95',
  Ruby: '#701516',
  Swift: '#F05138',
  Kotlin: '#A97BFF',
  'C#': '#178600',
  Shell: '#89E051',
  Dart: '#00B4AB',
  Vue: '#41B883',
  Svelte: '#FF3E00',
  Scala: '#C22D40',
  Elixir: '#6E4A7E',
  Lua: '#000080',
  Haskell: '#5E5086',
  Zig: '#EC915C',
  R: '#198CE7',
  'Objective-C': '#438EFF',
  SCSS: '#C6538C',
  Makefile: '#427819',
  Dockerfile: '#384D54',
  'Jupyter Notebook': '#DA5B0B',
  PowerShell: '#012456',
  Perl: '#0298C3',
  Clojure: '#DB5855',
  OCaml: '#EF7A08',
  Nix: '#7E7EFF',
  Astro: '#FF5A03',
  Other: '#6E7781',
});

// Deterministic flat terminal-friendly fallback palette for uncommon languages
const FALLBACK_LANGUAGE_PALETTE = [
  '#8CC084',
  '#7AA2F7',
  '#E0AF68',
  '#E03A1E',
  '#56B6C2',
  '#D19A66',
  '#B48EAD',
  '#73DACA',
];

/**
 * Validate a plain GitHub username against GitHub's exact rules.
 * @param {string} username
 * @returns {boolean}
 */
export function isValidUsername(username) {
  return typeof username === 'string' && GITHUB_USERNAME_REGEX.test(username);
}

/**
 * Parse and validate a user-entered GitHub username, @handle, or github.com URL.
 * @param {string} rawInput
 * @returns {{ ok: true, username: string } | { ok: false, error: string }}
 */
export function parseUsernameInput(rawInput) {
  if (typeof rawInput !== 'string') {
    return { ok: false, error: 'Enter a GitHub username or profile URL.' };
  }

  const trimmed = rawInput.trim();
  if (!trimmed) {
    return { ok: false, error: 'Enter a GitHub username or profile URL.' };
  }

  // Detect URL-like inputs (protocol, github.com host, or slash path)
  const looksLikeUrl =
    /^https?:\/\//i.test(trimmed) ||
    /^(?:www\.)?github\.com(?:\/|$|\?|#)/i.test(trimmed) ||
    trimmed.includes('/');

  let candidate = trimmed;

  if (looksLikeUrl) {
    const normalized = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
    let parsedUrl;
    try {
      parsedUrl = new URL(normalized);
    } catch {
      return {
        ok: false,
        error: 'That does not look like a valid GitHub profile URL.',
      };
    }

    const host = parsedUrl.hostname.toLowerCase();
    if (host !== 'github.com' && host !== 'www.github.com') {
      return {
        ok: false,
        error: 'Only github.com profile URLs are supported.',
      };
    }

    const segments = parsedUrl.pathname
      .split('/')
      .map((part) => part.trim())
      .filter(Boolean);

    if (segments.length === 0) {
      return {
        ok: false,
        error: 'Include a username in the GitHub URL (for example, github.com/octocat).',
      };
    }

    if (segments.length > 1) {
      return {
        ok: false,
        error: 'Enter a GitHub profile URL (for example, github.com/octocat), not a repository path.',
      };
    }

    try {
      candidate = decodeURIComponent(segments[0]);
    } catch {
      candidate = segments[0];
    }
  } else if (candidate.startsWith('@')) {
    candidate = candidate.slice(1);
  }

  if (!candidate) {
    return { ok: false, error: 'Enter a GitHub username or profile URL.' };
  }

  if (!isValidUsername(candidate)) {
    return {
      ok: false,
      error:
        'GitHub usernames must be 1–39 characters using letters, numbers, or single hyphens (no leading or trailing hyphens).',
    };
  }

  return { ok: true, username: candidate };
}

/**
 * Format large numbers compactly (e.g. 12400 -> "12.4k", 1500000 -> "1.5M").
 * @param {number} value
 * @returns {string}
 */
export function formatCompactNumber(value) {
  const num = Number(value);
  if (!Number.isFinite(num)) return '0';

  const abs = Math.abs(num);
  const sign = num < 0 ? '-' : '';

  if (abs < 1000) {
    return `${sign}${Math.round(abs)}`;
  }

  if (abs < 999_950) {
    const k = abs / 1000;
    const rounded = k >= 100 ? Math.round(k).toString() : (Math.round(k * 10) / 10).toString();
    return `${sign}${rounded.replace(/\.0$/, '')}k`;
  }

  if (abs < 999_950_000) {
    const m = abs / 1_000_000;
    const rounded = m >= 100 ? Math.round(m).toString() : (Math.round(m * 10) / 10).toString();
    return `${sign}${rounded.replace(/\.0$/, '')}M`;
  }

  const b = abs / 1_000_000_000;
  const rounded = (Math.round(b * 10) / 10).toString();
  return `${sign}${rounded.replace(/\.0$/, '')}B`;
}

/**
 * Format exact whole numbers with thousands separators for accessible titles.
 * @param {number} value
 * @returns {string}
 */
export function formatExactNumber(value) {
  const num = Number(value);
  if (!Number.isFinite(num)) return '0';
  return new Intl.NumberFormat('en-US').format(Math.round(num));
}

/**
 * Normalize whitespace and truncate long text with an ellipsis.
 * @param {string | null | undefined} text
 * @param {number} maxLength
 * @returns {string}
 */
export function truncateText(text, maxLength) {
  if (typeof text !== 'string') return '';
  const cleaned = text.replace(/\s+/g, ' ').trim();
  if (!cleaned) return '';
  if (!Number.isFinite(maxLength) || maxLength <= 0 || cleaned.length <= maxLength) {
    return cleaned;
  }
  if (maxLength === 1) return '…';
  return `${cleaned.slice(0, maxLength - 1).trimEnd()}…`;
}

/**
 * Permit only safe https:// URLs. Rejects http:, javascript:, data:, etc.
 * @param {string | null | undefined} rawUrl
 * @returns {string | null}
 */
export function sanitizeHttpsUrl(rawUrl) {
  if (typeof rawUrl !== 'string' || !rawUrl.trim()) return null;
  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.protocol !== 'https:') return null;
    return parsed.href;
  } catch {
    return null;
  }
}

/**
 * Escape HTML special characters (defense-in-depth helper; DOM rendering prefers textContent).
 * @param {string} value
 * @returns {string}
 */
export function escapeHtml(value) {
  if (typeof value !== 'string') return '';
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Return a recognizable GitHub color for known languages, or a deterministic
 * fallback color from the terminal palette for any other language.
 * @param {string} language
 * @returns {string}
 */
export function getLanguageColor(language) {
  if (typeof language !== 'string' || !language.trim()) {
    return GITHUB_LANGUAGE_COLORS.Other;
  }

  const trimmed = language.trim();
  if (Object.prototype.hasOwnProperty.call(GITHUB_LANGUAGE_COLORS, trimmed)) {
    return GITHUB_LANGUAGE_COLORS[trimmed];
  }

  // Case-insensitive lookup for known languages
  const lower = trimmed.toLowerCase();
  for (const [key, color] of Object.entries(GITHUB_LANGUAGE_COLORS)) {
    if (key.toLowerCase() === lower) {
      return color;
    }
  }

  // Deterministic FNV-1a style hash for consistent fallback color
  let hash = 2166136261;
  for (let i = 0; i < lower.length; i += 1) {
    hash ^= lower.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const index = Math.abs(hash) % FALLBACK_LANGUAGE_PALETTE.length;
  return FALLBACK_LANGUAGE_PALETTE[index];
}

/**
 * Extract 1–2 uppercase initials from display name or login for ASCII fallback.
 * @param {string | null | undefined} name
 * @param {string | null | undefined} login
 * @returns {string}
 */
export function getInitials(name, login) {
  const source = (typeof name === 'string' && name.trim()) || (typeof login === 'string' && login.trim()) || '?';
  const words = source
    .replace(/[^A-Za-z0-9\s_-]/g, ' ')
    .split(/[\s_-]+/)
    .filter(Boolean);

  if (words.length >= 2) {
    return `${words[0][0]}${words[1][0]}`.toUpperCase();
  }
  if (words.length === 1) {
    return words[0].slice(0, 2).toUpperCase();
  }
  return source.slice(0, 2).toUpperCase();
}

/**
 * Parse URL query string into initial app navigation state.
 * Supports ?user=username and ?battle=user1,user2.
 * @param {string} search
 * @returns {{ mode: 'profile', user: string | null } | { mode: 'battle', battleUsers: [string, string] }}
 */
export function parseQueryState(search) {
  const params = new URLSearchParams(typeof search === 'string' ? search : '');

  const battleRaw = params.get('battle');
  if (battleRaw !== null && battleRaw.trim() !== '') {
    const parts = battleRaw.split(',').map((part) => part.trim());
    return {
      mode: 'battle',
      battleUsers: [parts[0] || '', parts[1] || ''],
    };
  }

  const userRaw = params.get('user');
  if (userRaw !== null && userRaw.trim() !== '') {
    return {
      mode: 'profile',
      user: userRaw.trim(),
    };
  }

  return {
    mode: 'profile',
    user: null,
  };
}

/**
 * Build a shareable URL that preserves the current subpath (GitHub Pages safe).
 * @param {string} currentHref
 * @param {{ mode: 'profile', user?: string | null } | { mode: 'battle', users?: [string, string] | null }} state
 * @returns {string}
 */
export function buildShareUrl(currentHref, state) {
  const url = new URL(currentHref);
  url.search = '';
  url.hash = '';

  if (state?.mode === 'battle' && Array.isArray(state.users) && state.users[0] && state.users[1]) {
    url.searchParams.set('battle', `${state.users[0]},${state.users[1]}`);
  } else if (state?.mode === 'profile' && state.user) {
    url.searchParams.set('user', state.user);
  }

  return url.href;
}

/**
 * Format a relative elapsed timestamp for cache freshness labels.
 * @param {number} timestampMs
 * @param {number} [nowMs]
 * @returns {string}
 */
export function formatRelativeTime(timestampMs, nowMs = Date.now()) {
  const diffSec = Math.max(0, Math.floor((nowMs - timestampMs) / 1000));
  if (diffSec < 45) return 'just now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDays = Math.floor(diffHr / 24);
  return `${diffDays}d ago`;
}

/**
 * Format a Unix timestamp (ms) in the viewer's local timezone.
 * @param {number} timestampMs
 * @returns {string}
 */
export function formatLocalTime(timestampMs) {
  try {
    return new Intl.DateTimeFormat(undefined, {
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(timestampMs));
  } catch {
    return new Date(timestampMs).toISOString();
  }
}

/**
 * Format a full local date+time string for tooltips and stale-cache notices.
 * @param {number} timestampMs
 * @returns {string}
 */
export function formatLocalDateTime(timestampMs) {
  try {
    return new Intl.DateTimeFormat(undefined, {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(timestampMs));
  } catch {
    return new Date(timestampMs).toISOString();
  }
}

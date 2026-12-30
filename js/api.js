/**
 * GitHub REST API client, Link-header pagination (capped at 10 pages / 1,000 repos),
 * 10-second per-request timeout, single transient retry, versioned localStorage cache,
 * stale-cache fallback on rate-limit refresh failure, and safe storage helpers.
 */

import { MAX_REPO_PAGES, REPOS_PER_PAGE, buildProfileMetrics } from './stats.js';
import { formatLocalDateTime, formatLocalTime } from './utils.js';

const API_BASE = 'https://api.github.com';
const API_HEADERS = Object.freeze({
  Accept: 'application/vnd.github+json',
  'X-GitHub-Api-Version': '2022-11-28',
});

const REQUEST_TIMEOUT_MS = 10_000;
const RETRY_BACKOFF_MS = 500;
const CACHE_TTL_MS = 30 * 60 * 1000; // 30 minutes
const CACHE_PREFIX = 'gitcard:v1:profile:';
const RECENT_KEY = 'gitcard:v1:recent';
const THEME_KEY = 'gitcard:v1:theme';
const MAX_RECENT_SEARCHES = 6;
const VALID_THEMES = new Set(['midnight', 'paper', 'aurora']);
const LEGACY_THEME_MAP = Object.freeze({
  sumi: 'midnight',
  washi: 'paper',
  tokyo: 'aurora',
});

export class GitHubApiError extends Error {
  /**
   * @param {string} message
   * @param {{ code: string, status?: number, resetAt?: number | null }} details
   */
  constructor(message, { code, status = 0, resetAt = null }) {
    super(message);
    this.name = 'GitHubApiError';
    this.code = code;
    this.status = status;
    this.resetAt = resetAt;
  }
}

/* ---------- Safe localStorage helpers ---------- */

function getStorage() {
  try {
    return typeof window !== 'undefined' ? window.localStorage : null;
  } catch {
    return null;
  }
}

function safeReadJson(key) {
  const storage = getStorage();
  if (!storage) return null;
  try {
    const raw = storage.getItem(key);
    if (!raw) return null;
    return JSON.parse(raw);
  } catch {
    // Corrupted JSON entry — purge it cleanly so it never breaks future loads
    try {
      storage.removeItem(key);
    } catch {
      // Ignore storage access errors
    }
    return null;
  }
}

function evictOldestProfileCache(storage) {
  try {
    const entries = [];
    for (let i = 0; i < storage.length; i += 1) {
      const k = storage.key(i);
      if (!k || !k.startsWith(CACHE_PREFIX)) continue;
      let savedAt = 0;
      try {
        const parsed = JSON.parse(storage.getItem(k) || '{}');
        savedAt = Number(parsed?.savedAt) || 0;
      } catch {
        savedAt = 0;
      }
      entries.push({ key: k, savedAt });
    }
    entries.sort((a, b) => a.savedAt - b.savedAt);
    const removeCount = Math.max(1, Math.ceil(entries.length / 2));
    for (let i = 0; i < Math.min(removeCount, entries.length); i += 1) {
      storage.removeItem(entries[i].key);
    }
  } catch {
    // Never let cache eviction throw
  }
}

function safeWriteJson(key, value) {
  const storage = getStorage();
  if (!storage) return false;
  const serialized = JSON.stringify(value);
  try {
    storage.setItem(key, serialized);
    return true;
  } catch {
    // QuotaExceededError or private-mode restriction: evict stale profiles and retry once
    evictOldestProfileCache(storage);
    try {
      storage.setItem(key, serialized);
      return true;
    } catch {
      return false;
    }
  }
}

/* ---------- Theme & Recent Searches storage ---------- */

export function getSavedTheme() {
  const storage = getStorage();
  if (!storage) return null;
  try {
    const raw = storage.getItem(THEME_KEY);
    if (!raw) return null;
    if (VALID_THEMES.has(raw)) return raw;
    if (Object.prototype.hasOwnProperty.call(LEGACY_THEME_MAP, raw)) {
      return LEGACY_THEME_MAP[raw];
    }
    return null;
  } catch {
    return null;
  }
}

export function saveTheme(theme) {
  if (!VALID_THEMES.has(theme)) return;
  const storage = getStorage();
  if (!storage) return;
  try {
    storage.setItem(THEME_KEY, theme);
  } catch {
    // Ignore quota/privacy errors
  }
}

export function getRecentSearches() {
  const list = safeReadJson(RECENT_KEY);
  if (!Array.isArray(list)) return [];
  return list
    .filter((item) => item && typeof item.username === 'string' && item.username.trim())
    .slice(0, MAX_RECENT_SEARCHES);
}

export function addRecentSearch(username) {
  const clean = String(username || '').trim();
  if (!clean) return getRecentSearches();
  const current = getRecentSearches().filter(
    (item) => item.username.toLowerCase() !== clean.toLowerCase(),
  );
  const next = [{ username: clean }, ...current].slice(0, MAX_RECENT_SEARCHES);
  safeWriteJson(RECENT_KEY, next);
  return next;
}

export function removeRecentSearch(username) {
  const clean = String(username || '').toLowerCase();
  const next = getRecentSearches().filter((item) => item.username.toLowerCase() !== clean);
  safeWriteJson(RECENT_KEY, next);
  return next;
}

export function clearRecentSearches() {
  const storage = getStorage();
  if (!storage) return [];
  try {
    storage.removeItem(RECENT_KEY);
  } catch {
    // Ignore
  }
  return [];
}

/* ---------- Profile Cache ---------- */

function profileCacheKey(username) {
  return `${CACHE_PREFIX}${String(username).trim().toLowerCase()}`;
}

function isValidCachedProfileShape(profile) {
  return Boolean(
    profile &&
      typeof profile === 'object' &&
      typeof profile.login === 'string' &&
      profile.login.length > 0 &&
      profile.stats &&
      typeof profile.stats === 'object' &&
      profile.score &&
      typeof profile.score.total === 'number' &&
      Array.isArray(profile.score.breakdown) &&
      profile.languages &&
      Array.isArray(profile.languages.breakdown) &&
      profile.badges &&
      Array.isArray(profile.badges.all) &&
      Array.isArray(profile.badges.featured) &&
      profile.activity &&
      typeof profile.activity === 'object',
  );
}

export function readCachedProfile(username, { allowExpired = false } = {}) {
  const key = profileCacheKey(username);
  const entry = safeReadJson(key);
  if (!entry || typeof entry !== 'object' || !entry.savedAt || !isValidCachedProfileShape(entry.profile)) {
    if (entry !== null) {
      const storage = getStorage();
      try {
        storage?.removeItem(key);
      } catch {
        // Ignore storage errors
      }
    }
    return null;
  }
  const age = Date.now() - Number(entry.savedAt);
  if (!allowExpired && age > CACHE_TTL_MS) {
    return null;
  }
  return {
    ...entry.profile,
    meta: {
      ...entry.profile.meta,
      fetchedAt: Number(entry.savedAt),
      fromCache: true,
      isStaleFallback: false,
      staleNotice: null,
    },
  };
}

function writeCachedProfile(username, profile) {
  const savedAt = Number(profile?.meta?.fetchedAt) || Date.now();
  const payload = { savedAt, profile };
  safeWriteJson(profileCacheKey(username), payload);
  // Also index under canonical GitHub login casing if different
  if (profile?.login && profile.login.toLowerCase() !== username.toLowerCase()) {
    safeWriteJson(profileCacheKey(profile.login), payload);
  }
}

/* ---------- HTTP Transport with Timeout & Single Transient Retry ---------- */

function sleep(ms, signal) {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(new GitHubApiError('Request cancelled.', { code: 'ABORTED' }));
      return;
    }
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    function onAbort() {
      clearTimeout(timer);
      reject(new GitHubApiError('Request cancelled.', { code: 'ABORTED' }));
    }
    signal?.addEventListener('abort', onAbort, { once: true });
  });
}

export function parseNextLink(linkHeader) {
  if (!linkHeader || typeof linkHeader !== 'string') return null;
  const parts = linkHeader.split(',');
  for (const part of parts) {
    const match = part.match(/<([^>]+)>\s*;\s*rel="next"/i);
    if (match && match[1].startsWith(`${API_BASE}/`)) {
      return match[1];
    }
  }
  return null;
}

function extractRateLimitReset(response) {
  const raw = response.headers.get('x-ratelimit-reset');
  if (!raw) return null;
  const seconds = Number(raw);
  return Number.isFinite(seconds) && seconds > 0 ? seconds * 1000 : null;
}

async function fetchJsonOnce(url, externalSignal) {
  const controller = new AbortController();
  let timedOut = false;

  const onExternalAbort = () => controller.abort();
  if (externalSignal) {
    if (externalSignal.aborted) {
      throw new GitHubApiError('Request cancelled.', { code: 'ABORTED' });
    }
    externalSignal.addEventListener('abort', onExternalAbort, { once: true });
  }

  const timeoutId = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, REQUEST_TIMEOUT_MS);

  try {
    const response = await fetch(url, {
      method: 'GET',
      headers: API_HEADERS,
      signal: controller.signal,
    });

    const resetAt = extractRateLimitReset(response);

    if (response.status === 404) {
      throw new GitHubApiError('GitHub user not found.', {
        code: 'NOT_FOUND',
        status: 404,
      });
    }

    if (response.status === 403 || response.status === 429) {
      const remaining = response.headers.get('x-ratelimit-remaining');
      let bodyMessage = '';
      try {
        const errJson = await response.json();
        bodyMessage = String(errJson?.message || '');
      } catch {
        // Ignore body parse failure
      }
      if (remaining === '0' || response.status === 429 || /rate limit/i.test(bodyMessage)) {
        const resetText = resetAt
          ? ` Resets around ${formatLocalTime(resetAt)} local time.`
          : ' Try again in a little while.';
        throw new GitHubApiError(
          `GitHub public API rate limit reached (60 unauthenticated requests/hour).${resetText}`,
          { code: 'RATE_LIMIT', status: response.status, resetAt },
        );
      }
      throw new GitHubApiError('GitHub denied this request. Please try again later.', {
        code: 'HTTP_ERROR',
        status: response.status,
      });
    }

    if (response.status >= 500) {
      throw new GitHubApiError(`GitHub returned a server error (${response.status}).`, {
        code: 'SERVER_ERROR',
        status: response.status,
      });
    }

    if (!response.ok) {
      throw new GitHubApiError(`Unexpected GitHub API response (${response.status}).`, {
        code: 'HTTP_ERROR',
        status: response.status,
      });
    }

    const data = await response.json();
    return { data, response };
  } catch (err) {
    if (err instanceof GitHubApiError) {
      throw err;
    }
    if (timedOut) {
      throw new GitHubApiError(
        'Request timed out after 10 seconds while waiting for GitHub.',
        { code: 'TIMEOUT' },
      );
    }
    if (err?.name === 'AbortError' || externalSignal?.aborted) {
      throw new GitHubApiError('Request cancelled.', { code: 'ABORTED' });
    }
    const offline = typeof navigator !== 'undefined' && navigator.onLine === false;
    throw new GitHubApiError(
      offline
        ? 'You appear to be offline. Check your connection and try again.'
        : 'Network error while contacting GitHub. Check your connection and try again.',
      { code: 'NETWORK' },
    );
  } finally {
    clearTimeout(timeoutId);
    if (externalSignal) {
      externalSignal.removeEventListener('abort', onExternalAbort);
    }
  }
}

/**
 * Fetch JSON with exactly one retry on transient network failure, timeout, or 5xx.
 * Never retries 404, 403/429 rate limits, or user-initiated aborts.
 */
async function fetchJsonWithRetry(url, signal) {
  try {
    return await fetchJsonOnce(url, signal);
  } catch (err) {
    const retryable =
      err instanceof GitHubApiError &&
      (err.code === 'NETWORK' || err.code === 'TIMEOUT' || err.code === 'SERVER_ERROR');

    if (!retryable || signal?.aborted) {
      throw err;
    }

    await sleep(RETRY_BACKOFF_MS, signal);
    return fetchJsonOnce(url, signal);
  }
}

/* ---------- Paginated Repositories & Public Events ---------- */

async function fetchOwnedPublicRepos(username, publicReposCount, signal) {
  if (publicReposCount === 0) {
    return { repos: [], reposCapped: false };
  }

  const encoded = encodeURIComponent(username);
  let nextUrl = `${API_BASE}/users/${encoded}/repos?type=owner&per_page=${REPOS_PER_PAGE}&sort=updated&page=1`;
  const allRepos = [];
  let pagesFetched = 0;

  while (nextUrl && pagesFetched < MAX_REPO_PAGES) {
    const { data, response } = await fetchJsonWithRetry(nextUrl, signal);
    pagesFetched += 1;
    if (Array.isArray(data)) {
      allRepos.push(...data);
    }
    nextUrl = parseNextLink(response.headers.get('link'));
    if (!Array.isArray(data) || data.length < REPOS_PER_PAGE) {
      nextUrl = null;
    }
  }

  // If GitHub indicates another page (or user has more owned repos than our 1,000-repo safety cap)
  const reposCapped =
    Boolean(nextUrl) || (pagesFetched >= MAX_REPO_PAGES && publicReposCount > allRepos.length);
  return { repos: allRepos, reposCapped };
}

async function fetchRecentPublicEvents(username, signal) {
  const encoded = encodeURIComponent(username);
  const url = `${API_BASE}/users/${encoded}/events/public?per_page=100`;
  try {
    const { data } = await fetchJsonWithRetry(url, signal);
    return Array.isArray(data) ? data : [];
  } catch (err) {
    // Propagate abort and rate-limit errors; gracefully degrade if events endpoint fails otherwise
    if (err instanceof GitHubApiError && (err.code === 'ABORTED' || err.code === 'RATE_LIMIT')) {
      throw err;
    }
    return [];
  }
}

/* ---------- Public Profile Fetch Entry Point ---------- */

/**
 * Fetch a GitHub developer's complete GitCard profile metrics.
 * Uses a 30-minute versioned localStorage cache unless bypassCache is true.
 * On rate-limited refresh, falls back to any existing cached entry with a clear notice.
 *
 * @param {string} username
 * @param {{ bypassCache?: boolean, signal?: AbortSignal }} [options]
 */
export async function fetchGitHubProfile(username, { bypassCache = false, signal } = {}) {
  if (!bypassCache) {
    const freshCache = readCachedProfile(username, { allowExpired: false });
    if (freshCache) {
      return freshCache;
    }
  }

  try {
    const encoded = encodeURIComponent(username);
    const { data: user } = await fetchJsonWithRetry(`${API_BASE}/users/${encoded}`, signal);

    const [{ repos, reposCapped }, events] = await Promise.all([
      fetchOwnedPublicRepos(user.login || username, Number(user.public_repos) || 0, signal),
      fetchRecentPublicEvents(user.login || username, signal),
    ]);

    const fetchedAt = Date.now();
    const profile = buildProfileMetrics(user, repos, events, {
      fetchedAt,
      reposCapped,
      fromCache: false,
      isStaleFallback: false,
      staleNotice: null,
    });

    writeCachedProfile(username, profile);
    return profile;
  } catch (err) {
    // If a refresh failed because of rate limiting and any cached result exists, return it with an honest notice
    if (err instanceof GitHubApiError && err.code === 'RATE_LIMIT') {
      const staleCache = readCachedProfile(username, { allowExpired: true });
      if (staleCache) {
        const resetHint = err.resetAt ? ` (resets around ${formatLocalTime(err.resetAt)})` : '';
        const fetchedLabel = formatLocalDateTime(staleCache.meta.fetchedAt);
        return {
          ...staleCache,
          meta: {
            ...staleCache.meta,
            fromCache: true,
            isStaleFallback: true,
            staleNotice: `GitHub API rate limit reached${resetHint}. Showing cached data from ${fetchedLabel} — stats may be out of date.`,
          },
        };
      }
    }
    throw err;
  }
}

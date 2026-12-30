import { describe, it, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import {
  GitHubApiError,
  fetchGitHubProfile,
  getSavedTheme,
  parseNextLink,
  readCachedProfile,
  saveTheme,
} from '../js/api.js';

function createMemoryStorage({ throwOnSet = false } = {}) {
  const store = new Map();
  return {
    get length() {
      return store.size;
    },
    key(i) {
      return Array.from(store.keys())[i] ?? null;
    },
    getItem(k) {
      return store.has(k) ? store.get(k) : null;
    },
    setItem(k, v) {
      if (throwOnSet) throw new Error('QuotaExceededError');
      store.set(k, String(v));
    },
    removeItem(k) {
      store.delete(k);
    },
    clear() {
      store.clear();
    },
  };
}

function makeResponse(body, { status = 200, headers = {} } = {}) {
  const hdrs = new Map(
    Object.entries(headers).map(([k, v]) => [k.toLowerCase(), String(v)]),
  );
  return {
    ok: status >= 200 && status < 300,
    status,
    headers: {
      get: (name) => hdrs.get(name.toLowerCase()) ?? null,
    },
    async json() {
      return body;
    },
  };
}

describe('GitHub API client, pagination, retries, and cache safety', () => {
  const originalFetch = globalThis.fetch;
  const originalWindow = globalThis.window;

  beforeEach(() => {
    globalThis.window = { localStorage: createMemoryStorage() };
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
    if (originalWindow === undefined) delete globalThis.window;
    else globalThis.window = originalWindow;
  });

  it('parses valid GitHub Link next headers and rejects non-GitHub hosts', () => {
    assert.equal(
      parseNextLink(
        '<https://api.github.com/users/test/repos?page=2>; rel="next", <https://api.github.com/users/test/repos?page=5>; rel="last"',
      ),
      'https://api.github.com/users/test/repos?page=2',
    );
    assert.equal(
      parseNextLink('<https://api.github.com/users/test/repos?page=1>; rel="prev"'),
      null,
    );
    assert.equal(
      parseNextLink('<https://evil.example.com/users/test/repos?page=2>; rel="next"'),
      null,
    );
  });

  it('sends required GitHub API headers and caches results for 30 minutes', async () => {
    const calls = [];
    globalThis.fetch = async (url, init) => {
      calls.push({ url, headers: init.headers });
      if (url.endsWith('/users/octocat')) {
        return makeResponse({
          login: 'octocat',
          name: 'The Octocat',
          followers: 100,
          following: 5,
          public_repos: 1,
          public_gists: 0,
          created_at: '2020-01-01T00:00:00Z',
          html_url: 'https://github.com/octocat',
        });
      }
      if (url.includes('/repos?')) {
        return makeResponse([
          { name: 'hello', fork: false, stargazers_count: 10, forks_count: 2, language: 'JavaScript', html_url: 'https://github.com/octocat/hello' },
        ]);
      }
      return makeResponse([]);
    };

    const first = await fetchGitHubProfile('octocat');
    assert.equal(first.login, 'octocat');
    assert.equal(first.meta.fromCache, false);
    assert.equal(calls.length, 3);
    for (const c of calls) {
      assert.equal(c.headers.Accept, 'application/vnd.github+json');
      assert.equal(c.headers['X-GitHub-Api-Version'], '2022-11-28');
    }

    // Second fetch should hit cache with zero additional HTTP calls
    const second = await fetchGitHubProfile('octocat');
    assert.equal(second.meta.fromCache, true);
    assert.equal(calls.length, 3);
  });

  it('caps repository pagination at 10 pages (1,000 repos) and flags reposCapped', async () => {
    let repoPages = 0;
    globalThis.fetch = async (url) => {
      if (url.endsWith('/users/hugeuser')) {
        return makeResponse({
          login: 'hugeuser',
          followers: 50,
          following: 0,
          public_repos: 1200,
          public_gists: 0,
          created_at: '2018-01-01T00:00:00Z',
        });
      }
      if (url.includes('/repos?')) {
        repoPages += 1;
        const pageBatch = Array.from({ length: 100 }, (_, i) => ({
          name: `repo-${repoPages}-${i}`,
          fork: false,
          stargazers_count: 1,
          forks_count: 0,
          language: 'TypeScript',
        }));
        const nextPage = repoPages + 1;
        return makeResponse(pageBatch, {
          headers: {
            link: `<https://api.github.com/users/hugeuser/repos?type=owner&per_page=100&sort=updated&page=${nextPage}>; rel="next"`,
          },
        });
      }
      return makeResponse([]);
    };

    const profile = await fetchGitHubProfile('hugeuser');
    assert.equal(repoPages, 10);
    assert.equal(profile.meta.reposFetchedCount, 1000);
    assert.equal(profile.meta.reposCapped, true);
    assert.equal(profile.stats.totalStars, 1000);
  });

  it('retries 5xx once, never retries 404 or rate-limit responses', async () => {
    // 5xx retry once -> succeeds on attempt 2
    let attempts5xx = 0;
    globalThis.fetch = async (url) => {
      if (url.endsWith('/users/flaky')) {
        attempts5xx += 1;
        if (attempts5xx === 1) return makeResponse({ message: 'Server Error' }, { status: 502 });
        return makeResponse({ login: 'flaky', public_repos: 0, followers: 0, following: 0, public_gists: 0 });
      }
      return makeResponse([]);
    };
    const ok = await fetchGitHubProfile('flaky');
    assert.equal(ok.login, 'flaky');
    assert.equal(attempts5xx, 2);

    // 404 never retries
    let attempts404 = 0;
    globalThis.fetch = async () => {
      attempts404 += 1;
      return makeResponse({ message: 'Not Found' }, { status: 404 });
    };
    await assert.rejects(
      () => fetchGitHubProfile('missing-user'),
      (err) => err instanceof GitHubApiError && err.code === 'NOT_FOUND',
    );
    assert.equal(attempts404, 1);

    // 403 rate limit never retries and exposes resetAt
    let attemptsRate = 0;
    const resetEpochSec = 1_900_000_000;
    globalThis.fetch = async () => {
      attemptsRate += 1;
      return makeResponse(
        { message: 'API rate limit exceeded' },
        {
          status: 403,
          headers: { 'x-ratelimit-remaining': '0', 'x-ratelimit-reset': String(resetEpochSec) },
        },
      );
    };
    await assert.rejects(
      () => fetchGitHubProfile('limited-user'),
      (err) =>
        err instanceof GitHubApiError &&
        err.code === 'RATE_LIMIT' &&
        err.resetAt === resetEpochSec * 1000,
    );
    assert.equal(attemptsRate, 1);
  });

  it('recovers from corrupted/quota-exceeded storage and falls back to stale cache on rate-limited refresh', async () => {
    // Corrupted JSON entry is ignored & removed
    window.localStorage.setItem('gitcard:v1:profile:corrupt', '{not-valid-json');
    assert.equal(readCachedProfile('corrupt'), null);
    assert.equal(window.localStorage.getItem('gitcard:v1:profile:corrupt'), null);

    // Corrupted schema entry is also purged cleanly
    window.localStorage.setItem('gitcard:v1:profile:badshape', JSON.stringify({ savedAt: Date.now(), profile: { login: 'x' } }));
    assert.equal(readCachedProfile('badshape'), null);

    // Seed valid profile then simulate rate-limited refresh
    globalThis.fetch = async (url) => {
      if (url.endsWith('/users/cacheddev')) {
        return makeResponse({ login: 'cacheddev', public_repos: 0, followers: 12, following: 1, public_gists: 0 });
      }
      return makeResponse([]);
    };
    await fetchGitHubProfile('cacheddev');

    globalThis.fetch = async () =>
      makeResponse(
        { message: 'API rate limit exceeded' },
        { status: 403, headers: { 'x-ratelimit-remaining': '0', 'x-ratelimit-reset': '1900000000' } },
      );

    const fallback = await fetchGitHubProfile('cacheddev', { bypassCache: true });
    assert.equal(fallback.login, 'cacheddev');
    assert.equal(fallback.meta.isStaleFallback, true);
    assert.ok(fallback.meta.staleNotice.includes('rate limit'));

    // QuotaExceededError never crashes fetch
    globalThis.window = { localStorage: createMemoryStorage({ throwOnSet: true }) };
    globalThis.fetch = async (url) => {
      if (url.endsWith('/users/quotadev')) {
        return makeResponse({ login: 'quotadev', public_repos: 0, followers: 1, following: 0, public_gists: 0 });
      }
      return makeResponse([]);
    };
    const quotaOk = await fetchGitHubProfile('quotadev');
    assert.equal(quotaOk.login, 'quotadev');
  });

  it('aborts cleanly with GitHubApiError ABORTED during retry backoff', async () => {
    const controller = new AbortController();
    globalThis.fetch = async () => {
      setTimeout(() => controller.abort(), 40);
      return makeResponse({ message: 'Bad Gateway' }, { status: 502 });
    };

    await assert.rejects(
      () => fetchGitHubProfile('abort-during-retry', { signal: controller.signal }),
      (err) => err instanceof GitHubApiError && err.code === 'ABORTED',
    );
  });

  it('persists Midnight, Paper, and Aurora themes and migrates legacy saved theme names', () => {
    saveTheme('aurora');
    assert.equal(getSavedTheme(), 'aurora');

    window.localStorage.setItem('gitcard:v1:theme', 'sumi');
    assert.equal(getSavedTheme(), 'midnight');

    window.localStorage.setItem('gitcard:v1:theme', 'washi');
    assert.equal(getSavedTheme(), 'paper');

    window.localStorage.setItem('gitcard:v1:theme', 'tokyo');
    assert.equal(getSavedTheme(), 'aurora');
  });
});

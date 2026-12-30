/**
 * Pure domain calculations for GitCard:
 * - Owned non-fork repository statistics
 * - Primary language aggregation (top 5 + Other)
 * - Top repository selection with deterministic tie-breaking
 * - Recent public activity pattern (local timezone, >= 10 events)
 * - Transparent logarithmic score formula (0–1000)
 * - Deterministic achievement badges and developer title
 * - Battle mode comparison and winner/tie logic
 *
 * Zero DOM or network dependencies so every rule is unit-tested in Node.
 */

import { getLanguageColor, sanitizeHttpsUrl } from './utils.js';

export const MAX_REPO_PAGES = 10;
export const REPOS_PER_PAGE = 100;
export const MAX_REPOS_FETCHED = MAX_REPO_PAGES * REPOS_PER_PAGE;
export const MIN_ACTIVITY_EVENTS = 10;
export const MAX_CARD_BADGES = 3;

export const PERIOD_TIE_ORDER = Object.freeze([
  'Night Owl',
  'Early Bird',
  'Daytime Builder',
  'Evening Builder',
]);

export const WEEKDAY_NAMES = Object.freeze([
  'Sunday',
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
]);

// Deterministic tie-break order Monday -> Sunday
const WEEKDAY_TIE_ORDER = [1, 2, 3, 4, 5, 6, 0];

const CRAFTER_LANGUAGES = new Set([
  'Python',
  'Rust',
  'Ruby',
  'Elixir',
  'Haskell',
  'OCaml',
  'Lua',
  'Clojure',
  'Zig',
]);

const ACTIVITY_PREFIX = Object.freeze({
  'Night Owl': 'Night-Owl',
  'Early Bird': 'Early-Bird',
  'Daytime Builder': 'Daytime',
  'Evening Builder': 'Evening',
});

export const BADGE_DEFINITIONS = Object.freeze([
  {
    id: 'star-collector',
    name: 'Star Collector',
    description: '100+ total stars on owned non-fork repositories',
  },
  {
    id: 'community-favorite',
    name: 'Community Favorite',
    description: '1,000+ GitHub followers',
  },
  {
    id: 'polyglot',
    name: 'Polyglot',
    description: '5+ distinct primary repository languages',
  },
  {
    id: 'prolific-builder',
    name: 'Prolific Builder',
    description: '50+ owned non-fork public repositories',
  },
  {
    id: 'veteran',
    name: 'Veteran',
    description: '10+ years on GitHub',
  },
  {
    id: 'night-owl',
    name: 'Night Owl',
    description: 'Most active between 23:00 and 04:59 local time',
  },
]);

/**
 * Filter a repository list down to owned non-fork repositories.
 * @param {Array<object>} repos
 * @returns {Array<object>}
 */
export function filterOwnedNonForkRepos(repos) {
  if (!Array.isArray(repos)) return [];
  return repos.filter((repo) => repo && typeof repo === 'object' && !repo.fork);
}

/**
 * Sum stars and forks received across owned non-fork repositories.
 * @param {Array<object>} nonForkRepos
 * @returns {{ totalStars: number, totalForks: number, nonForkRepoCount: number }}
 */
export function computeRepoTotals(nonForkRepos) {
  const list = filterOwnedNonForkRepos(nonForkRepos);
  let totalStars = 0;
  let totalForks = 0;

  for (const repo of list) {
    totalStars += Math.max(0, Number(repo.stargazers_count) || 0);
    totalForks += Math.max(0, Number(repo.forks_count) || 0);
  }

  return {
    totalStars,
    totalForks,
    nonForkRepoCount: list.length,
  };
}

/**
 * Group owned non-fork repositories by their primary language.
 * Ignores repositories with no primary language and returns top 5 + "Other" when > 5.
 * @param {Array<object>} nonForkRepos
 * @returns {{
 *   totalLanguages: number,
 *   reposWithLanguage: number,
 *   topLanguage: string | null,
 *   breakdown: Array<{ name: string, count: number, percentage: number, color: string, isOther: boolean }>
 * }}
 */
export function aggregateLanguages(nonForkRepos) {
  const list = filterOwnedNonForkRepos(nonForkRepos);
  const counts = new Map();
  let reposWithLanguage = 0;

  for (const repo of list) {
    const lang = typeof repo.language === 'string' ? repo.language.trim() : '';
    if (!lang) continue;
    counts.set(lang, (counts.get(lang) || 0) + 1);
    reposWithLanguage += 1;
  }

  const sorted = Array.from(counts.entries()).sort((a, b) => {
    if (b[1] !== a[1]) return b[1] - a[1];
    return a[0].toLowerCase().localeCompare(b[0].toLowerCase());
  });

  const totalLanguages = sorted.length;
  const topLanguage = totalLanguages > 0 ? sorted[0][0] : null;

  if (totalLanguages === 0 || reposWithLanguage === 0) {
    return {
      totalLanguages: 0,
      reposWithLanguage: 0,
      topLanguage: null,
      breakdown: [],
    };
  }

  const topFive = sorted.slice(0, 5);
  const remaining = sorted.slice(5);

  const breakdown = topFive.map(([name, count]) => ({
    name,
    count,
    percentage: Math.round((count / reposWithLanguage) * 1000) / 10,
    color: getLanguageColor(name),
    isOther: false,
  }));

  if (remaining.length > 0) {
    const otherCount = remaining.reduce((sum, [, count]) => sum + count, 0);
    breakdown.push({
      name: 'Other',
      count: otherCount,
      percentage: Math.round((otherCount / reposWithLanguage) * 1000) / 10,
      color: getLanguageColor('Other'),
      isOther: true,
    });
  }

  return {
    totalLanguages,
    reposWithLanguage,
    topLanguage,
    breakdown,
  };
}

/**
 * Find the most popular owned non-fork repository.
 * Highest stars -> tie-break by forks -> tie-break by most recent update -> name.
 * @param {Array<object>} nonForkRepos
 * @returns {object | null}
 */
export function findTopRepository(nonForkRepos) {
  const list = filterOwnedNonForkRepos(nonForkRepos);
  if (list.length === 0) return null;

  const sorted = [...list].sort((a, b) => {
    const starsDiff = (Number(b.stargazers_count) || 0) - (Number(a.stargazers_count) || 0);
    if (starsDiff !== 0) return starsDiff;

    const forksDiff = (Number(b.forks_count) || 0) - (Number(a.forks_count) || 0);
    if (forksDiff !== 0) return forksDiff;

    const timeA = Date.parse(a.updated_at || '') || 0;
    const timeB = Date.parse(b.updated_at || '') || 0;
    if (timeB !== timeA) return timeB - timeA;

    return String(a.name || '').localeCompare(String(b.name || ''));
  });

  const best = sorted[0];
  return {
    name: String(best.name || ''),
    fullName: String(best.full_name || best.name || ''),
    description: typeof best.description === 'string' ? best.description.trim() : '',
    stars: Math.max(0, Number(best.stargazers_count) || 0),
    forks: Math.max(0, Number(best.forks_count) || 0),
    language: typeof best.language === 'string' && best.language.trim() ? best.language.trim() : null,
    updatedAt: best.updated_at || null,
    url: sanitizeHttpsUrl(best.html_url),
  };
}

/**
 * Classify a local hour (0..23) into one of the four activity periods.
 * 00:00–04:59 and 23:00–23:59 -> Night Owl
 * 05:00–08:59 -> Early Bird
 * 09:00–16:59 -> Daytime Builder
 * 17:00–22:59 -> Evening Builder
 * @param {number} hour
 * @returns {'Night Owl' | 'Early Bird' | 'Daytime Builder' | 'Evening Builder'}
 */
export function classifyLocalHour(hour) {
  const h = ((Math.floor(hour) % 24) + 24) % 24;
  if (h <= 4 || h === 23) return 'Night Owl';
  if (h <= 8) return 'Early Bird';
  if (h <= 16) return 'Daytime Builder';
  return 'Evening Builder';
}

/**
 * Derive activity period and most active weekday from recent public events.
 * Requires at least 10 valid events; otherwise marks hasEnoughData = false.
 * Optional getLocalHour / getLocalDay hooks allow timezone-independent unit testing.
 * @param {Array<object>} events
 * @param {{ getLocalHour?: (date: Date) => number, getLocalDay?: (date: Date) => number }} [options]
 */
export function calculateActivityPattern(events, options = {}) {
  const periodCounts = {
    'Night Owl': 0,
    'Early Bird': 0,
    'Daytime Builder': 0,
    'Evening Builder': 0,
  };
  const weekdayCounts = [0, 0, 0, 0, 0, 0, 0];

  const getLocalHour =
    typeof options.getLocalHour === 'function' ? options.getLocalHour : (date) => date.getHours();
  const getLocalDay =
    typeof options.getLocalDay === 'function' ? options.getLocalDay : (date) => date.getDay();

  let validCount = 0;

  if (Array.isArray(events)) {
    for (const event of events) {
      if (!event || typeof event.created_at !== 'string') continue;
      const date = new Date(event.created_at);
      if (Number.isNaN(date.getTime())) continue;

      validCount += 1;
      const period = classifyLocalHour(getLocalHour(date));
      periodCounts[period] += 1;

      const dayIdx = getLocalDay(date);
      if (dayIdx >= 0 && dayIdx <= 6) {
        weekdayCounts[dayIdx] += 1;
      }
    }
  }

  if (validCount < MIN_ACTIVITY_EVENTS) {
    return {
      hasEnoughData: false,
      eventCount: validCount,
      period: null,
      weekday: null,
      periodCounts,
      weekdayCounts,
    };
  }

  // Pick period with highest count; exact tie-break order:
  // Night Owl, Early Bird, Daytime Builder, Evening Builder
  let bestPeriod = PERIOD_TIE_ORDER[0];
  let bestPeriodCount = -1;
  for (const period of PERIOD_TIE_ORDER) {
    if (periodCounts[period] > bestPeriodCount) {
      bestPeriodCount = periodCounts[period];
      bestPeriod = period;
    }
  }

  let bestDayIndex = WEEKDAY_TIE_ORDER[0];
  let bestDayCount = -1;
  for (const dayIndex of WEEKDAY_TIE_ORDER) {
    if (weekdayCounts[dayIndex] > bestDayCount) {
      bestDayCount = weekdayCounts[dayIndex];
      bestDayIndex = dayIndex;
    }
  }

  return {
    hasEnoughData: true,
    eventCount: validCount,
    period: bestPeriod,
    weekday: WEEKDAY_NAMES[bestDayIndex],
    periodCounts,
    weekdayCounts,
  };
}

/**
 * Compute full completed years since GitHub account creation.
 * @param {string | null | undefined} createdAt
 * @param {Date} [now]
 * @returns {number}
 */
export function calculateAccountAgeYears(createdAt, now = new Date()) {
  if (!createdAt) return 0;
  const created = new Date(createdAt);
  if (Number.isNaN(created.getTime())) return 0;
  if (now.getTime() < created.getTime()) return 0;

  let years = now.getUTCFullYear() - created.getUTCFullYear();
  const monthDiff = now.getUTCMonth() - created.getUTCMonth();
  const dayDiff = now.getUTCDate() - created.getUTCDate();
  if (monthDiff < 0 || (monthDiff === 0 && dayDiff < 0)) {
    years -= 1;
  }
  return Math.max(0, years);
}

/**
 * Calculate the transparent 0–1,000 developer comparison score.
 * Exact formula:
 *   stars:     min(350, 350 * log10(1 + totalStars) / log10(1 + 100000))
 *   followers: min(250, 250 * log10(1 + followers) / log10(1 + 100000))
 *   repos:     min(150, 150 * log10(1 + repoCount) / log10(1 + 500))
 *   forks:     min(150, 150 * log10(1 + totalForks) / log10(1 + 50000))
 *   languages: 100 * min(languageCount, 10) / 10
 * @param {{ totalStars: number, followers: number, nonForkRepoCount: number, totalForks: number, languageCount: number }} input
 */
export function calculateScore({
  totalStars = 0,
  followers = 0,
  nonForkRepoCount = 0,
  totalForks = 0,
  languageCount = 0,
}) {
  const safeStars = Math.max(0, Number(totalStars) || 0);
  const safeFollowers = Math.max(0, Number(followers) || 0);
  const safeRepos = Math.max(0, Number(nonForkRepoCount) || 0);
  const safeForks = Math.max(0, Number(totalForks) || 0);
  const safeLanguages = Math.max(0, Number(languageCount) || 0);

  const stars = Math.min(
    350,
    (350 * Math.log10(1 + safeStars)) / Math.log10(1 + 100_000),
  );
  const followersScore = Math.min(
    250,
    (250 * Math.log10(1 + safeFollowers)) / Math.log10(1 + 100_000),
  );
  const repos = Math.min(
    150,
    (150 * Math.log10(1 + safeRepos)) / Math.log10(1 + 500),
  );
  const forks = Math.min(
    150,
    (150 * Math.log10(1 + safeForks)) / Math.log10(1 + 50_000),
  );
  const languages = (100 * Math.min(safeLanguages, 10)) / 10;

  const total = Math.min(
    1000,
    Math.max(0, Math.round(stars + followersScore + repos + forks + languages)),
  );

  const round1 = (val) => Math.round(val * 10) / 10;

  return {
    total,
    breakdown: [
      { key: 'stars', label: 'Total stars', points: round1(stars), max: 350 },
      { key: 'followers', label: 'Followers', points: round1(followersScore), max: 250 },
      { key: 'repos', label: 'Non-fork repos', points: round1(repos), max: 150 },
      { key: 'forks', label: 'Forks received', points: round1(forks), max: 150 },
      { key: 'languages', label: 'Language diversity', points: round1(languages), max: 100 },
    ],
  };
}

/**
 * Determine earned achievement badges in exact documented priority order:
 * Star Collector, Community Favorite, Polyglot, Prolific Builder, Veteran, Night Owl.
 */
export function calculateBadges({
  totalStars = 0,
  nonForkRepoCount = 0,
  followers = 0,
  languageCount = 0,
  accountAgeYears = 0,
  activity = null,
}) {
  const earned = [];

  if (totalStars >= 100) earned.push(BADGE_DEFINITIONS[0]);
  if (followers >= 1000) earned.push(BADGE_DEFINITIONS[1]);
  if (languageCount >= 5) earned.push(BADGE_DEFINITIONS[2]);
  if (nonForkRepoCount >= 50) earned.push(BADGE_DEFINITIONS[3]);
  if (accountAgeYears >= 10) earned.push(BADGE_DEFINITIONS[4]);
  if (activity?.hasEnoughData && activity.period === 'Night Owl') {
    earned.push(BADGE_DEFINITIONS[5]);
  }

  return {
    all: earned,
    featured: earned.slice(0, MAX_CARD_BADGES),
  };
}

/**
 * Generate the deterministic, respectful developer title following exact priority:
 * 1. totalStars >= 1,000 -> "Open-Source Star Collector"
 * 2. followers >= 5,000 -> "Community Favorite"
 * 3. languageCount >= 6 -> "Polyglot Explorer"
 * 4. nonForkRepoCount >= 100 -> "Prolific Builder"
 * 5. Combine activity period + top language (e.g. "Night-Owl JavaScript Builder")
 * 6. Fallback -> "Rising Builder"
 */
export function determineDeveloperTitle({
  totalStars = 0,
  followers = 0,
  languageCount = 0,
  nonForkRepoCount = 0,
  topLanguage = null,
  activity = null,
}) {
  if (totalStars >= 1000) return 'Open-Source Star Collector';
  if (followers >= 5000) return 'Community Favorite';
  if (languageCount >= 6) return 'Polyglot Explorer';
  if (nonForkRepoCount >= 100) return 'Prolific Builder';

  const hasActivity = Boolean(activity?.hasEnoughData && activity.period);
  const hasLanguage = typeof topLanguage === 'string' && topLanguage.trim().length > 0;

  if (!hasActivity && !hasLanguage) {
    return 'Rising Builder';
  }

  const cleanLanguage = hasLanguage ? topLanguage.trim() : null;
  const noun = cleanLanguage && CRAFTER_LANGUAGES.has(cleanLanguage) ? 'Crafter' : 'Builder';

  if (hasActivity && cleanLanguage) {
    const prefix = ACTIVITY_PREFIX[activity.period] || 'Steady';
    return `${prefix} ${cleanLanguage} ${noun}`;
  }

  if (cleanLanguage) {
    return `${cleanLanguage} ${noun}`;
  }

  const prefix = ACTIVITY_PREFIX[activity.period] || 'Rising';
  return `${prefix} Builder`;
}

/**
 * Assemble the complete normalized profile model from raw GitHub REST API payloads.
 */
export function buildProfileMetrics(user, repos, events, meta = {}) {
  const now = meta.now instanceof Date ? meta.now : new Date();
  const nonForkRepos = filterOwnedNonForkRepos(repos);
  const totals = computeRepoTotals(nonForkRepos);
  const languages = aggregateLanguages(nonForkRepos);
  const topRepo = findTopRepository(nonForkRepos);
  const activity = calculateActivityPattern(events, meta.activityOptions);

  const followers = Math.max(0, Number(user?.followers) || 0);
  const following = Math.max(0, Number(user?.following) || 0);
  const publicRepos = Math.max(0, Number(user?.public_repos) || 0);
  const publicGists = Math.max(0, Number(user?.public_gists) || 0);

  const accountAgeYears = calculateAccountAgeYears(user?.created_at, now);
  const joinedYear = user?.created_at ? new Date(user.created_at).getUTCFullYear() : null;

  const score = calculateScore({
    totalStars: totals.totalStars,
    followers,
    nonForkRepoCount: totals.nonForkRepoCount,
    totalForks: totals.totalForks,
    languageCount: languages.totalLanguages,
  });

  const badges = calculateBadges({
    totalStars: totals.totalStars,
    nonForkRepoCount: totals.nonForkRepoCount,
    followers,
    languageCount: languages.totalLanguages,
    accountAgeYears,
    activity,
  });

  const title = determineDeveloperTitle({
    totalStars: totals.totalStars,
    followers,
    languageCount: languages.totalLanguages,
    nonForkRepoCount: totals.nonForkRepoCount,
    topLanguage: languages.topLanguage,
    activity,
  });

  const login = String(user?.login || '');
  const profileUrl =
    sanitizeHttpsUrl(user?.html_url) || (login ? `https://github.com/${encodeURIComponent(login)}` : null);
  const avatarUrl = sanitizeHttpsUrl(user?.avatar_url);

  return {
    login,
    name: typeof user?.name === 'string' && user.name.trim() ? user.name.trim() : login,
    bio: typeof user?.bio === 'string' && user.bio.trim() ? user.bio.trim() : null,
    location: typeof user?.location === 'string' && user.location.trim() ? user.location.trim() : null,
    company: typeof user?.company === 'string' && user.company.trim() ? user.company.trim() : null,
    joinedYear: Number.isFinite(joinedYear) ? joinedYear : null,
    accountAgeYears,
    avatarUrl,
    profileUrl,
    title,
    stats: {
      followers,
      following,
      publicRepos,
      totalStars: totals.totalStars,
      totalForks: totals.totalForks,
      publicGists,
      nonForkRepoCount: totals.nonForkRepoCount,
    },
    languages,
    topRepo,
    activity,
    badges,
    score,
    meta: {
      fetchedAt: Number(meta.fetchedAt) || now.getTime(),
      reposFetchedCount: Array.isArray(repos) ? repos.length : 0,
      reposCapped: Boolean(meta.reposCapped),
      fromCache: Boolean(meta.fromCache),
      isStaleFallback: Boolean(meta.isStaleFallback),
      staleNotice: meta.staleNotice || null,
    },
  };
}

/**
 * Compare two normalized GitCard profiles for Battle mode.
 * Compares overall score, stars, followers, public repositories, forks received, and primary languages.
 * Overall winner is determined by overall score (exact equality -> 'tie').
 */
export function compareProfiles(profileA, profileB) {
  const rows = [
    {
      key: 'score',
      label: 'Overall score',
      valueA: profileA.score.total,
      valueB: profileB.score.total,
      suffix: ' / 1,000',
    },
    {
      key: 'totalStars',
      label: 'Total stars',
      valueA: profileA.stats.totalStars,
      valueB: profileB.stats.totalStars,
    },
    {
      key: 'followers',
      label: 'Followers',
      valueA: profileA.stats.followers,
      valueB: profileB.stats.followers,
    },
    {
      key: 'publicRepos',
      label: 'Public repositories',
      valueA: profileA.stats.publicRepos,
      valueB: profileB.stats.publicRepos,
    },
    {
      key: 'totalForks',
      label: 'Forks received',
      valueA: profileA.stats.totalForks,
      valueB: profileB.stats.totalForks,
    },
    {
      key: 'languageCount',
      label: 'Primary languages',
      valueA: profileA.languages.totalLanguages,
      valueB: profileB.languages.totalLanguages,
    },
  ].map((row) => ({
    ...row,
    winner: row.valueA > row.valueB ? 'a' : row.valueB > row.valueA ? 'b' : 'tie',
  }));

  let winsA = 0;
  let winsB = 0;
  let ties = 0;
  for (const row of rows) {
    if (row.winner === 'a') winsA += 1;
    else if (row.winner === 'b') winsB += 1;
    else ties += 1;
  }

  const scoreA = profileA.score.total;
  const scoreB = profileB.score.total;
  const overallWinner = scoreA > scoreB ? 'a' : scoreB > scoreA ? 'b' : 'tie';

  return {
    overallWinner,
    scoreA,
    scoreB,
    categoryWins: { a: winsA, b: winsB, ties },
    rows,
  };
}

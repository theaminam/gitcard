import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  computeRepoTotals,
  aggregateLanguages,
  findTopRepository,
  classifyLocalHour,
  calculateActivityPattern,
  calculateAccountAgeYears,
  calculateScore,
  calculateBadges,
  determineDeveloperTitle,
  buildProfileMetrics,
  compareProfiles,
} from '../js/stats.js';

describe('repository totals and top-repository selection', () => {
  it('excludes forks when calculating total stars and total forks received', () => {
    const repos = [
      { name: 'owned-1', fork: false, stargazers_count: 50, forks_count: 10 },
      { name: 'forked-popular', fork: true, stargazers_count: 5000, forks_count: 900 },
      { name: 'owned-2', fork: false, stargazers_count: 25, forks_count: 4 },
    ];

    const totals = computeRepoTotals(repos);
    assert.deepEqual(totals, {
      totalStars: 75,
      totalForks: 14,
      nonForkRepoCount: 2,
    });
  });

  it('breaks top-repository ties by forks, then by most recent update, excluding forks', () => {
    const repos = [
      {
        name: 'fork-with-more-stars',
        fork: true,
        stargazers_count: 999,
        forks_count: 999,
        updated_at: '2026-12-01T00:00:00Z',
        html_url: 'https://github.com/u/fork',
      },
      {
        name: 'repo-older',
        fork: false,
        stargazers_count: 42,
        forks_count: 10,
        updated_at: '2026-01-01T00:00:00Z',
        html_url: 'https://github.com/u/repo-older',
      },
      {
        name: 'repo-newer',
        fork: false,
        stargazers_count: 42,
        forks_count: 10,
        updated_at: '2026-06-15T12:00:00Z',
        html_url: 'https://github.com/u/repo-newer',
      },
      {
        name: 'repo-fewer-forks',
        fork: false,
        stargazers_count: 42,
        forks_count: 8,
        updated_at: '2026-12-30T00:00:00Z',
        html_url: 'https://github.com/u/repo-fewer-forks',
      },
    ];

    const top = findTopRepository(repos);
    assert.equal(top.name, 'repo-newer');

    // Add one with same stars but strictly higher forks
    repos.push({
      name: 'repo-most-forks',
      fork: false,
      stargazers_count: 42,
      forks_count: 11,
      updated_at: '2020-01-01T00:00:00Z',
      html_url: 'https://github.com/u/repo-most-forks',
    });
    assert.equal(findTopRepository(repos).name, 'repo-most-forks');
    assert.equal(findTopRepository([]), null);
  });
});

describe('language aggregation', () => {
  it('groups non-fork repos by primary language, ignores null languages, and creates Other beyond top 5', () => {
    const repos = [
      { fork: false, language: 'JavaScript' },
      { fork: false, language: 'JavaScript' },
      { fork: false, language: 'JavaScript' },
      { fork: false, language: 'TypeScript' },
      { fork: false, language: 'TypeScript' },
      { fork: false, language: 'Python' },
      { fork: false, language: 'Python' },
      { fork: false, language: 'Go' },
      { fork: false, language: 'Rust' },
      { fork: false, language: 'HTML' },
      { fork: false, language: 'CSS' },
      { fork: false, language: null },
      { fork: true, language: 'Ruby' }, // Fork ignored
    ];

    const result = aggregateLanguages(repos);
    assert.equal(result.totalLanguages, 7);
    assert.equal(result.reposWithLanguage, 11);
    assert.equal(result.topLanguage, 'JavaScript');
    assert.equal(result.breakdown.length, 6);
    assert.equal(result.breakdown[0].name, 'JavaScript');
    assert.equal(result.breakdown[5].name, 'Other');
    assert.equal(result.breakdown[5].isOther, true);
    assert.equal(result.breakdown[5].count, 2); // HTML + Rust or CSS (2 lowest count=1 langs)
  });

  it('omits Other when there are 5 or fewer primary languages', () => {
    const repos = [
      { fork: false, language: 'C' },
      { fork: false, language: 'Python' },
    ];
    const result = aggregateLanguages(repos);
    assert.equal(result.totalLanguages, 2);
    assert.equal(result.breakdown.length, 2);
    assert.equal(result.breakdown.some((item) => item.isOther), false);
  });
});

describe('activity period calculation', () => {
  it('classifies every local hour boundary accurately', () => {
    assert.equal(classifyLocalHour(0), 'Night Owl');
    assert.equal(classifyLocalHour(4), 'Night Owl');
    assert.equal(classifyLocalHour(23), 'Night Owl');
    assert.equal(classifyLocalHour(5), 'Early Bird');
    assert.equal(classifyLocalHour(8), 'Early Bird');
    assert.equal(classifyLocalHour(9), 'Daytime Builder');
    assert.equal(classifyLocalHour(16), 'Daytime Builder');
    assert.equal(classifyLocalHour(17), 'Evening Builder');
    assert.equal(classifyLocalHour(22), 'Evening Builder');
  });

  it('requires at least 10 valid events', () => {
    const nineEvents = Array.from({ length: 9 }, () => ({
      created_at: '2026-12-01T02:00:00Z',
    }));
    const result = calculateActivityPattern(nineEvents, {
      getLocalHour: (d) => d.getUTCHours(),
      getLocalDay: (d) => d.getUTCDay(),
    });
    assert.equal(result.hasEnoughData, false);
    assert.equal(result.period, null);
    assert.equal(result.eventCount, 9);
  });

  it('breaks period ties in exact order: Night Owl > Early Bird > Daytime > Evening', () => {
    // 5 Night Owl (hour 23) + 5 Early Bird (hour 6) -> Night Owl wins
    const tieNightEarly = [
      ...Array.from({ length: 5 }, () => ({ created_at: '2026-12-01T23:30:00Z' })),
      ...Array.from({ length: 5 }, () => ({ created_at: '2026-12-01T06:15:00Z' })),
    ];
    const r1 = calculateActivityPattern(tieNightEarly, {
      getLocalHour: (d) => d.getUTCHours(),
      getLocalDay: (d) => d.getUTCDay(),
    });
    assert.equal(r1.hasEnoughData, true);
    assert.equal(r1.period, 'Night Owl');

    // 5 Daytime (hour 11) + 5 Evening (hour 19) -> Daytime Builder wins
    const tieDayEvening = [
      ...Array.from({ length: 5 }, () => ({ created_at: '2026-12-02T11:00:00Z' })),
      ...Array.from({ length: 5 }, () => ({ created_at: '2026-12-02T19:00:00Z' })),
    ];
    const r2 = calculateActivityPattern(tieDayEvening, {
      getLocalHour: (d) => d.getUTCHours(),
      getLocalDay: (d) => d.getUTCDay(),
    });
    assert.equal(r2.period, 'Daytime Builder');
    assert.equal(r2.weekday, 'Wednesday');
  });
});

describe('score calculation', () => {
  it('returns 0 for empty accounts and caps at 1,000 for massive accounts', () => {
    const zero = calculateScore({
      totalStars: 0,
      followers: 0,
      nonForkRepoCount: 0,
      totalForks: 0,
      languageCount: 0,
    });
    assert.equal(zero.total, 0);

    const maxed = calculateScore({
      totalStars: 5_000_000,
      followers: 1_000_000,
      nonForkRepoCount: 2_000,
      totalForks: 500_000,
      languageCount: 25,
    });
    assert.equal(maxed.total, 1000);
    assert.equal(maxed.breakdown.length, 5);
  });

  it('matches the exact documented logarithmic formula', () => {
    const input = {
      totalStars: 1000,
      followers: 500,
      nonForkRepoCount: 40,
      totalForks: 200,
      languageCount: 6,
    };

    const expected = Math.round(
      (350 * Math.log10(1 + 1000)) / Math.log10(1 + 100_000) +
        (250 * Math.log10(1 + 500)) / Math.log10(1 + 100_000) +
        (150 * Math.log10(1 + 40)) / Math.log10(1 + 500) +
        (150 * Math.log10(1 + 200)) / Math.log10(1 + 50_000) +
        (100 * 6) / 10,
    );

    assert.equal(calculateScore(input).total, expected);
  });
});

describe('badges and developer titles', () => {
  it('awards badges strictly at thresholds and orders them by documented priority', () => {
    const result = calculateBadges({
      totalStars: 100,
      nonForkRepoCount: 50,
      followers: 1000,
      languageCount: 5,
      accountAgeYears: 10,
      activity: { hasEnoughData: true, period: 'Night Owl' },
    });

    assert.deepEqual(
      result.all.map((b) => b.name),
      [
        'Star Collector',
        'Community Favorite',
        'Polyglot',
        'Prolific Builder',
        'Veteran',
        'Night Owl',
      ],
    );
    assert.deepEqual(
      result.featured.map((b) => b.name),
      ['Star Collector', 'Community Favorite', 'Polyglot'],
    );

    const belowAll = calculateBadges({
      totalStars: 99,
      nonForkRepoCount: 49,
      followers: 999,
      languageCount: 4,
      accountAgeYears: 9,
      activity: { hasEnoughData: true, period: 'Early Bird' },
    });
    assert.equal(belowAll.all.length, 0);
  });

  it('computes exact account age across anniversary boundaries', () => {
    const now = new Date('2026-12-30T12:00:00Z');
    assert.equal(calculateAccountAgeYears('2016-12-30T00:00:00Z', now), 10);
    assert.equal(calculateAccountAgeYears('2016-12-31T00:00:00Z', now), 9);
  });

  it('selects developer title by strict priority order', () => {
    assert.equal(
      determineDeveloperTitle({ totalStars: 1000, followers: 9000, languageCount: 9, nonForkRepoCount: 150 }),
      'Open-Source Star Collector',
    );
    assert.equal(
      determineDeveloperTitle({ totalStars: 999, followers: 5000, languageCount: 9, nonForkRepoCount: 150 }),
      'Community Favorite',
    );
    assert.equal(
      determineDeveloperTitle({ totalStars: 50, followers: 100, languageCount: 6, nonForkRepoCount: 150 }),
      'Polyglot Explorer',
    );
    assert.equal(
      determineDeveloperTitle({ totalStars: 50, followers: 100, languageCount: 3, nonForkRepoCount: 100 }),
      'Prolific Builder',
    );
    assert.equal(
      determineDeveloperTitle({
        totalStars: 10,
        followers: 20,
        languageCount: 2,
        nonForkRepoCount: 5,
        topLanguage: 'JavaScript',
        activity: { hasEnoughData: true, period: 'Night Owl' },
      }),
      'Night-Owl JavaScript Builder',
    );
    assert.equal(
      determineDeveloperTitle({
        totalStars: 10,
        followers: 20,
        languageCount: 2,
        nonForkRepoCount: 5,
        topLanguage: 'Python',
        activity: { hasEnoughData: true, period: 'Early Bird' },
      }),
      'Early-Bird Python Crafter',
    );
    assert.equal(
      determineDeveloperTitle({
        totalStars: 10,
        followers: 20,
        languageCount: 1,
        nonForkRepoCount: 3,
        topLanguage: 'TypeScript',
        activity: { hasEnoughData: false, period: null },
      }),
      'TypeScript Builder',
    );
    assert.equal(
      determineDeveloperTitle({
        totalStars: 0,
        followers: 5,
        languageCount: 0,
        nonForkRepoCount: 1,
        topLanguage: null,
        activity: { hasEnoughData: true, period: 'Evening Builder' },
      }),
      'Evening Builder',
    );
    assert.equal(
      determineDeveloperTitle({
        totalStars: 0,
        followers: 0,
        languageCount: 0,
        nonForkRepoCount: 0,
        topLanguage: null,
        activity: { hasEnoughData: false, period: null },
      }),
      'Rising Builder',
    );
  });
});

describe('battle comparison', () => {
  it('determines overall winner and exact ties cleanly', () => {
    const alice = buildProfileMetrics(
      { login: 'alice', followers: 500, following: 10, public_repos: 20, public_gists: 2, created_at: '2020-01-01T00:00:00Z' },
      [
        { name: 'a1', fork: false, stargazers_count: 300, forks_count: 40, language: 'TypeScript', updated_at: '2026-01-01T00:00:00Z' },
        { name: 'a2', fork: false, stargazers_count: 100, forks_count: 10, language: 'Go', updated_at: '2026-01-01T00:00:00Z' },
      ],
      [],
    );

    const bob = buildProfileMetrics(
      { login: 'bob', followers: 50, following: 5, public_repos: 30, public_gists: 1, created_at: '2022-01-01T00:00:00Z' },
      [
        { name: 'b1', fork: false, stargazers_count: 20, forks_count: 5, language: 'Python', updated_at: '2026-01-01T00:00:00Z' },
      ],
      [],
    );

    const vs = compareProfiles(alice, bob);
    assert.equal(vs.overallWinner, 'a');
    assert.equal(vs.rows.length, 6);
    assert.equal(vs.rows.find((r) => r.key === 'publicRepos').winner, 'b');

    const tie = compareProfiles(alice, alice);
    assert.equal(tie.overallWinner, 'tie');
    assert.equal(tie.categoryWins.ties, 6);
  });
});

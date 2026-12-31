/**
 * Renders the Terminal Neofetch profile card, empty state, loading skeleton,
 * error terminal state, action buttons, and secondary insights below the fold.
 * All untrusted GitHub API text is inserted strictly via textContent.
 */

import { getAdaptiveAsciiDimensions, renderAsciiLines } from './ascii.js';
import {
  formatCompactNumber,
  formatExactNumber,
  formatLocalDateTime,
  formatRelativeTime,
  getLanguageColor,
  sanitizeHttpsUrl,
  truncateText,
} from './utils.js';

const SVG_NS = 'http://www.w3.org/2000/svg';

/**
 * Build crisp inline SVG icons with uniform 1.75px stroke weight (never emojis).
 * @param {'download'|'link'|'image'|'share'|'refresh'|'external'|'star'|'fork'|'award'|'clock'|'alert'|'check'|'trophy'|'chart'|'edit'} name
 * @returns {SVGSVGElement}
 */
export function createIcon(name) {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', '0 0 20 20');
  svg.setAttribute('width', '16');
  svg.setAttribute('height', '16');
  svg.setAttribute('fill', 'none');
  svg.setAttribute('stroke', 'currentColor');
  svg.setAttribute('stroke-width', '1.75');
  svg.setAttribute('stroke-linecap', 'round');
  svg.setAttribute('stroke-linejoin', 'round');
  svg.setAttribute('aria-hidden', 'true');
  svg.classList.add('ui-icon');

  const addPath = (d) => {
    const path = document.createElementNS(SVG_NS, 'path');
    path.setAttribute('d', d);
    svg.appendChild(path);
  };

  switch (name) {
    case 'download':
      addPath('M10 3v9.5');
      addPath('M6.5 9.5L10 13l3.5-3.5');
      addPath('M4 15.5h12');
      break;
    case 'link':
      addPath('M8.5 11.5l3-3');
      addPath('M7 13.5l-1.5 1.5a2.8 2.8 0 0 1-4-4L3 9.5');
      addPath('M13 6.5l1.5-1.5a2.8 2.8 0 0 1 4 4L17 10.5');
      break;
    case 'image':
      addPath('M3.5 4.5h13a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1h-13a1 1 0 0 1-1-1v-9a1 1 0 0 1 1-1z');
      addPath('M3.5 13.5l3.5-3.5 3 3 2.5-2.5 4 4');
      addPath('M7.5 8h.01');
      break;
    case 'share':
      addPath('M14 5a2 2 0 1 0 0-4 2 2 0 0 0 0 4z');
      addPath('M6 12a2 2 0 1 0 0-4 2 2 0 0 0 0 4z');
      addPath('M14 19a2 2 0 1 0 0-4 2 2 0 0 0 0 4z');
      addPath('M7.8 9l4.4-2.5');
      addPath('M7.8 11l4.4 2.5');
      break;
    case 'refresh':
      addPath('M16.5 10a6.5 6.5 0 1 1-1.9-4.6');
      addPath('M16.5 3.5v3.5H13');
      break;
    case 'external':
      addPath('M11 4h5v5');
      addPath('M16 4l-7 7');
      addPath('M14 12v3.5a1 1 0 0 1-1 1H4.5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1H8');
      break;
    case 'star':
      addPath('M10 2.8l2.2 4.5 5 .7-3.6 3.5.9 5-4.5-2.4-4.5 2.4.9-5L2.8 8l5-.7L10 2.8z');
      break;
    case 'fork':
      addPath('M6 5a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3z');
      addPath('M14 5a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3z');
      addPath('M10 18a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3z');
      addPath('M6 5v3a3 3 0 0 0 3 3h2a3 3 0 0 0 3-3V5');
      addPath('M10 11v4');
      break;
    case 'award':
      addPath('M10 12.5a4.5 4.5 0 1 0 0-9 4.5 4.5 0 0 0 0 9z');
      addPath('M7.5 11.8L6.5 17.5 10 15.8l3.5 1.7-1-5.7');
      break;
    case 'clock':
      addPath('M10 17a7 7 0 1 0 0-14 7 7 0 0 0 0 14z');
      addPath('M10 6v4l2.8 1.6');
      break;
    case 'alert':
      addPath('M10 3L2.5 16.5h15L10 3z');
      addPath('M10 8.2v3.8');
      addPath('M10 14.4h.01');
      break;
    case 'check':
      addPath('M4.5 10.5L8.2 14.2 15.5 6.5');
      break;
    case 'trophy':
      addPath('M6 3.5h8v4.2a4 4 0 0 1-8 0V3.5z');
      addPath('M6 5H3.5v1.8A2.5 2.5 0 0 0 6 9.3');
      addPath('M14 5h2.5v1.8A2.5 2.5 0 0 1 14 9.3');
      addPath('M10 11.7v4.3');
      addPath('M6.8 16.5h6.4');
      break;
    case 'chart':
      addPath('M4 16.5h12');
      addPath('M6.5 16.5V11');
      addPath('M10 16.5V6.5');
      addPath('M13.5 16.5V9');
      break;
    case 'edit':
      addPath('M13.8 3.7l2.5 2.5L7 15.5H4.5V13l9.3-9.3z');
      break;
    case 'battle':
      addPath('M4 6.5h12');
      addPath('M12.5 3.5L16 6.5l-3.5 3');
      addPath('M16 13.5H4');
      addPath('M7.5 10.5L4 13.5l3.5 3');
      break;
    default:
      addPath('M10 10h.01');
  }

  return svg;
}

/**
 * Helper to create a DOM element safely with optional class and textContent.
 */
export function el(tag, className = '', text = '') {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined && text !== null && text !== '') {
    node.textContent = String(text);
  }
  return node;
}

/**
 * Build the reusable terminal window chrome (three dots + centered monospace title).
 */
export function createTerminalTopBar(titleText, rightNode = null) {
  const bar = el('div', 'terminal-bar');
  const dots = el('div', 'terminal-dots');
  dots.setAttribute('aria-hidden', 'true');
  dots.append(
    el('span', 'dot dot-vermillion'),
    el('span', 'dot dot-gold'),
    el('span', 'dot dot-matcha'),
  );

  const title = el('span', 'terminal-title', titleText);
  const rightSlot = el('div', 'terminal-bar-right');
  if (rightNode) rightSlot.appendChild(rightNode);

  bar.append(dots, title, rightSlot);
  return bar;
}

const WEEKDAY_SHORT = Object.freeze({
  Sunday: 'Sun',
  Monday: 'Mon',
  Tuesday: 'Tue',
  Wednesday: 'Wed',
  Thursday: 'Thu',
  Friday: 'Fri',
  Saturday: 'Sat',
});

/**
 * Build a clean, purely static terminal report summary footer:
 * an inset titled hairline rule ("── REPORT SUMMARY ──────") followed by
 * aligned read-only key/value metadata columns (zero colored blocks, zero input cues).
 * @param {string} sectionLabel
 * @param {Array<{ label: string, value: string, title?: string, className?: string, dataset?: Record<string, string> }>} entries
 */
export function createTerminalReportFooter(sectionLabel, entries = []) {
  const footer = el('footer', 'terminal-report-footer');
  footer.setAttribute('aria-label', sectionLabel);

  // Subtle terminal-style titled section rule (printed report separator, never an input bar)
  const rule = el('div', 'report-rule');
  rule.setAttribute('aria-hidden', 'true');
  rule.append(
    el('span', 'report-rule-ticks', '──'),
    el('span', 'report-rule-title', sectionLabel),
    el('span', 'report-rule-line'),
  );

  const grid = el('dl', `report-summary-grid report-cols-${Math.min(4, Math.max(1, entries.length))}`);
  for (const entry of entries) {
    const item = el('div', 'report-summary-item');
    item.appendChild(el('dt', 'report-summary-key', entry.label));
    const dd = el(
      'dd',
      `report-summary-val${entry.className ? ` ${entry.className}` : ''}`,
      entry.value,
    );
    if (entry.title) dd.title = entry.title;
    if (entry.dataset) {
      for (const [k, v] of Object.entries(entry.dataset)) {
        dd.dataset[k] = v;
      }
    }
    item.appendChild(dd);
    grid.appendChild(item);
  }

  footer.append(rule, grid);
  return footer;
}

/**
 * Format meaningful, non-redundant real profile summary items for the terminal report footer.
 * @param {object} profile
 */
function buildProfileSummaryEntries(profile) {
  const tenureVal = profile.joinedYear
    ? profile.accountAgeYears === 0
      ? '<1 yr on GitHub'
      : `${profile.accountAgeYears} ${profile.accountAgeYears === 1 ? 'yr' : 'yrs'} on GitHub`
    : 'Public profile';
  const tenureTitle = profile.joinedYear
    ? `GitHub member since ${profile.joinedYear}`
    : 'GitHub public account';

  const nonFork = profile.stats.nonForkRepoCount || 0;
  const langCount = profile.languages.totalLanguages || 0;
  const langWord = langCount === 1 ? 'lang' : 'langs';
  let originalVal;
  if (profile.meta?.reposCapped) {
    originalVal = langCount > 0 ? `1,000+ · ${langCount} ${langWord}` : '1,000+ sampled';
  } else if (nonFork === 0) {
    originalVal = '0 non-fork repos';
  } else if (langCount === 0) {
    originalVal = `${formatCompactNumber(nonFork)} non-fork`;
  } else {
    originalVal = `${formatCompactNumber(nonFork)} repos · ${langCount} ${langWord}`;
  }
  const originalTitle = profile.meta?.reposCapped
    ? `First 1,000 owned public repositories sampled across ${langCount} primary languages`
    : `${formatExactNumber(nonFork)} owned non-fork ${nonFork === 1 ? 'repository' : 'repositories'} across ${langCount} primary ${langCount === 1 ? 'language' : 'languages'}`;

  let thirdEntry;
  if (profile.activity?.hasEnoughData && profile.activity.period) {
    const shortDay = WEEKDAY_SHORT[profile.activity.weekday] || profile.activity.weekday || '';
    thirdEntry = {
      label: 'RHYTHM',
      value: shortDay ? `${profile.activity.period} · ${shortDay}` : profile.activity.period,
      title: `Most active: ${profile.activity.period} on ${profile.activity.weekday} (based on ${profile.activity.eventCount} recent public events)`,
    };
  } else {
    const earned = profile.badges?.all?.length || 0;
    thirdEntry = {
      label: 'MILESTONES',
      value: earned > 0 ? `${earned} of 6 earned` : 'None unlocked yet',
      title: `${earned} of 6 deterministic GitCard achievement badges earned from public stats`,
    };
  }

  const fetchedTime = profile.meta?.fetchedAt || Date.now();
  const fromCache = Boolean(profile.meta?.fromCache);

  return [
    { label: 'TENURE', value: tenureVal, title: tenureTitle },
    { label: 'ORIGINAL', value: originalVal, title: originalTitle },
    thirdEntry,
    {
      label: 'SYNCED',
      value: `${formatRelativeTime(fetchedTime)}${fromCache ? ' (cached)' : ''}`,
      title: `Fetched ${formatLocalDateTime(fetchedTime)} via public GitHub REST API`,
      className: 'freshness-text',
      dataset: {
        fetchedAt: String(fetchedTime),
        fromCache: fromCache ? 'true' : 'false',
      },
    },
  ];
}

/**
 * Render the calm initial empty state (no API call, no invented stats).
 */
export function renderEmptyState(container) {
  container.replaceChildren();

  const card = el('article', 'terminal-card terminal-empty');
  card.appendChild(createTerminalTopBar('gitcard@github'));

  const body = el('div', 'terminal-empty-body');

  const cmdLine = el('p', 'empty-command');
  cmdLine.append(
    el('span', 'prompt-dollar', '$ '),
    el('span', 'empty-cmd-text', 'gitcard --help'),
  );

  const intro = el(
    'p',
    'empty-copy',
    'Generate a shareable terminal developer card using the username field above or pick an example profile.',
  );

  const list = el('ul', 'empty-bullets');
  const bullets = [
    ['Real data only', 'Stars, forks, languages, and recent activity from the public GitHub REST API.'],
    ['Zero credentials', 'No tokens, no login, no cookies, and no tracking scripts.'],
    ['Ready to share', 'Export a crisp 1080x1350 PNG card or compare two developers in Battle mode.'],
  ];

  for (const [label, desc] of bullets) {
    const li = el('li', 'empty-bullet');
    li.append(el('span', 'empty-key', `${label}: `), el('span', 'empty-val', desc));
    list.appendChild(li);
  }

  body.append(cmdLine, intro, list);

  const footer = createTerminalReportFooter('SYSTEM SPEC', [
    { label: 'SOURCE', value: 'Public GitHub REST' },
    { label: 'PRIVACY', value: 'No tokens · No tracking' },
    { label: 'EXPORT', value: '1080×1350 PNG' },
  ]);

  card.append(body, footer);
  container.appendChild(card);
}

/**
 * Render a layout-stable loading skeleton matching the loaded terminal card.
 */
export function renderSkeletonCard(container, username = '') {
  container.replaceChildren();

  const card = el('article', 'terminal-card terminal-skeleton');
  card.setAttribute('aria-busy', 'true');
  card.setAttribute('aria-label', `Loading GitHub profile for ${username || 'developer'}`);

  card.appendChild(createTerminalTopBar(`${username || 'fetching'}@github`));

  const body = el('div', 'terminal-body');

  const asciiCol = el('div', 'ascii-col');
  asciiCol.appendChild(el('div', 'skeleton-block skeleton-ascii'));
  const infoCol = el('div', 'terminal-info');

  infoCol.append(
    el('div', 'skeleton-block skeleton-line-lg'),
    el('div', 'skeleton-block skeleton-line-md'),
    el('div', 'skeleton-block skeleton-line-sm'),
  );

  const grid = el('div', 'stat-grid');
  for (let i = 0; i < 6; i += 1) {
    grid.appendChild(el('div', 'skeleton-block skeleton-stat'));
  }
  infoCol.appendChild(grid);
  infoCol.appendChild(el('div', 'skeleton-block skeleton-line-md'));

  body.append(asciiCol, infoCol);

  const langBlock = el('div', 'terminal-languages');
  langBlock.append(
    el('div', 'skeleton-block skeleton-line-sm'),
    el('div', 'skeleton-block skeleton-bar'),
  );

  const footer = createTerminalReportFooter('FETCHING REPORT', [
    { label: 'TARGET', value: `@${username || 'profile'}` },
    { label: 'ENDPOINT', value: 'api.github.com' },
    { label: 'STATUS', value: 'Loading public data…' },
  ]);

  card.append(body, langBlock, footer);
  container.appendChild(card);
}

/**
 * Render a clear, helpful error terminal state with contextual recovery actions and zero fake stats.
 */
export function renderErrorCard(
  container,
  { title, message, hint, onRetry, onEditUsername, onSelectExample },
) {
  container.replaceChildren();

  const card = el('article', 'terminal-card terminal-error');
  card.setAttribute('role', 'alert');
  card.appendChild(createTerminalTopBar('error@github'));

  const body = el('div', 'terminal-error-body');
  const heading = el('div', 'error-heading');
  heading.append(createIcon('alert'), el('h2', 'error-title', title || 'Unable to load profile'));

  const msgEl = el('p', 'error-message', message);
  body.append(heading, msgEl);

  if (hint) {
    body.appendChild(el('p', 'error-hint', hint));
  }

  const actionsRow = el('div', 'error-actions');
  if (typeof onEditUsername === 'function') {
    const editBtn = el('button', 'btn btn-primary btn-sm');
    editBtn.type = 'button';
    editBtn.append(createIcon('edit'), el('span', '', 'Edit username'));
    editBtn.addEventListener('click', onEditUsername);
    actionsRow.appendChild(editBtn);
  }
  if (typeof onRetry === 'function') {
    const retryBtn = el('button', 'btn btn-secondary btn-sm');
    retryBtn.type = 'button';
    retryBtn.append(createIcon('refresh'), el('span', '', 'Try again'));
    retryBtn.addEventListener('click', onRetry);
    actionsRow.appendChild(retryBtn);
  }
  if (typeof onSelectExample === 'function') {
    for (const sample of ['octocat', 'torvalds']) {
      const exBtn = el('button', 'chip');
      exBtn.type = 'button';
      exBtn.textContent = `Try @${sample}`;
      exBtn.addEventListener('click', () => onSelectExample(sample));
      actionsRow.appendChild(exBtn);
    }
  }
  if (actionsRow.childElementCount > 0) {
    body.appendChild(actionsRow);
  }

  card.appendChild(body);
  container.appendChild(card);
}

/**
 * Render the loaded Terminal Neofetch profile card.
 */
export function renderProfileCard(
  container,
  profile,
  portrait,
  { isLightTheme = false, animate = true } = {},
) {
  container.replaceChildren();

  // Optional stale-cache banner when a refresh hit the GitHub rate limit
  if (profile.meta?.isStaleFallback && profile.meta.staleNotice) {
    const notice = el('div', 'stale-banner');
    notice.setAttribute('role', 'status');
    notice.append(createIcon('alert'), el('span', '', profile.meta.staleNotice));
    container.appendChild(notice);
  }

  const card = el('article', animate ? 'terminal-card is-revealing' : 'terminal-card');
  card.dataset.username = profile.login;

  // Clicking or pressing a key immediately skips the short reveal animation
  if (animate) {
    let revealTimer = null;
    const skipReveal = () => {
      if (revealTimer) {
        clearTimeout(revealTimer);
        revealTimer = null;
      }
      card.classList.remove('is-revealing');
    };
    card.addEventListener('click', skipReveal, { once: true });
    card.addEventListener('keydown', skipReveal, { once: true });
    revealTimer = setTimeout(skipReveal, 900);
  }

  // Top bar link to GitHub profile
  let profileLinkNode = null;
  const safeProfileUrl = sanitizeHttpsUrl(profile.profileUrl);
  if (safeProfileUrl) {
    profileLinkNode = el('a', 'terminal-ext-link');
    profileLinkNode.href = safeProfileUrl;
    profileLinkNode.target = '_blank';
    profileLinkNode.rel = 'noopener noreferrer';
    profileLinkNode.setAttribute('aria-label', `Open ${profile.login} on GitHub`);
    profileLinkNode.append(el('span', 'terminal-ext-label', 'GitHub'), createIcon('external'));
  }

  card.appendChild(createTerminalTopBar(`${profile.login}@github`, profileLinkNode));

  const body = el('div', 'terminal-body');

  // Left: Dynamic viewport-adaptive ASCII portrait sampled from GitHub avatar (or ASCII initials fallback)
  const asciiWrap = el('div', 'ascii-col');
  const asciiPre = el('pre', 'ascii-art');
  const dims = getAdaptiveAsciiDimensions(
    typeof window !== 'undefined' ? window.innerWidth : 1280,
    { compact: false },
  );
  asciiPre.dataset.asciiCols = String(dims.cols);
  asciiPre.dataset.asciiRows = String(dims.rows);
  asciiPre.setAttribute('role', 'img');
  asciiPre.setAttribute(
    'aria-label',
    portrait?.source === 'avatar'
      ? `ASCII art portrait of ${profile.name} (${profile.login})`
      : `ASCII monogram for ${profile.name} (${profile.login})`,
  );
  asciiPre.textContent = renderAsciiLines(portrait, {
    isLightTheme,
    cols: dims.cols,
    rows: dims.rows,
  }).join('\n');
  asciiWrap.appendChild(asciiPre);

  // Right: Identity, exact 6 stats, vermillion score, top repo, and up to 3 featured badges
  const infoCol = el('div', 'terminal-info');

  const idBlock = el('div', 'identity-block term-line term-line-1');
  const nameRow = el('div', 'name-row');
  const displayName = el('h2', 'profile-name', truncateText(profile.name, 42));
  if (profile.name.length > 42) displayName.title = profile.name;
  const handle = el('span', 'profile-handle', `@${profile.login}`);
  nameRow.append(displayName, handle);

  const titleLine = el('p', 'profile-title', profile.title);
  idBlock.append(nameRow, titleLine);

  if (profile.bio) {
    const bioEl = el('p', 'profile-bio', truncateText(profile.bio, 140));
    bioEl.title = profile.bio;
    idBlock.appendChild(bioEl);
  }

  // Joined year + optional location & company
  const metaParts = [];
  if (profile.joinedYear) metaParts.push(`Joined ${profile.joinedYear}`);
  if (profile.location) metaParts.push(truncateText(profile.location, 28));
  if (profile.company) metaParts.push(truncateText(profile.company, 28));

  if (metaParts.length > 0) {
    const metaEl = el('p', 'profile-meta', metaParts.join(' · '));
    const fullMeta = [
      profile.joinedYear ? `Joined ${profile.joinedYear}` : null,
      profile.location,
      profile.company,
    ]
      .filter(Boolean)
      .join(' · ');
    metaEl.title = fullMeta;
    idBlock.appendChild(metaEl);
  }

  infoCol.appendChild(idBlock);

  // Exact six card statistics
  const statGrid = el('dl', 'stat-grid term-line term-line-2');
  const statItems = [
    ['Followers', profile.stats.followers, 'GitHub followers'],
    ['Following', profile.stats.following, 'GitHub accounts followed'],
    ['Public repos', profile.stats.publicRepos, 'All public repositories on profile'],
    ['Total stars', profile.stats.totalStars, 'Owned non-fork repositories only'],
    ['Forks received', profile.stats.totalForks, 'Owned non-fork repositories only'],
    ['Public gists', profile.stats.publicGists, 'Public gists on profile'],
  ];

  for (const [label, value, scopeHint] of statItems) {
    const item = el('div', 'stat-item');
    const dt = el('dt', 'stat-label', label);
    const dd = el('dd', 'stat-value', formatCompactNumber(value));
    const exact = formatExactNumber(value);
    dd.title = `${label}: ${exact} (${scopeHint})`;
    dd.setAttribute('aria-label', `${label}: ${exact}`);
    item.append(dt, dd);
    statGrid.appendChild(item);
  }
  infoCol.appendChild(statGrid);

  if (profile.meta?.reposCapped) {
    infoCol.appendChild(
      el(
        'p',
        'stats-sample-note term-line term-line-2',
        '* Stars, forks received, top repo, and languages are based on the first 1,000 owned public repositories returned by the API.',
      ),
    );
  }

  // Vermillion Score line
  const scoreRow = el('div', 'score-line term-line term-line-3');
  const scoreLeft = el('div', 'score-kv');
  scoreLeft.append(
    el('span', 'stat-label', 'Score'),
    el('span', 'score-value', `${profile.score.total}`),
    el('span', 'score-max', '/ 1,000'),
  );
  const scoreJump = el('a', 'score-explain-link', 'How it works');
  scoreJump.href = '#score-formula-details';
  scoreJump.addEventListener('click', () => {
    const details = document.querySelector('#score-formula-details .formula-details');
    if (details) details.open = true;
  });
  scoreRow.append(scoreLeft, scoreJump);
  infoCol.appendChild(scoreRow);

  // Top repository compact line
  const repoRow = el('div', 'top-repo-line term-line term-line-4');
  repoRow.appendChild(el('span', 'stat-label', 'Top repo'));

  if (profile.topRepo) {
    const repoDetail = el('div', 'top-repo-detail');
    const safeRepoUrl = sanitizeHttpsUrl(profile.topRepo.url);
    const repoLabel = truncateText(profile.topRepo.name, 28);
    if (safeRepoUrl) {
      const link = el('a', 'top-repo-link', repoLabel);
      link.href = safeRepoUrl;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      link.title = profile.topRepo.name;
      repoDetail.appendChild(link);
    } else {
      repoDetail.appendChild(el('span', 'top-repo-name', repoLabel));
    }

    const starSpan = el('span', 'repo-star-chip');
    starSpan.title = `${formatExactNumber(profile.topRepo.stars)} stars`;
    starSpan.append(createIcon('star'), el('span', '', formatCompactNumber(profile.topRepo.stars)));
    repoDetail.appendChild(starSpan);
    repoRow.appendChild(repoDetail);
  } else {
    repoRow.appendChild(el('span', 'muted-value', 'No owned non-fork repositories yet'));
  }
  infoCol.appendChild(repoRow);

  // Featured achievement badges (max 3 on card per Simplicity Rule)
  if (profile.badges.featured.length > 0) {
    const badgeList = el('ul', 'badge-list term-line term-line-5');
    badgeList.setAttribute('aria-label', 'Featured achievement badges');
    for (const badge of profile.badges.featured) {
      const li = el('li', 'badge-tag', badge.name);
      li.title = badge.description;
      badgeList.appendChild(li);
    }
    infoCol.appendChild(badgeList);
  }

  body.append(asciiWrap, infoCol);

  // Segmented language bar inside terminal
  const langSection = el('div', 'terminal-languages term-line term-line-6');
  const langHead = el('div', 'lang-header');
  langHead.appendChild(el('span', 'lang-heading', 'Repositories by primary language'));
  if (profile.meta?.reposCapped) {
    langHead.appendChild(
      el('span', 'sample-note', 'Based on first 1,000 owned public repos'),
    );
  }
  langSection.appendChild(langHead);

  if (profile.languages.breakdown.length > 0) {
    const bar = el('div', 'lang-bar');
    bar.setAttribute('role', 'img');
    bar.setAttribute(
      'aria-label',
      `Repositories by primary language: ${profile.languages.breakdown
        .map((item) => `${item.name} ${item.percentage}%`)
        .join(', ')}`,
    );

    for (const item of profile.languages.breakdown) {
      const seg = el('span', 'lang-segment');
      seg.style.width = `${Math.max(item.percentage, 1.5)}%`;
      seg.style.backgroundColor = item.color;
      seg.title = `${item.name}: ${item.count} ${item.count === 1 ? 'repo' : 'repos'} (${item.percentage}%)`;
      bar.appendChild(seg);
    }
    langSection.appendChild(bar);

    const legend = el('ul', 'lang-legend');
    for (const item of profile.languages.breakdown) {
      const li = el('li', 'lang-legend-item');
      const swatch = el('span', 'lang-swatch');
      swatch.style.backgroundColor = item.color;
      swatch.setAttribute('aria-hidden', 'true');
      const nameSpan = el('span', 'lang-name', item.name);
      const pctSpan = el('span', 'lang-pct', `${item.percentage}%`);
      li.title = `${item.count} non-fork ${item.count === 1 ? 'repository' : 'repositories'}`;
      li.append(swatch, nameSpan, pctSpan);
      legend.appendChild(li);
    }
    langSection.appendChild(legend);
  } else {
    langSection.appendChild(
      el('p', 'muted-value', 'No primary language data in owned non-fork repositories.'),
    );
  }

  // Static terminal report summary footer (meaningful real profile telemetry; zero color blocks or input cues)
  const footer = createTerminalReportFooter('REPORT SUMMARY', buildProfileSummaryEntries(profile));

  card.append(body, langSection, footer);
  container.appendChild(card);
}

/**
 * Render primary actions bar directly beneath the focal terminal card.
 */
export function renderCardActions(
  container,
  {
    onDownloadPng,
    onCopyLink,
    onCopyImage,
    onNativeShare,
    onBattle,
    onRefresh,
    canCopyImage,
    canShare,
  },
) {
  container.replaceChildren();
  container.hidden = false;

  const downloadBtn = el('button', 'btn btn-primary action-primary');
  downloadBtn.type = 'button';
  downloadBtn.id = 'action-download-png';
  downloadBtn.append(createIcon('download'), el('span', '', 'Download PNG'));
  downloadBtn.addEventListener('click', onDownloadPng);

  const copyLinkBtn = el('button', 'btn btn-secondary');
  copyLinkBtn.type = 'button';
  copyLinkBtn.id = 'action-copy-link';
  copyLinkBtn.setAttribute('aria-label', 'Copy shareable profile link');
  copyLinkBtn.append(createIcon('link'), el('span', '', 'Copy link'));
  copyLinkBtn.addEventListener('click', onCopyLink);

  container.append(downloadBtn, copyLinkBtn);

  if (canCopyImage) {
    const copyImgBtn = el('button', 'btn btn-secondary');
    copyImgBtn.type = 'button';
    copyImgBtn.id = 'action-copy-image';
    copyImgBtn.setAttribute('aria-label', 'Copy card PNG image to clipboard');
    copyImgBtn.append(createIcon('image'), el('span', '', 'Copy image'));
    copyImgBtn.addEventListener('click', onCopyImage);
    container.appendChild(copyImgBtn);
  }

  if (canShare) {
    const shareBtn = el('button', 'btn btn-secondary');
    shareBtn.type = 'button';
    shareBtn.id = 'action-native-share';
    shareBtn.setAttribute('aria-label', 'Share this GitCard');
    shareBtn.append(createIcon('share'), el('span', '', 'Share'));
    shareBtn.addEventListener('click', onNativeShare);
    container.appendChild(shareBtn);
  }

  if (typeof onBattle === 'function') {
    const battleBtn = el('button', 'btn btn-secondary');
    battleBtn.type = 'button';
    battleBtn.id = 'action-battle';
    battleBtn.setAttribute('aria-label', 'Compare this developer in Battle mode');
    battleBtn.append(createIcon('battle'), el('span', '', 'Battle'));
    battleBtn.addEventListener('click', onBattle);
    container.appendChild(battleBtn);
  }

  const refreshBtn = el('button', 'btn btn-secondary');
  refreshBtn.type = 'button';
  refreshBtn.id = 'action-refresh';
  refreshBtn.setAttribute('aria-label', 'Refresh GitHub profile data');
  refreshBtn.append(createIcon('refresh'), el('span', '', 'Refresh'));
  refreshBtn.addEventListener('click', onRefresh);
  container.appendChild(refreshBtn);
}

/**
 * Render the calm secondary Insights & Score Breakdown section below the fold.
 */
export function renderInsightsSection(container, profile) {
  container.replaceChildren();
  container.hidden = false;

  const heading = el('h2', 'section-heading', 'Profile insights');
  container.appendChild(heading);

  if (profile.meta?.reposCapped) {
    const capBanner = el('p', 'cap-notice');
    capBanner.append(
      createIcon('alert'),
      el(
        'span',
        '',
        'This account has more than 1,000 owned public repositories. Total stars, forks received, top repository, and primary language counts are calculated from the first 1,000 repositories returned by the GitHub API.',
      ),
    );
    container.appendChild(capBanner);
  }

  const grid = el('div', 'insights-grid');

  /* --- 1. Score breakdown + How the score works --- */
  const scoreCard = el('article', 'insight-panel');
  scoreCard.id = 'score-formula-details';
  const scoreHead = el('div', 'insight-head-row');
  scoreHead.append(createIcon('chart'), el('h3', 'insight-title', 'Score breakdown'));
  scoreCard.appendChild(scoreHead);

  const scoreLead = el(
    'p',
    'insight-subtitle',
    `Overall score: ${profile.score.total} / 1,000 — a playful comparison score, not an official GitHub ranking.`,
  );
  scoreCard.appendChild(scoreLead);

  const breakdownList = el('ul', 'score-breakdown-list');
  for (const part of profile.score.breakdown) {
    const li = el('li', 'score-part');
    const rowTop = el('div', 'score-part-head');
    rowTop.append(
      el('span', 'score-part-label', part.label),
      el('span', 'score-part-pts', `${part.points} / ${part.max}`),
    );
    const track = el('div', 'score-track');
    const fill = el('div', 'score-fill');
    const pct = Math.min(100, Math.max(0, (part.points / part.max) * 100));
    fill.style.width = `${pct}%`;
    track.appendChild(fill);
    li.append(rowTop, track);
    breakdownList.appendChild(li);
  }
  scoreCard.appendChild(breakdownList);

  const formulaDetails = el('details', 'formula-details');
  formulaDetails.appendChild(el('summary', 'formula-summary', 'How the score works'));
  const formulaList = el('ul', 'formula-list');
  const rules = [
    'Stars (up to 350): 350 × log10(1 + stars) / log10(1 + 100,000), owned non-fork repos only.',
    'Followers (up to 250): 250 × log10(1 + followers) / log10(1 + 100,000).',
    'Non-fork repositories (up to 150): 150 × log10(1 + nonForkRepos) / log10(1 + 500).',
    'Forks received (up to 150): 150 × log10(1 + forks) / log10(1 + 50,000), owned non-fork repos only.',
    'Language diversity (up to 100): 100 × min(distinctLanguages, 10) / 10.',
  ];
  for (const rule of rules) {
    formulaList.appendChild(el('li', '', rule));
  }
  formulaDetails.appendChild(formulaList);
  scoreCard.appendChild(formulaDetails);

  /* --- 2. Recent Public Activity --- */
  const activityCard = el('article', 'insight-panel');
  const actHead = el('div', 'insight-head-row');
  actHead.append(createIcon('clock'), el('h3', 'insight-title', 'Recent activity pattern'));
  activityCard.appendChild(actHead);

  if (profile.activity.hasEnoughData) {
    const actGrid = el('dl', 'mini-kv-grid');
    const p1 = el('div', 'mini-kv');
    p1.append(el('dt', 'mini-k', 'Most active period'), el('dd', 'mini-v', profile.activity.period));
    const p2 = el('div', 'mini-kv');
    p2.append(el('dt', 'mini-k', 'Most active weekday'), el('dd', 'mini-v', profile.activity.weekday));
    actGrid.append(p1, p2);
    activityCard.appendChild(actGrid);

    activityCard.appendChild(
      el(
        'p',
        'insight-footnote',
        `Based on recent public activity (${profile.activity.eventCount} public events converted to your local time). Public event history is limited, so GitCard never claims a contribution streak.`,
      ),
    );
  } else {
    activityCard.appendChild(el('p', 'insight-empty', 'Not enough recent public activity'));
    activityCard.appendChild(
      el(
        'p',
        'insight-footnote',
        `Found ${profile.activity.eventCount} recent public ${profile.activity.eventCount === 1 ? 'event' : 'events'} (at least 10 required to identify a local-time pattern). Based on recent public activity only.`,
      ),
    );
  }

  /* --- 3. Top Repository Detail --- */
  const repoCard = el('article', 'insight-panel');
  const repoHead = el('div', 'insight-head-row');
  repoHead.append(createIcon('star'), el('h3', 'insight-title', 'Most popular repository'));
  repoCard.appendChild(repoHead);

  if (profile.topRepo) {
    const safeUrl = sanitizeHttpsUrl(profile.topRepo.url);
    if (safeUrl) {
      const link = el('a', 'insight-repo-link', profile.topRepo.fullName || profile.topRepo.name);
      link.href = safeUrl;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      repoCard.appendChild(link);
    } else {
      repoCard.appendChild(el('p', 'insight-repo-name', profile.topRepo.name));
    }

    if (profile.topRepo.description) {
      const desc = el('p', 'insight-repo-desc', truncateText(profile.topRepo.description, 180));
      desc.title = profile.topRepo.description;
      repoCard.appendChild(desc);
    }

    const repoStats = el('div', 'insight-repo-stats');
    const s1 = el('span', 'repo-metric');
    s1.append(createIcon('star'), el('span', '', `${formatCompactNumber(profile.topRepo.stars)} stars`));
    s1.title = `${formatExactNumber(profile.topRepo.stars)} stars`;

    const s2 = el('span', 'repo-metric');
    s2.append(createIcon('fork'), el('span', '', `${formatCompactNumber(profile.topRepo.forks)} forks`));
    s2.title = `${formatExactNumber(profile.topRepo.forks)} forks`;

    repoStats.append(s1, s2);
    if (profile.topRepo.language) {
      const langMetric = el('span', 'repo-metric');
      const sw = el('span', 'lang-swatch');
      sw.style.backgroundColor = getLanguageColor(profile.topRepo.language);
      sw.setAttribute('aria-hidden', 'true');
      langMetric.append(sw, el('span', '', profile.topRepo.language));
      repoStats.appendChild(langMetric);
    }
    repoCard.appendChild(repoStats);
    repoCard.appendChild(
      el(
        'p',
        'insight-footnote',
        'Selected from owned non-fork repositories by stars, breaking ties by forks then latest update.',
      ),
    );
  } else {
    repoCard.appendChild(el('p', 'insight-empty', 'No owned non-fork public repositories found.'));
  }

  /* --- 4. All Achievement Badges --- */
  const badgesCard = el('article', 'insight-panel');
  const badgeHead = el('div', 'insight-head-row');
  badgeHead.append(createIcon('award'), el('h3', 'insight-title', 'Achievement badges'));
  badgesCard.appendChild(badgeHead);

  if (profile.badges.all.length > 0) {
    const ul = el('ul', 'insight-badge-list');
    for (const badge of profile.badges.all) {
      const li = el('li', 'insight-badge-item');
      li.append(
        el('span', 'badge-tag', badge.name),
        el('span', 'insight-badge-desc', badge.description),
      );
      ul.appendChild(li);
    }
    badgesCard.appendChild(ul);
  } else {
    badgesCard.appendChild(
      el(
        'p',
        'insight-empty',
        'No milestone badges unlocked yet. Badges are awarded strictly when public GitHub stats reach each threshold.',
      ),
    );
  }

  grid.append(scoreCard, activityCard, repoCard, badgesCard);
  container.appendChild(grid);
}

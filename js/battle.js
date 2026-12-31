/**
 * Renders Battle mode: empty state, loading skeletons, partial-failure handling,
 * facing Terminal Neofetch cards with a vermillion VS circle, respectful winner
 * announcement, and a 6-row comparison table without relying on color alone.
 */

import { renderAsciiLines } from './ascii.js';
import { createIcon, createTerminalTopBar, el } from './card.js';
import {
  formatCompactNumber,
  formatExactNumber,
  sanitizeHttpsUrl,
  truncateText,
} from './utils.js';

/**
 * Render the initial Battle mode empty state.
 */
export function renderBattleEmptyState(container) {
  container.replaceChildren();

  const card = el('article', 'terminal-card terminal-empty');
  card.appendChild(createTerminalTopBar('battle@github'));

  const body = el('div', 'terminal-empty-body');
  const cmd = el('p', 'empty-command');
  cmd.append(
    el('span', 'prompt-dollar', '$ '),
    el('span', 'empty-cmd-text', 'gitcard --battle user1 user2'),
  );
  const copy = el(
    'p',
    'empty-copy',
    'Enter two different public GitHub usernames above or pick a sample matchup to compare profiles side by side.',
  );

  const list = el('ul', 'empty-bullets');
  const bullets = [
    ['6 categories', 'Overall score, total stars, followers, public repos, forks received, and primary languages.'],
    ['Fair & transparent', 'Owned non-fork repositories only, with clear category leaders and tie handling.'],
    ['Shareable links', 'Every completed matchup generates a direct ?battle=userA,userB URL.'],
  ];
  for (const [label, desc] of bullets) {
    const li = el('li', 'empty-bullet');
    li.append(el('span', 'empty-key', `${label}: `), el('span', 'empty-val', desc));
    list.appendChild(li);
  }
  body.append(cmd, copy, list);

  const footer = el('footer', 'terminal-statusline');
  const statusLeft = el('div', 'statusline-meta');
  const statusDot = el('span', 'status-dot is-idle');
  statusDot.setAttribute('aria-hidden', 'true');
  const sep = el('span', 'statusline-sep', '·');
  sep.setAttribute('aria-hidden', 'true');
  statusLeft.append(
    statusDot,
    el('span', 'statusline-tag', 'STANDBY'),
    sep,
    el('span', 'statusline-detail', 'Enter two usernames above'),
  );
  const statusRight = el('span', 'statusline-source', 'Public GitHub REST API');
  footer.append(statusLeft, statusRight);

  card.append(body, footer);
  container.appendChild(card);
}

/**
 * Render side-by-side skeleton terminal cards while both profiles load.
 */
export function renderBattleLoading(container, userA, userB) {
  container.replaceChildren();

  const arena = el('div', 'battle-arena');
  arena.setAttribute('aria-busy', 'true');
  arena.setAttribute('aria-label', `Loading battle between ${userA} and ${userB}`);

  const buildSkeleton = (label) => {
    const card = el('article', 'terminal-card battle-card terminal-skeleton');
    card.appendChild(createTerminalTopBar(`${label}@github`));
    const body = el('div', 'battle-card-body');
    body.append(
      el('div', 'skeleton-block skeleton-ascii-sm'),
      el('div', 'skeleton-block skeleton-line-lg'),
      el('div', 'skeleton-block skeleton-line-md'),
      el('div', 'skeleton-block skeleton-stat'),
    );
    card.appendChild(body);
    return card;
  };

  const vsBadge = el('div', 'vs-circle', 'VS');
  vsBadge.setAttribute('aria-hidden', 'true');

  arena.append(buildSkeleton(userA), vsBadge, buildSkeleton(userB));
  container.appendChild(arena);
}

function renderCompactBattleCard(profile, portrait, { isLightTheme, statusLabel, isWinner, isTie }) {
  const card = el('article', `terminal-card battle-card${isWinner ? ' is-winner' : ''}`);

  let extLink = null;
  const safeUrl = sanitizeHttpsUrl(profile.profileUrl);
  if (safeUrl) {
    extLink = el('a', 'terminal-ext-link');
    extLink.href = safeUrl;
    extLink.target = '_blank';
    extLink.rel = 'noopener noreferrer';
    extLink.setAttribute('aria-label', `Open ${profile.login} on GitHub`);
    extLink.append(el('span', 'terminal-ext-label', 'GitHub'), createIcon('external'));
  }

  card.appendChild(createTerminalTopBar(`${profile.login}@github`, extLink));

  const body = el('div', 'battle-card-body');

  const topRow = el('div', 'battle-card-top');
  const asciiPre = el('pre', 'ascii-art ascii-art-compact');
  asciiPre.setAttribute('role', 'img');
  asciiPre.setAttribute('aria-label', `ASCII portrait of ${profile.login}`);
  asciiPre.textContent = renderAsciiLines(portrait, { isLightTheme }).join('\n');

  const idInfo = el('div', 'battle-card-id');
  const nameEl = el('h3', 'battle-name', truncateText(profile.name, 30));
  if (profile.name.length > 30) nameEl.title = profile.name;
  const handleEl = el('p', 'profile-handle', `@${profile.login}`);
  const titleEl = el('p', 'profile-title', profile.title);
  idInfo.append(nameEl, handleEl, titleEl);

  const metaBits = [];
  if (profile.joinedYear) metaBits.push(`Joined ${profile.joinedYear}`);
  if (profile.languages.topLanguage) metaBits.push(profile.languages.topLanguage);
  if (metaBits.length > 0) {
    idInfo.appendChild(el('p', 'profile-meta', metaBits.join(' · ')));
  }

  topRow.append(asciiPre, idInfo);
  body.appendChild(topRow);

  // Score highlight row (winner's score line highlighted in vermillion + explicit status label)
  const scoreLine = el('div', `battle-score-row${isWinner ? ' is-winner-score' : ''}`);
  const scoreLeft = el('div', 'score-kv');
  scoreLeft.append(
    el('span', 'stat-label', 'Score'),
    el('span', isWinner ? 'score-value' : 'battle-score-num', String(profile.score.total)),
    el('span', 'score-max', '/ 1,000'),
  );
  scoreLine.appendChild(scoreLeft);

  if (statusLabel) {
    const tag = el('span', `battle-status-tag${isWinner ? ' tag-winner' : isTie ? ' tag-tie' : ''}`);
    if (isWinner) tag.appendChild(createIcon('trophy'));
    tag.appendChild(el('span', '', statusLabel));
    scoreLine.appendChild(tag);
  }
  body.appendChild(scoreLine);

  // Quick non-fork stats summary
  const miniStats = el('dl', 'battle-mini-stats');
  const items = [
    ['Stars', profile.stats.totalStars],
    ['Followers', profile.stats.followers],
    ['Repos', profile.stats.publicRepos],
  ];
  for (const [label, val] of items) {
    const cell = el('div', 'battle-mini-cell');
    cell.append(el('dt', 'stat-label', label));
    const dd = el('dd', 'stat-value', formatCompactNumber(val));
    dd.title = `${label}: ${formatExactNumber(val)}`;
    cell.appendChild(dd);
    miniStats.appendChild(cell);
  }
  body.appendChild(miniStats);

  if (profile.meta?.reposCapped) {
    body.appendChild(el('p', 'battle-cap-note', '*Repo stats based on first 1,000 owned public repos'));
  }

  if (profile.meta?.isStaleFallback && profile.meta.staleNotice) {
    body.appendChild(el('p', 'battle-cap-note', profile.meta.staleNotice));
  }

  card.appendChild(body);
  return card;
}

function renderFailedBattleSlot(username, errorInfo, onRetrySlot, slotKey) {
  const card = el('article', 'terminal-card battle-card terminal-error');
  card.setAttribute('role', 'alert');
  card.appendChild(createTerminalTopBar(`${username || 'error'}@github`));

  const body = el('div', 'terminal-error-body');
  const heading = el('div', 'error-heading');
  heading.append(createIcon('alert'), el('h3', 'error-title', errorInfo.title || `Could not load @${username}`));
  body.append(heading, el('p', 'error-message', errorInfo.message));

  if (errorInfo.hint) {
    body.appendChild(el('p', 'error-hint', errorInfo.hint));
  }

  if (typeof onRetrySlot === 'function') {
    const btn = el('button', 'btn btn-secondary btn-sm');
    btn.type = 'button';
    btn.dataset.retrySlot = slotKey;
    btn.append(createIcon('refresh'), el('span', '', `Retry @${username}`));
    btn.addEventListener('click', () => {
      btn.disabled = true;
      onRetrySlot(btn);
    });
    body.appendChild(btn);
  }

  card.appendChild(body);
  return card;
}

/**
 * Render the Battle result (supports both full success and partial failure without losing the successful card).
 */
export function renderBattleOutcome(
  container,
  { slotA, slotB, comparison, isLightTheme = false, onRetryA, onRetryB, onCopyLink, onRefreshBoth },
) {
  container.replaceChildren();

  const bothSucceeded = Boolean(slotA?.ok && slotB?.ok && comparison);

  // Respectful winner / tie banner
  if (bothSucceeded) {
    const banner = el('div', 'battle-banner');
    banner.setAttribute('role', 'status');

    const icon = createIcon(comparison.overallWinner === 'tie' ? 'check' : 'trophy');
    const textWrap = el('div', 'battle-banner-copy');

    let headline;
    let detail;
    if (comparison.overallWinner === 'tie') {
      headline = `It's a tie — both @${slotA.profile.login} and @${slotB.profile.login} scored ${comparison.scoreA} / 1,000!`;
      detail = `Category wins: @${slotA.profile.login} (${comparison.categoryWins.a}) · @${slotB.profile.login} (${comparison.categoryWins.b}) · Ties (${comparison.categoryWins.ties}).`;
    } else {
      const winnerProfile = comparison.overallWinner === 'a' ? slotA.profile : slotB.profile;
      const otherProfile = comparison.overallWinner === 'a' ? slotB.profile : slotA.profile;
      headline = `@${winnerProfile.login} takes the lead with ${winnerProfile.score.total} vs ${otherProfile.score.total} / 1,000`;
      detail = `Both accounts bring real strengths — ${winnerProfile.login} won ${
        comparison.overallWinner === 'a' ? comparison.categoryWins.a : comparison.categoryWins.b
      } of ${comparison.rows.length} categories in this friendly comparison.`;
    }

    textWrap.append(el('p', 'battle-banner-title', headline), el('p', 'battle-banner-sub', detail));
    banner.append(icon, textWrap);
    container.appendChild(banner);
  } else if (slotA?.ok || slotB?.ok) {
    const partialBanner = el('div', 'stale-banner');
    partialBanner.setAttribute('role', 'status');
    const okLogin = slotA?.ok ? slotA.profile.login : slotB.profile.login;
    const failedLogin = slotA?.ok ? slotB.username : slotA.username;
    partialBanner.append(
      createIcon('alert'),
      el(
        'span',
        '',
        `Loaded @${okLogin} successfully, while @${failedLogin} could not be fetched. Retry or adjust the second username to complete the comparison.`,
      ),
    );
    container.appendChild(partialBanner);
  }

  // Two facing terminal windows with one small vermillion VS circle between them
  const arena = el('div', 'battle-arena');

  const cardA = slotA.ok
    ? renderCompactBattleCard(slotA.profile, slotA.portrait, {
        isLightTheme,
        isWinner: bothSucceeded && comparison.overallWinner === 'a',
        isTie: bothSucceeded && comparison.overallWinner === 'tie',
        statusLabel: bothSucceeded
          ? comparison.overallWinner === 'a'
            ? 'Winner'
            : comparison.overallWinner === 'tie'
              ? 'Tie'
              : null
          : 'Loaded',
      })
    : renderFailedBattleSlot(slotA.username, slotA.error, onRetryA, 'a');

  const vsCircle = el('div', 'vs-circle', 'VS');
  vsCircle.setAttribute('aria-hidden', 'true');

  const cardB = slotB.ok
    ? renderCompactBattleCard(slotB.profile, slotB.portrait, {
        isLightTheme,
        isWinner: bothSucceeded && comparison.overallWinner === 'b',
        isTie: bothSucceeded && comparison.overallWinner === 'tie',
        statusLabel: bothSucceeded
          ? comparison.overallWinner === 'b'
            ? 'Winner'
            : comparison.overallWinner === 'tie'
              ? 'Tie'
              : null
          : 'Loaded',
      })
    : renderFailedBattleSlot(slotB.username, slotB.error, onRetryB, 'b');

  arena.append(cardA, vsCircle, cardB);
  container.appendChild(arena);

  // Full 6-metric comparison table when both succeeded
  if (bothSucceeded) {
    const tableWrap = el('div', 'battle-table-wrap');
    const table = el('table', 'battle-table');

    const caption = el(
      'caption',
      'sr-only',
      `Side-by-side comparison between ${slotA.profile.login} and ${slotB.profile.login}`,
    );
    table.appendChild(caption);

    const thead = document.createElement('thead');
    const headRow = document.createElement('tr');
    const thMetric = el('th', 'col-metric', 'Metric');
    thMetric.scope = 'col';
    const thA = el('th', 'col-user', `@${slotA.profile.login}`);
    thA.scope = 'col';
    const thB = el('th', 'col-user', `@${slotB.profile.login}`);
    thB.scope = 'col';
    const thResult = el('th', 'col-result', 'Edge');
    thResult.scope = 'col';
    headRow.append(thMetric, thA, thB, thResult);
    thead.appendChild(headRow);
    table.appendChild(thead);

    const tbody = document.createElement('tbody');
    for (const row of comparison.rows) {
      const tr = document.createElement('tr');
      if (row.key === 'score') tr.classList.add('row-score');

      const th = el('th', 'metric-cell', row.label);
      th.scope = 'row';

      const formatVal = (val) =>
        row.key === 'score' ? `${val} / 1,000` : formatCompactNumber(val);

      const tdA = el('td', `val-cell${row.winner === 'a' ? ' is-cell-winner' : ''}`);
      const valSpanA = el('span', 'val-num', formatVal(row.valueA));
      valSpanA.title = `${row.label} (${slotA.profile.login}): ${formatExactNumber(row.valueA)}`;
      tdA.appendChild(valSpanA);
      if (row.winner === 'a') {
        tdA.appendChild(el('span', 'row-win-marker', '▲ Win'));
      } else if (row.winner === 'tie') {
        tdA.appendChild(el('span', 'row-tie-marker', 'Tie'));
      }

      const tdB = el('td', `val-cell${row.winner === 'b' ? ' is-cell-winner' : ''}`);
      const valSpanB = el('span', 'val-num', formatVal(row.valueB));
      valSpanB.title = `${row.label} (${slotB.profile.login}): ${formatExactNumber(row.valueB)}`;
      tdB.appendChild(valSpanB);
      if (row.winner === 'b') {
        tdB.appendChild(el('span', 'row-win-marker', '▲ Win'));
      } else if (row.winner === 'tie') {
        tdB.appendChild(el('span', 'row-tie-marker', 'Tie'));
      }

      const tdEdge = el('td', 'edge-cell');
      if (row.winner === 'tie') {
        tdEdge.appendChild(el('span', 'edge-badge edge-tie', 'Tie'));
      } else {
        const leader = row.winner === 'a' ? slotA.profile.login : slotB.profile.login;
        tdEdge.appendChild(el('span', 'edge-badge edge-win', `@${truncateText(leader, 16)}`));
      }

      tr.append(th, tdA, tdB, tdEdge);
      tbody.appendChild(tr);
    }
    table.appendChild(tbody);
    tableWrap.appendChild(table);
    container.appendChild(tableWrap);

    // Battle actions
    const actions = el('div', 'card-actions battle-actions');
    const copyBtn = el('button', 'btn btn-primary action-primary');
    copyBtn.type = 'button';
    copyBtn.id = 'battle-copy-link';
    copyBtn.setAttribute('aria-label', 'Copy shareable battle link');
    copyBtn.append(createIcon('link'), el('span', '', 'Copy battle link'));
    copyBtn.addEventListener('click', onCopyLink);

    const refreshBtn = el('button', 'btn btn-secondary');
    refreshBtn.type = 'button';
    refreshBtn.id = 'battle-refresh';
    refreshBtn.setAttribute('aria-label', 'Refresh both GitHub profiles');
    refreshBtn.append(createIcon('refresh'), el('span', '', 'Refresh both'));
    refreshBtn.addEventListener('click', onRefreshBoth);

    actions.append(copyBtn, refreshBtn);
    container.appendChild(actions);

    const feedback = el('p', 'action-feedback');
    feedback.id = 'battle-feedback';
    feedback.setAttribute('role', 'status');
    feedback.setAttribute('aria-live', 'polite');
    feedback.hidden = true;
    container.appendChild(feedback);
  }
}

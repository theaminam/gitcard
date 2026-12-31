/**
 * GitCard application controller:
 * - State management, URL synchronization (?user= and ?battle=), and history navigation
 * - Theme persistence (Midnight, Paper, Aurora) with prefers-color-scheme on first visit
 * - Stale-response protection using AbortController + request sequence tokens
 * - Profile lookup, recent searches, Battle mode, PNG export, clipboard, and native share
 */

import {
  GitHubApiError,
  addRecentSearch,
  clearRecentSearches,
  fetchGitHubProfile,
  getRecentSearches,
  getSavedTheme,
  readCachedProfile,
  removeRecentSearch,
  saveTheme,
} from './api.js';
import {
  generateAsciiPortrait,
  getAdaptiveAsciiDimensions,
  renderAsciiLines,
} from './ascii.js';
import {
  renderBattleEmptyState,
  renderBattleLoading,
  renderBattleOutcome,
} from './battle.js';
import {
  createIcon,
  renderCardActions,
  renderEmptyState,
  renderErrorCard,
  renderInsightsSection,
  renderProfileCard,
  renderSkeletonCard,
} from './card.js';
import { exportProfileCardBlob, triggerBlobDownload } from './export.js';
import { compareProfiles } from './stats.js';
import {
  buildShareUrl,
  formatLocalTime,
  formatRelativeTime,
  parseQueryState,
  parseUsernameInput,
} from './utils.js';

const THEME_META_COLORS = Object.freeze({
  midnight: '#0F1115',
  paper: '#F5F2EB',
  aurora: '#10131C',
});

/* ---------- Application State ---------- */

const state = {
  mode: 'profile', // 'profile' | 'battle'
  theme: 'midnight',
  profile: null,
  portrait: null,
  profileInFlightUser: null,
  profileInFlightBypass: false,
  profileController: null,
  profileSeq: 0,

  battle: {
    slotA: null,
    slotB: null,
    comparison: null,
    users: null,
    controller: null,
    seq: 0,
    inFlightKey: null,
    retryControllers: { a: null, b: null },
    retrySeq: { a: 0, b: 0 },
  },
};

/* ---------- DOM References ---------- */

const dom = {
  statusAnnouncer: document.getElementById('status-announcer'),
  brandLink: document.getElementById('brand-link'),
  tabProfile: document.getElementById('tab-profile'),
  tabBattle: document.getElementById('tab-battle'),
  panelProfile: document.getElementById('panel-profile'),
  panelBattle: document.getElementById('panel-battle'),
  themeButtons: Array.from(document.querySelectorAll('[data-theme-choice]')),
  themeColorMeta: document.querySelector('meta[name="theme-color"]'),

  heroArg: document.getElementById('hero-username-arg'),
  profileForm: document.getElementById('profile-form'),
  profileInputShell: document.getElementById('profile-input-shell'),
  usernameInput: document.getElementById('username-input'),
  clearUsernameBtn: document.getElementById('clear-username-btn'),
  searchKbdHint: document.getElementById('search-kbd-hint'),
  generateBtn: document.getElementById('generate-btn'),
  profileInputError: document.getElementById('profile-input-error'),
  exampleChips: document.getElementById('example-chips'),
  recentStrip: document.getElementById('recent-strip'),
  recentChips: document.getElementById('recent-chips'),
  clearRecentBtn: document.getElementById('clear-recent-btn'),
  cardStage: document.getElementById('card-stage'),
  cardActions: document.getElementById('card-actions'),
  actionFeedback: document.getElementById('action-feedback'),
  insightsSection: document.getElementById('insights-section'),

  battleForm: document.getElementById('battle-form'),
  battleShellA: document.getElementById('battle-shell-a'),
  battleShellB: document.getElementById('battle-shell-b'),
  battleUserA: document.getElementById('battle-user-a'),
  battleUserB: document.getElementById('battle-user-b'),
  clearBattleA: document.getElementById('clear-battle-a'),
  clearBattleB: document.getElementById('clear-battle-b'),
  battleSwapBtn: document.getElementById('battle-swap-btn'),
  battleErrorA: document.getElementById('battle-error-a'),
  battleErrorB: document.getElementById('battle-error-b'),
  battleFormError: document.getElementById('battle-form-error'),
  battleBtn: document.getElementById('battle-btn'),
  battleStage: document.getElementById('battle-stage'),
};

/* ---------- Accessibility & Feedback Helpers ---------- */

function announce(message) {
  if (!dom.statusAnnouncer) return;
  dom.statusAnnouncer.textContent = '';
  requestAnimationFrame(() => {
    dom.statusAnnouncer.textContent = message;
  });
}

let feedbackTimer = null;

function showActionFeedback(message, { isError = false, onRetry = null } = {}) {
  clearTimeout(feedbackTimer);
  const el = dom.actionFeedback;
  el.replaceChildren();
  el.hidden = false;
  el.classList.toggle('is-error', isError);

  const text = document.createElement('span');
  text.textContent = message;
  el.appendChild(text);

  if (typeof onRetry === 'function') {
    const retry = document.createElement('button');
    retry.type = 'button';
    retry.className = 'text-link-btn feedback-retry';
    retry.textContent = 'Retry';
    retry.addEventListener('click', onRetry);
    el.appendChild(retry);
  }

  announce(message);

  if (!isError) {
    feedbackTimer = setTimeout(() => {
      el.hidden = true;
    }, 4000);
  }
}

function clearActionFeedback() {
  clearTimeout(feedbackTimer);
  dom.actionFeedback.hidden = true;
  dom.actionFeedback.replaceChildren();
}

function showBattleFeedback(message, { isError = false } = {}) {
  const el = document.getElementById('battle-feedback');
  if (!el) return;
  el.textContent = message;
  el.classList.toggle('is-error', isError);
  el.hidden = false;
  announce(message);
  if (!isError) {
    setTimeout(() => {
      if (el.textContent === message) el.hidden = true;
    }, 4000);
  }
}

function describeApiError(err, username) {
  if (err instanceof GitHubApiError) {
    if (err.code === 'NOT_FOUND') {
      return {
        title: `User "@${username}" not found`,
        message: `GitHub does not have a public profile named "${username}".`,
        hint: 'Double-check the spelling or pick one of the example usernames.',
      };
    }
    if (err.code === 'RATE_LIMIT') {
      const resetNote = err.resetAt
        ? `Your unauthenticated limit resets around ${formatLocalTime(err.resetAt)} local time.`
        : 'Unauthenticated GitHub requests are limited to 60 per hour per IP.';
      return {
        title: 'GitHub API rate limit reached',
        message: err.message,
        hint: `${resetNote} Previously fetched profiles remain available from your local cache.`,
      };
    }
    if (err.code === 'TIMEOUT') {
      return {
        title: 'GitHub took too long to respond',
        message: err.message,
        hint: 'GitHub may be experiencing temporary latency. Wait a moment and try again.',
      };
    }
    if (err.code === 'NETWORK') {
      return {
        title: 'Connection error',
        message: err.message,
        hint: 'Verify that you are online and able to reach api.github.com, then retry.',
      };
    }
  }

  return {
    title: 'Something went wrong',
    message: err?.message || 'Unable to load this GitHub profile right now.',
    hint: 'Please try again in a moment.',
  };
}

/* ---------- Theme Management ---------- */

function detectInitialTheme() {
  const saved = getSavedTheme();
  if (saved) return saved;
  if (typeof window !== 'undefined' && window.matchMedia) {
    if (window.matchMedia('(prefers-color-scheme: light)').matches) {
      return 'paper';
    }
  }
  return 'midnight';
}

function applyTheme(theme, { persist = false } = {}) {
  const safeTheme = Object.prototype.hasOwnProperty.call(THEME_META_COLORS, theme)
    ? theme
    : 'midnight';
  state.theme = safeTheme;
  document.documentElement.dataset.theme = safeTheme;

  if (dom.themeColorMeta && THEME_META_COLORS[safeTheme]) {
    dom.themeColorMeta.setAttribute('content', THEME_META_COLORS[safeTheme]);
  }

  for (const btn of dom.themeButtons) {
    const active = btn.dataset.themeChoice === safeTheme;
    btn.setAttribute('aria-pressed', active ? 'true' : 'false');
    btn.classList.toggle('is-active', active);
  }

  if (persist) {
    saveTheme(safeTheme);
  }

  // Re-render ASCII contrast immediately on active views without re-fetching data
  const isLightTheme = safeTheme === 'paper';
  if (state.profile && state.portrait) {
    renderProfileCard(dom.cardStage, state.profile, state.portrait, {
      isLightTheme,
      animate: false,
    });
  }
  if (state.battle.slotA && state.battle.slotB) {
    renderCurrentBattle();
  }
}

/* ---------- Mode Switching & URL Synchronization ---------- */

function setMode(mode, { focusTab = false } = {}) {
  state.mode = mode === 'battle' ? 'battle' : 'profile';
  const isProfile = state.mode === 'profile';

  dom.tabProfile.classList.toggle('is-active', isProfile);
  dom.tabProfile.setAttribute('aria-selected', isProfile ? 'true' : 'false');
  dom.tabBattle.classList.toggle('is-active', !isProfile);
  dom.tabBattle.setAttribute('aria-selected', !isProfile ? 'true' : 'false');

  dom.panelProfile.hidden = !isProfile;
  dom.panelBattle.hidden = isProfile;

  if (focusTab) {
    (isProfile ? dom.tabProfile : dom.tabBattle).focus();
  }
}

function syncUrl(urlState, { push = false } = {}) {
  try {
    const targetUrl = buildShareUrl(window.location.href, urlState);
    if (targetUrl === window.location.href) return;
    if (push) {
      window.history.pushState(urlState, '', targetUrl);
    } else {
      window.history.replaceState(urlState, '', targetUrl);
    }
  } catch {
    // Ignore history API restrictions in unusual environments
  }
}

function flashButtonCopied(buttonId, label = 'Copied!') {
  const btn = document.getElementById(buttonId);
  if (!btn) return;
  if (btn.dataset.copiedTimer) {
    clearTimeout(Number(btn.dataset.copiedTimer));
  }
  const originalNodes = btn._originalNodes || Array.from(btn.childNodes).map((n) => n.cloneNode(true));
  btn._originalNodes = originalNodes;

  btn.replaceChildren(createIcon('check'), Object.assign(document.createElement('span'), { textContent: label }));
  btn.classList.add('is-copied');

  const timer = setTimeout(() => {
    btn.classList.remove('is-copied');
    btn.replaceChildren(...originalNodes.map((n) => n.cloneNode(true)));
    delete btn.dataset.copiedTimer;
  }, 1800);
  btn.dataset.copiedTimer = String(timer);
}

function updateActiveChips(activeLogin = null) {
  const target = activeLogin ? activeLogin.toLowerCase() : null;
  for (const chip of dom.exampleChips.querySelectorAll('[data-example-user]')) {
    const match = Boolean(target && chip.dataset.exampleUser.toLowerCase() === target);
    chip.classList.toggle('is-current', match);
    chip.setAttribute('aria-pressed', match ? 'true' : 'false');
  }
  for (const chipWrap of dom.recentChips.querySelectorAll('.recent-chip')) {
    const selectBtn = chipWrap.querySelector('.recent-chip-select');
    const match = Boolean(target && selectBtn && selectBtn.textContent.toLowerCase() === target);
    chipWrap.classList.toggle('is-current', match);
  }
}

function syncInputDecorations() {
  const hasUser = Boolean(dom.usernameInput.value.length);
  if (dom.clearUsernameBtn) dom.clearUsernameBtn.hidden = !hasUser;
  if (dom.searchKbdHint) dom.searchKbdHint.hidden = hasUser;
  if (dom.clearBattleA) dom.clearBattleA.hidden = !dom.battleUserA.value.length;
  if (dom.clearBattleB) dom.clearBattleB.hidden = !dom.battleUserB.value.length;
}

function updateActiveBattleChips(users = null) {
  const activeKey =
    Array.isArray(users) && users.length === 2
      ? `${users[0].toLowerCase()},${users[1].toLowerCase()}`
      : null;
  for (const chip of dom.battleForm.querySelectorAll('[data-battle-pair]')) {
    const pairKey = chip.dataset.battlePair.toLowerCase();
    const match = Boolean(activeKey && pairKey === activeKey);
    chip.classList.toggle('is-current', match);
    chip.setAttribute('aria-pressed', match ? 'true' : 'false');
  }
}

function refreshFreshnessLabel() {
  const node = dom.cardStage.querySelector('.freshness-text[data-fetched-at]');
  if (!node) return;
  const fetchedAt = Number(node.dataset.fetchedAt);
  if (!Number.isFinite(fetchedAt)) return;
  const isCached = node.dataset.fromCache === 'true';
  node.textContent = `${formatRelativeTime(fetchedAt)}${isCached ? ' (cached)' : ''}`;
}

function updateResponsiveAsciiResolutions() {
  const isLightTheme = state.theme === 'paper';

  // Dynamically re-sample active Profile portrait if breakpoint changed
  if (state.profile && state.portrait) {
    const pre = dom.cardStage.querySelector('.ascii-art');
    if (pre) {
      const dims = getAdaptiveAsciiDimensions(window.innerWidth, { compact: false });
      if (Number(pre.dataset.asciiCols) !== dims.cols) {
        pre.dataset.asciiCols = String(dims.cols);
        pre.dataset.asciiRows = String(dims.rows);
        pre.textContent = renderAsciiLines(state.portrait, {
          isLightTheme,
          cols: dims.cols,
          rows: dims.rows,
        }).join('\n');
      }
    }
  }

  // Dynamically re-sample active Battle portraits if breakpoint changed
  if (state.battle.slotA || state.battle.slotB) {
    const pres = dom.battleStage.querySelectorAll('.ascii-art-compact');
    const slots = [state.battle.slotA, state.battle.slotB].filter((s) => s?.ok && s.portrait);
    if (pres.length === slots.length && pres.length > 0) {
      const dims = getAdaptiveAsciiDimensions(window.innerWidth, { compact: true });
      pres.forEach((pre, idx) => {
        if (Number(pre.dataset.asciiCols) !== dims.cols) {
          pre.dataset.asciiCols = String(dims.cols);
          pre.dataset.asciiRows = String(dims.rows);
          pre.textContent = renderAsciiLines(slots[idx].portrait, {
            isLightTheme,
            cols: dims.cols,
            rows: dims.rows,
          }).join('\n');
        }
      });
    }
  }
}

/* ---------- Recent Searches Chips ---------- */

function renderRecentChips() {
  const recent = getRecentSearches();
  dom.recentChips.replaceChildren();

  if (recent.length === 0) {
    dom.recentStrip.hidden = true;
    return;
  }

  dom.recentStrip.hidden = false;
  for (const item of recent) {
    const chipWrap = document.createElement('span');
    chipWrap.className = 'recent-chip';

    const selectBtn = document.createElement('button');
    selectBtn.type = 'button';
    selectBtn.className = 'recent-chip-select';
    selectBtn.textContent = item.username;
    selectBtn.addEventListener('click', () => {
      dom.usernameInput.value = item.username;
      syncInputDecorations();
      clearProfileError();
      loadProfile(item.username, { pushHistory: true });
    });

    const removeBtn = document.createElement('button');
    removeBtn.type = 'button';
    removeBtn.className = 'recent-chip-remove';
    removeBtn.setAttribute('aria-label', `Remove ${item.username} from recent searches`);
    removeBtn.textContent = '×';
    removeBtn.addEventListener('click', () => {
      removeRecentSearch(item.username);
      renderRecentChips();
    });

    chipWrap.append(selectBtn, removeBtn);
    dom.recentChips.appendChild(chipWrap);
  }

  updateActiveChips(state.profile?.login || null);
}

/* ---------- Clipboard & Share Utilities ---------- */

async function copyTextWithFallback(text) {
  if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
    try {
      await navigator.clipboard.writeText(text);
      return;
    } catch {
      // Fall back to legacy selection copy if Clipboard API rejects (e.g. permission/focus)
    }
  }
  const textarea = document.createElement('textarea');
  textarea.value = text;
  textarea.setAttribute('readonly', '');
  textarea.style.position = 'fixed';
  textarea.style.left = '-9999px';
  document.body.appendChild(textarea);
  textarea.focus({ preventScroll: true });
  textarea.select();
  textarea.setSelectionRange(0, textarea.value.length);
  const ok = document.execCommand('copy');
  document.body.removeChild(textarea);
  if (!ok) {
    throw new Error('Clipboard copy is unavailable in this browser.');
  }
}

function supportsCopyImage() {
  return Boolean(
    typeof navigator !== 'undefined' &&
      navigator.clipboard &&
      typeof navigator.clipboard.write === 'function' &&
      typeof window !== 'undefined' &&
      typeof window.ClipboardItem === 'function',
  );
}

function supportsNativeShare() {
  return Boolean(typeof navigator !== 'undefined' && typeof navigator.share === 'function');
}

/* ---------- Profile Flow ---------- */

function showProfileError(message) {
  dom.profileInputError.textContent = message;
  dom.profileInputError.hidden = false;
  dom.usernameInput.setAttribute('aria-invalid', 'true');
  if (dom.profileInputShell) dom.profileInputShell.classList.add('is-invalid');
  announce(message);
}

function clearProfileError() {
  dom.profileInputError.textContent = '';
  dom.profileInputError.hidden = true;
  dom.usernameInput.removeAttribute('aria-invalid');
  if (dom.profileInputShell) dom.profileInputShell.classList.remove('is-invalid');
}

async function handleDownloadPng() {
  const targetProfile = state.profile;
  const targetPortrait = state.portrait;
  const targetTheme = state.theme;
  if (!targetProfile) return;

  const btn = document.getElementById('action-download-png');
  if (btn) btn.disabled = true;
  showActionFeedback('Rendering 1080x1350 PNG card...');

  try {
    const blob = await exportProfileCardBlob(targetProfile, targetPortrait, targetTheme);
    const filename = `gitcard-${targetProfile.login.toLowerCase()}.png`;
    triggerBlobDownload(blob, filename);
    showActionFeedback(`Downloaded ${filename} (1080x1350).`);
  } catch (err) {
    showActionFeedback(
      `PNG export failed: ${err?.message || 'unexpected canvas error.'}`,
      { isError: true, onRetry: handleDownloadPng },
    );
  } finally {
    if (btn) btn.disabled = false;
  }
}

async function handleCopyProfileLink() {
  const targetProfile = state.profile;
  if (!targetProfile) return;
  const url = buildShareUrl(window.location.href, { mode: 'profile', user: targetProfile.login });
  try {
    await copyTextWithFallback(url);
    flashButtonCopied('action-copy-link');
    showActionFeedback('Shareable profile link copied to clipboard.');
  } catch {
    showActionFeedback(`Could not copy automatically. Share URL: ${url}`, { isError: true });
  }
}

async function handleCopyProfileImage() {
  const targetProfile = state.profile;
  const targetPortrait = state.portrait;
  const targetTheme = state.theme;
  if (!targetProfile || !supportsCopyImage()) return;

  const btn = document.getElementById('action-copy-image');
  if (btn) btn.disabled = true;
  showActionFeedback('Preparing PNG image for clipboard...');

  try {
    const blob = await exportProfileCardBlob(targetProfile, targetPortrait, targetTheme);
    await navigator.clipboard.write([new window.ClipboardItem({ 'image/png': blob })]);
    flashButtonCopied('action-copy-image', 'Image copied!');
    showActionFeedback('Card PNG image copied to clipboard.');
  } catch (err) {
    showActionFeedback(
      `Could not copy image (${err?.message || 'permission denied'}). Try Download PNG instead.`,
      { isError: true, onRetry: handleCopyProfileImage },
    );
  } finally {
    if (btn) btn.disabled = false;
  }
}

async function handleNativeShare() {
  const targetProfile = state.profile;
  const targetPortrait = state.portrait;
  const targetTheme = state.theme;
  if (!targetProfile || !supportsNativeShare()) return;

  const shareUrl = buildShareUrl(window.location.href, {
    mode: 'profile',
    user: targetProfile.login,
  });
  const shareData = {
    title: `${targetProfile.name} (@${targetProfile.login}) — GitCard`,
    text: `${targetProfile.name} is a ${targetProfile.title} (Score ${targetProfile.score.total}/1,000) on GitCard.`,
    url: shareUrl,
  };

  try {
    if (typeof navigator.canShare === 'function') {
      const blob = await exportProfileCardBlob(targetProfile, targetPortrait, targetTheme);
      const file = new File([blob], `gitcard-${targetProfile.login.toLowerCase()}.png`, {
        type: 'image/png',
      });
      if (navigator.canShare({ files: [file] })) {
        await navigator.share({ ...shareData, files: [file] });
        showActionFeedback('Shared GitCard successfully.');
        return;
      }
    }
    await navigator.share(shareData);
    showActionFeedback('Shared GitCard link.');
  } catch (err) {
    if (err?.name === 'AbortError') return;
    showActionFeedback('Could not open native share sheet. Try Copy share link instead.', {
      isError: true,
    });
  }
}

async function loadProfile(username, { bypassCache = false, pushHistory = false } = {}) {
  const normalized = username.trim().toLowerCase();

  // Prevent duplicate submission of the exact same in-flight lookup (including rapid double-refresh)
  if (state.profileInFlightUser === normalized && (state.profileInFlightBypass || !bypassCache)) {
    return;
  }

  // Abort any older in-flight profile request so stale results can never overwrite newer ones
  if (state.profileController) {
    state.profileController.abort();
  }

  const controller = new AbortController();
  const seq = state.profileSeq + 1;
  state.profileSeq = seq;
  state.profileController = controller;
  state.profileInFlightUser = normalized;
  state.profileInFlightBypass = Boolean(bypassCache);

  const hasWarmCache = !bypassCache && Boolean(readCachedProfile(username));

  clearActionFeedback();
  dom.generateBtn.setAttribute('aria-busy', 'true');
  dom.heroArg.textContent = username;

  // Avoid skeleton flicker and vertical page jump when serving instantly from warm local cache
  if (!hasWarmCache) {
    dom.generateBtn.textContent = 'Loading…';
    dom.cardActions.hidden = true;
    dom.insightsSection.hidden = true;
    renderSkeletonCard(dom.cardStage, username);
    announce(`Loading GitHub profile for ${username}`);
  }

  try {
    const profile = await fetchGitHubProfile(username, {
      bypassCache,
      signal: controller.signal,
    });

    // Guard against stale completion after another search started
    if (seq !== state.profileSeq || controller.signal.aborted) return;

    const portrait = await generateAsciiPortrait(profile);
    if (seq !== state.profileSeq || controller.signal.aborted) return;

    state.profile = profile;
    state.portrait = portrait;
    state.profileInFlightUser = null;

    dom.usernameInput.value = profile.login;
    syncInputDecorations();
    dom.heroArg.textContent = profile.login;
    document.title = `${profile.login} — GitCard`;

    addRecentSearch(profile.login);
    renderRecentChips();
    updateActiveChips(profile.login);
    syncUrl({ mode: 'profile', user: profile.login }, { push: pushHistory });

    renderProfileCard(dom.cardStage, profile, portrait, {
      isLightTheme: state.theme === 'paper',
      animate: !hasWarmCache,
    });

    renderCardActions(dom.cardActions, {
      onDownloadPng: handleDownloadPng,
      onCopyLink: handleCopyProfileLink,
      onCopyImage: handleCopyProfileImage,
      onNativeShare: handleNativeShare,
      onBattle: () => openBattleWithUser(profile.login),
      onRefresh: () => loadProfile(profile.login, { bypassCache: true }),
      canCopyImage: supportsCopyImage(),
      canShare: supportsNativeShare(),
    });

    renderInsightsSection(dom.insightsSection, profile);
    announce(`Loaded GitCard for ${profile.name} (${profile.login}), score ${profile.score.total} out of 1,000.`);
  } catch (err) {
    if (seq !== state.profileSeq || err?.code === 'ABORTED' || controller.signal.aborted) {
      return;
    }

    state.profile = null;
    state.portrait = null;
    state.profileInFlightUser = null;
    updateActiveChips(null);
    dom.cardActions.hidden = true;
    dom.insightsSection.hidden = true;

    const info = describeApiError(err, username);
    const isNotFound = err instanceof GitHubApiError && err.code === 'NOT_FOUND';
    renderErrorCard(dom.cardStage, {
      ...info,
      onEditUsername: isNotFound
        ? () => {
            dom.usernameInput.focus();
            dom.usernameInput.select();
          }
        : undefined,
      onRetry: isNotFound ? undefined : () => loadProfile(username, { bypassCache }),
      onSelectExample: isNotFound
        ? (sample) => {
            dom.usernameInput.value = sample;
            syncInputDecorations();
            clearProfileError();
            loadProfile(sample, { pushHistory: true });
          }
        : undefined,
    });
    announce(`${info.title}. ${info.message}`);
  } finally {
    if (seq === state.profileSeq) {
      state.profileInFlightUser = null;
      state.profileInFlightBypass = false;
      dom.generateBtn.removeAttribute('aria-busy');
      dom.generateBtn.textContent = 'Generate card';
    }
  }
}

/* ---------- Battle Flow ---------- */

function openBattleWithUser(login) {
  setMode('battle');
  clearBattleErrors();
  dom.battleUserA.value = login;
  if (dom.battleUserB.value.trim().toLowerCase() === login.toLowerCase()) {
    dom.battleUserB.value = '';
  }
  syncInputDecorations();
  if (!state.battle.slotA) {
    renderBattleEmptyState(dom.battleStage);
  }
  document.title = 'Battle — GitCard';
  dom.battleUserB.focus();
  announce(`Loaded @${login} as Developer A. Enter Developer B to start a battle.`);
}

function clearBattleErrors() {
  for (const [errEl, inputEl, shellEl] of [
    [dom.battleErrorA, dom.battleUserA, dom.battleShellA],
    [dom.battleErrorB, dom.battleUserB, dom.battleShellB],
  ]) {
    errEl.textContent = '';
    errEl.hidden = true;
    inputEl.removeAttribute('aria-invalid');
    if (shellEl) shellEl.classList.remove('is-invalid');
  }
  dom.battleFormError.textContent = '';
  dom.battleFormError.hidden = true;
}

function renderCurrentBattle() {
  if (!state.battle.slotA || !state.battle.slotB) return;

  renderBattleOutcome(dom.battleStage, {
    slotA: state.battle.slotA,
    slotB: state.battle.slotB,
    comparison: state.battle.comparison,
    isLightTheme: state.theme === 'paper',
    onRetryA: () => retryBattleSlot('a'),
    onRetryB: () => retryBattleSlot('b'),
    onCopyLink: handleCopyBattleLink,
    onRefreshBoth: () => {
      if (state.battle.users) {
        startBattle(state.battle.users[0], state.battle.users[1], { bypassCache: true });
      }
    },
  });
}

async function handleCopyBattleLink() {
  if (!state.battle.users) return;
  const url = buildShareUrl(window.location.href, {
    mode: 'battle',
    users: state.battle.users,
  });
  try {
    await copyTextWithFallback(url);
    flashButtonCopied('battle-copy-link');
    showBattleFeedback('Shareable battle link copied to clipboard.');
  } catch {
    showBattleFeedback(`Could not copy automatically. Share URL: ${url}`, { isError: true });
  }
}

async function fetchBattleSlot(username, { bypassCache, signal }) {
  try {
    const profile = await fetchGitHubProfile(username, { bypassCache, signal });
    const portrait = await generateAsciiPortrait(profile);
    return { ok: true, username: profile.login, profile, portrait };
  } catch (err) {
    if (err?.code === 'ABORTED' || signal?.aborted) {
      throw err;
    }
    return { ok: false, username, error: describeApiError(err, username) };
  }
}

async function retryBattleSlot(which) {
  const slot = which === 'a' ? state.battle.slotA : state.battle.slotB;
  if (!slot || !slot.username) return;

  // Cancel any prior retry on this same slot only (do not cancel the sibling slot)
  if (state.battle.retryControllers[which]) {
    state.battle.retryControllers[which].abort();
  }

  const battleEpoch = state.battle.seq;
  const slotSeq = state.battle.retrySeq[which] + 1;
  state.battle.retrySeq[which] = slotSeq;
  const controller = new AbortController();
  state.battle.retryControllers[which] = controller;

  announce(`Retrying @${slot.username}...`);
  let updated;
  try {
    updated = await fetchBattleSlot(slot.username, {
      bypassCache: true,
      signal: controller.signal,
    });
  } catch (err) {
    if (err?.code === 'ABORTED' || controller.signal.aborted) return;
    updated = { ok: false, username: slot.username, error: describeApiError(err, slot.username) };
  }

  if (
    battleEpoch !== state.battle.seq ||
    slotSeq !== state.battle.retrySeq[which] ||
    controller.signal.aborted
  ) {
    return;
  }

  if (which === 'a') state.battle.slotA = updated;
  else state.battle.slotB = updated;

  if (state.battle.slotA?.ok && state.battle.slotB?.ok) {
    state.battle.comparison = compareProfiles(state.battle.slotA.profile, state.battle.slotB.profile);
    state.battle.users = [state.battle.slotA.profile.login, state.battle.slotB.profile.login];
    syncUrl({ mode: 'battle', users: state.battle.users }, { push: false });
  } else {
    state.battle.comparison = null;
  }

  renderCurrentBattle();
}

async function startBattle(userA, userB, { bypassCache = false, pushHistory = false } = {}) {
  const key = `${userA.toLowerCase()}::${userB.toLowerCase()}`;
  if (state.battle.inFlightKey === key && !bypassCache) {
    return;
  }

  if (state.battle.controller) {
    state.battle.controller.abort();
  }
  if (state.battle.retryControllers.a) state.battle.retryControllers.a.abort();
  if (state.battle.retryControllers.b) state.battle.retryControllers.b.abort();

  const controller = new AbortController();
  const seq = state.battle.seq + 1;
  state.battle.seq = seq;
  state.battle.controller = controller;
  state.battle.inFlightKey = key;

  dom.battleBtn.setAttribute('aria-busy', 'true');
  dom.battleBtn.textContent = 'Battling…';
  renderBattleLoading(dom.battleStage, userA, userB);
  announce(`Starting battle between ${userA} and ${userB}`);

  try {
    const [slotA, slotB] = await Promise.all([
      fetchBattleSlot(userA, { bypassCache, signal: controller.signal }),
      fetchBattleSlot(userB, { bypassCache, signal: controller.signal }),
    ]);

    if (seq !== state.battle.seq || controller.signal.aborted) return;

    state.battle.slotA = slotA;
    state.battle.slotB = slotB;

    if (slotA.ok && slotB.ok) {
      state.battle.comparison = compareProfiles(slotA.profile, slotB.profile);
      state.battle.users = [slotA.profile.login, slotB.profile.login];
      dom.battleUserA.value = slotA.profile.login;
      dom.battleUserB.value = slotB.profile.login;
      syncInputDecorations();
      updateActiveBattleChips(state.battle.users);
      document.title = `${slotA.profile.login} vs ${slotB.profile.login} — GitCard`;
      syncUrl({ mode: 'battle', users: state.battle.users }, { push: pushHistory });
    } else {
      state.battle.comparison = null;
      state.battle.users = [userA, userB];
      updateActiveBattleChips(null);
    }

    renderCurrentBattle();

    if (slotA.ok && slotB.ok) {
      const winner = state.battle.comparison.overallWinner;
      const summary =
        winner === 'tie'
          ? `Battle complete: tie at ${state.battle.comparison.scoreA} points.`
          : `Battle complete: ${winner === 'a' ? slotA.profile.login : slotB.profile.login} leads on overall score.`;
      announce(summary);
    } else {
      announce('Battle finished with one or more profile errors.');
    }
  } catch (err) {
    if (seq !== state.battle.seq || err?.code === 'ABORTED' || controller.signal.aborted) return;
    renderErrorCard(dom.battleStage, {
      ...describeApiError(err, `${userA} vs ${userB}`),
      onRetry: () => startBattle(userA, userB, { bypassCache }),
    });
  } finally {
    if (seq === state.battle.seq) {
      state.battle.inFlightKey = null;
      dom.battleBtn.removeAttribute('aria-busy');
      dom.battleBtn.textContent = 'Start battle';
    }
  }
}

/* ---------- Event Listeners ---------- */

function bindEvents() {
  // Brand reset to home empty state
  dom.brandLink.addEventListener('click', (event) => {
    event.preventDefault();
    setMode('profile');
    clearProfileError();
    clearActionFeedback();
    if (state.profileController) state.profileController.abort();
    state.profileSeq += 1;
    state.profileInFlightUser = null;
    state.profileInFlightBypass = false;
    dom.generateBtn.removeAttribute('aria-busy');
    dom.generateBtn.textContent = 'Generate card';
    state.profile = null;
    state.portrait = null;
    updateActiveChips(null);
    dom.usernameInput.value = '';
    syncInputDecorations();
    dom.heroArg.textContent = 'username';
    dom.cardActions.hidden = true;
    dom.insightsSection.hidden = true;
    document.title = 'GitCard — Terminal Developer Profile Cards for GitHub';
    renderEmptyState(dom.cardStage);
    syncUrl({ mode: 'profile', user: null }, { push: true });
  });

  // Mode tabs (click + Left/Right keyboard arrows per WAI-ARIA tablist)
  function switchTab(targetMode, { focusTab = false } = {}) {
    setMode(targetMode, { focusTab });
    if (targetMode === 'battle') {
      if (!state.battle.slotA) {
        renderBattleEmptyState(dom.battleStage);
      }
      if (state.battle.slotA?.ok && state.battle.slotB?.ok && state.battle.users) {
        document.title = `${state.battle.users[0]} vs ${state.battle.users[1]} — GitCard`;
        syncUrl({ mode: 'battle', users: state.battle.users }, { push: false });
      } else {
        document.title = 'Battle — GitCard';
        syncUrl({ mode: 'profile', user: null }, { push: false });
      }
    } else if (state.profile) {
      document.title = `${state.profile.login} — GitCard`;
      syncUrl({ mode: 'profile', user: state.profile.login }, { push: false });
    } else {
      document.title = 'GitCard — Terminal Developer Profile Cards for GitHub';
      syncUrl({ mode: 'profile', user: null }, { push: false });
    }
  }

  const tabs = [dom.tabProfile, dom.tabBattle];
  for (const tab of tabs) {
    tab.addEventListener('click', () => {
      switchTab(tab.dataset.mode);
    });

    tab.addEventListener('keydown', (event) => {
      if (event.key === 'ArrowRight' || event.key === 'ArrowLeft') {
        event.preventDefault();
        const nextMode = tab === dom.tabProfile ? 'battle' : 'profile';
        switchTab(nextMode, { focusTab: true });
      }
    });
  }

  // Theme buttons
  for (const btn of dom.themeButtons) {
    btn.addEventListener('click', () => {
      applyTheme(btn.dataset.themeChoice, { persist: true });
    });
  }

  // Profile form submit
  dom.profileForm.addEventListener('submit', (event) => {
    event.preventDefault();
    clearProfileError();
    const parsed = parseUsernameInput(dom.usernameInput.value);
    if (!parsed.ok) {
      showProfileError(parsed.error);
      dom.usernameInput.focus();
      return;
    }
    loadProfile(parsed.username, { pushHistory: true });
  });

  dom.usernameInput.addEventListener('input', () => {
    syncInputDecorations();
    if (!dom.profileInputError.hidden) clearProfileError();
  });

  if (dom.clearUsernameBtn) {
    dom.clearUsernameBtn.addEventListener('click', () => {
      dom.usernameInput.value = '';
      clearProfileError();
      syncInputDecorations();
      dom.usernameInput.focus();
    });
  }

  // Example profile chips
  dom.exampleChips.addEventListener('click', (event) => {
    const btn = event.target.closest('[data-example-user]');
    if (!btn) return;
    const username = btn.dataset.exampleUser;
    dom.usernameInput.value = username;
    syncInputDecorations();
    clearProfileError();
    loadProfile(username, { pushHistory: true });
  });

  // Clear recent searches
  dom.clearRecentBtn.addEventListener('click', () => {
    clearRecentSearches();
    renderRecentChips();
    announce('Cleared recent searches.');
  });

  // Battle form submit
  dom.battleForm.addEventListener('submit', (event) => {
    event.preventDefault();
    clearBattleErrors();

    const parsedA = parseUsernameInput(dom.battleUserA.value);
    const parsedB = parseUsernameInput(dom.battleUserB.value);
    let hasError = false;

    if (!parsedA.ok) {
      dom.battleErrorA.textContent = parsedA.error;
      dom.battleErrorA.hidden = false;
      dom.battleUserA.setAttribute('aria-invalid', 'true');
      if (dom.battleShellA) dom.battleShellA.classList.add('is-invalid');
      hasError = true;
    }

    if (!parsedB.ok) {
      dom.battleErrorB.textContent = parsedB.error;
      dom.battleErrorB.hidden = false;
      dom.battleUserB.setAttribute('aria-invalid', 'true');
      if (dom.battleShellB) dom.battleShellB.classList.add('is-invalid');
      hasError = true;
    }

    if (hasError) {
      (parsedA.ok ? dom.battleUserB : dom.battleUserA).focus();
      announce('Please fix the invalid battle username inputs.');
      return;
    }

    if (parsedA.username.toLowerCase() === parsedB.username.toLowerCase()) {
      const msg = 'Enter two different GitHub usernames to start a battle.';
      dom.battleFormError.textContent = msg;
      dom.battleFormError.hidden = false;
      dom.battleUserB.setAttribute('aria-invalid', 'true');
      if (dom.battleShellB) dom.battleShellB.classList.add('is-invalid');
      dom.battleUserB.focus();
      announce(msg);
      return;
    }

    startBattle(parsedA.username, parsedB.username, { pushHistory: true });
  });

  // Clear battle validation errors immediately as the user edits either input
  dom.battleUserA.addEventListener('input', () => {
    syncInputDecorations();
    if (!dom.battleErrorA.hidden || !dom.battleFormError.hidden) {
      dom.battleErrorA.textContent = '';
      dom.battleErrorA.hidden = true;
      dom.battleUserA.removeAttribute('aria-invalid');
      if (dom.battleShellA) dom.battleShellA.classList.remove('is-invalid');
      dom.battleFormError.textContent = '';
      dom.battleFormError.hidden = true;
    }
  });

  dom.battleUserB.addEventListener('input', () => {
    syncInputDecorations();
    if (!dom.battleErrorB.hidden || !dom.battleFormError.hidden) {
      dom.battleErrorB.textContent = '';
      dom.battleErrorB.hidden = true;
      dom.battleUserB.removeAttribute('aria-invalid');
      if (dom.battleShellB) dom.battleShellB.classList.remove('is-invalid');
      dom.battleFormError.textContent = '';
      dom.battleFormError.hidden = true;
    }
  });

  if (dom.clearBattleA) {
    dom.clearBattleA.addEventListener('click', () => {
      dom.battleUserA.value = '';
      clearBattleErrors();
      syncInputDecorations();
      dom.battleUserA.focus();
    });
  }

  if (dom.clearBattleB) {
    dom.clearBattleB.addEventListener('click', () => {
      dom.battleUserB.value = '';
      clearBattleErrors();
      syncInputDecorations();
      dom.battleUserB.focus();
    });
  }

  if (dom.battleSwapBtn) {
    dom.battleSwapBtn.addEventListener('click', () => {
      const a = dom.battleUserA.value;
      dom.battleUserA.value = dom.battleUserB.value;
      dom.battleUserB.value = a;
      clearBattleErrors();
      syncInputDecorations();
      announce('Swapped Developer A and Developer B.');
    });
  }

  // Battle example matchup chips
  dom.battleForm.addEventListener('click', (event) => {
    const btn = event.target.closest('[data-battle-pair]');
    if (!btn) return;
    const [uA, uB] = btn.dataset.battlePair.split(',');
    dom.battleUserA.value = uA;
    dom.battleUserB.value = uB;
    syncInputDecorations();
    clearBattleErrors();
    startBattle(uA, uB, { pushHistory: true });
  });

  // Keyboard shortcut: press "/" outside form controls to focus active search input
  document.addEventListener('keydown', (event) => {
    if (event.key !== '/' || event.metaKey || event.ctrlKey || event.altKey) return;
    const target = event.target;
    if (
      target instanceof HTMLElement &&
      (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)
    ) {
      return;
    }
    event.preventDefault();
    const input = state.mode === 'battle' ? dom.battleUserA : dom.usernameInput;
    if (input) {
      input.focus();
      input.select();
    }
  });

  // Browser Back / Forward navigation
  window.addEventListener('popstate', () => {
    applyInitialRouteFromUrl();
  });

  // Dynamically adapt ASCII portrait resolution when resizing across breakpoints
  let resizeTimer = null;
  window.addEventListener('resize', () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(updateResponsiveAsciiResolutions, 90);
  });
}

/* ---------- Initial Boot ---------- */

function applyInitialRouteFromUrl() {
  const route = parseQueryState(window.location.search);

  if (route.mode === 'battle') {
    if (state.profileController) state.profileController.abort();
    state.profileSeq += 1;
    setMode('battle');
    const [rawA, rawB] = route.battleUsers;
    dom.battleUserA.value = rawA;
    dom.battleUserB.value = rawB;
    syncInputDecorations();
    clearBattleErrors();

    const parsedA = parseUsernameInput(rawA);
    const parsedB = parseUsernameInput(rawB);
    if (
      parsedA.ok &&
      parsedB.ok &&
      parsedA.username.toLowerCase() !== parsedB.username.toLowerCase()
    ) {
      startBattle(parsedA.username, parsedB.username, { pushHistory: false });
    } else {
      document.title = 'Battle — GitCard';
      renderBattleEmptyState(dom.battleStage);
      if (rawA || rawB) {
        dom.battleFormError.textContent =
          'The battle link needs two different valid GitHub usernames (for example, ?battle=octocat,torvalds).';
        dom.battleFormError.hidden = false;
      }
    }
    return;
  }

  if (state.battle.controller) state.battle.controller.abort();
  if (state.battle.retryControllers.a) state.battle.retryControllers.a.abort();
  if (state.battle.retryControllers.b) state.battle.retryControllers.b.abort();
  state.battle.seq += 1;
  state.battle.inFlightKey = null;
  dom.battleBtn.removeAttribute('aria-busy');
  dom.battleBtn.textContent = 'Start battle';

  setMode('profile');
  if (route.user) {
    dom.usernameInput.value = route.user;
    syncInputDecorations();
    clearProfileError();
    const parsed = parseUsernameInput(route.user);
    if (parsed.ok) {
      loadProfile(parsed.username, { pushHistory: false });
    } else {
      document.title = 'GitCard — Terminal Developer Profile Cards for GitHub';
      renderEmptyState(dom.cardStage);
      showProfileError(parsed.error);
    }
  } else {
    if (state.profileController) state.profileController.abort();
    state.profileSeq += 1;
    state.profile = null;
    state.portrait = null;
    updateActiveChips(null);
    clearProfileError();
    clearActionFeedback();
    dom.usernameInput.value = '';
    syncInputDecorations();
    dom.heroArg.textContent = 'username';
    dom.cardActions.hidden = true;
    dom.insightsSection.hidden = true;
    document.title = 'GitCard — Terminal Developer Profile Cards for GitHub';
    renderEmptyState(dom.cardStage);
  }
}

function init() {
  applyTheme(detectInitialTheme(), { persist: false });
  renderRecentChips();
  renderBattleEmptyState(dom.battleStage);
  bindEvents();
  applyInitialRouteFromUrl();
  syncInputDecorations();
  setInterval(refreshFreshnessLabel, 30_000);
}

init();

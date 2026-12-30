<div align="center">

<img src="./assets/favicon.svg" width="84" height="84" alt="GitCard terminal developer card logo">

# GitCard

**Turn any public GitHub profile into a shareable terminal developer identity card.**

[![Live Demo](https://img.shields.io/badge/Live_Demo-GitHub_Pages-D13217?style=for-the-badge)](https://theaminam.github.io/gitcard/)
[![License: MIT](https://img.shields.io/badge/License-MIT-161920?style=for-the-badge)](./LICENSE)
[![Zero Dependencies](https://img.shields.io/badge/Dependencies-Zero-2A6B37?style=for-the-badge)](#technologies)
[![Unit Tests](https://img.shields.io/badge/Node_Tests-32_Passing-1F51B5?style=for-the-badge)](#testing)

[Live Demo](https://theaminam.github.io/gitcard/) &nbsp;&middot;&nbsp;
[Features](#features) &nbsp;&middot;&nbsp;
[Battle Mode](#battle-mode) &nbsp;&middot;&nbsp;
[PNG Export](#png-export--sharing) &nbsp;&middot;&nbsp;
[Score Formula](#score-titles--badges) &nbsp;&middot;&nbsp;
[Run Locally](#local-development) &nbsp;&middot;&nbsp;
[نسخه فارسی](./README.fa.md)

<br>

<img src="./assets/screenshot-desktop.png" alt="GitCard desktop interface showing the octocat profile card in Midnight theme" width="900">

</div>

---

## What is GitCard?

**GitCard** is a fast, privacy-first, open-source web app built with vanilla HTML, CSS, and ES Modules. Enter any public GitHub username, `@handle`, or profile URL and GitCard prints a calm, neofetch-inspired terminal identity card — complete with a live Canvas-sampled **ASCII art avatar**, verified public statistics, primary language breakdown, most popular repository, achievement badges, a deterministic developer title, and a transparent **0–1,000** comparison score.

Every number comes strictly from the public GitHub REST API. There is **no backend, no build step, no GitHub token, no login, no cookies, and no tracking**.

---

## Features

<table>
  <tr>
    <td width="50%" valign="top">
      <strong>Terminal Neofetch Card</strong><br>
      Renders a clean terminal window with live avatar-to-ASCII sampling (plus a framed ASCII initials fallback if the avatar fails to load) and a blinking block cursor respecting <code>prefers-reduced-motion</code>.
    </td>
    <td width="50%" valign="top">
      <strong>Smart Input &amp; Stale-Request Guard</strong><br>
      Accepts <code>octocat</code>, <code>@torvalds</code>, or <code>https://github.com/sindresorhus</code>, validates against GitHub's exact username regex before calling the API, and cancels stale searches with <code>AbortController</code>.
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <strong>Side-by-Side Battle Mode</strong><br>
      Pit two GitHub developers head-to-head across 6 real metrics with clear winner/tie indicators (never color alone), partial-failure resilience, and shareable <code>?battle=user1,user2</code> links.
    </td>
    <td width="50%" valign="top">
      <strong>Sharp 1080×1350 PNG Export</strong><br>
      Draws a social-ready PNG directly via the HTML5 Canvas 2D API in your active theme — with automatic text wrapping, truncation, ASCII portrait, and zero DOM-screenshot blur.
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <strong>Three WCAG AA Themes</strong><br>
      Switch instantly between <strong>Midnight</strong> (default dark charcoal), <strong>Paper</strong> (clean light), and <strong>Aurora</strong> (dark violet &amp; teal). Persisted in <code>localStorage</code> and respects <code>prefers-color-scheme</code>.
    </td>
    <td width="50%" valign="top">
      <strong>Rate-Limit-Aware Caching</strong><br>
      Caches profiles locally for 30 minutes with manual <strong>Refresh</strong>, removable recent search chips, and graceful stale-cache fallback if a refresh encounters GitHub's hourly rate limit.
    </td>
  </tr>
</table>

---

## Battle Mode

Switch to the **Battle** tab — or open a direct link such as `https://theaminam.github.io/gitcard/?battle=octocat,torvalds` — to compare two developers across overall score, total stars, followers, public repositories, forks received, and distinct primary languages.

- Rejects empty inputs, invalid usernames, and self-battles (`user` vs `user`) inline before making API calls.
- Fetches both profiles concurrently while reusing the local cache; if one profile fails, the other stays visible with an independent per-slot **Retry** action.
- Highlights row and overall winners with explicit visual and text markers (`Winner`, `▲ Win`, `Tie`) in a respectful, playful tone.

<p align="center">
  <img src="./assets/screenshot-battle.png" alt="GitCard Battle Mode comparing octocat and torvalds" width="880">
</p>

---

## PNG Export & Sharing

Every generated profile includes direct actions right below the card:

- **Download PNG** — renders a crisp `1080 × 1350` PNG on Canvas matching the active theme, including ASCII portrait (or framed initials fallback), 6 core stats, score, featured badges, top repository, primary language bar, and GitCard mark.
- **Copy share link** — copies the exact subpath-safe `?user=username` or `?battle=user1,user2` URL.
- **Copy image** &amp; **Share** — progressively enabled via feature detection (`ClipboardItem` and Web Share API) with clean fallbacks and status feedback.

<div align="center">
<table>
  <tr>
    <th align="center">Exported 1080×1350 PNG (<code>torvalds</code>)</th>
    <th align="center">Responsive Mobile View (<code>octocat</code>)</th>
  </tr>
  <tr>
    <td align="center" valign="top">
      <img src="./assets/screenshot-export.png" alt="Exported 1080x1350 PNG card for Linus Torvalds" width="380">
    </td>
    <td align="center" valign="top">
      <img src="./assets/screenshot-mobile.png" alt="GitCard mobile layout for octocat" width="260">
    </td>
  </tr>
</table>
</div>

---

## Themes

GitCard ships with three flat, minimal terminal themes mathematically verified for **WCAG AA** contrast (≥ 4.5:1 on all text and buttons):

| Theme | Aesthetic | Default Behavior |
| --- | --- | --- |
| **Midnight** | Deep ink-black `#0F1115`, charcoal terminal `#161920`, vermillion accent, matcha ASCII | Default on dark or unspecified OS preference |
| **Paper** | Warm off-white `#F5F2EB`, crisp white card, sumi ink text, indigo labels | Auto-selected on first visit when OS prefers light mode |
| **Aurora** | Dark slate `#10131C` with restrained violet buttons/labels and calm teal ASCII/score | Persisted across visits in `localStorage` |

<div align="center">
<table>
  <tr>
    <th align="center">Paper (Light)</th>
    <th align="center">Aurora (Violet &amp; Teal)</th>
  </tr>
  <tr>
    <td align="center"><img src="./assets/screenshot-paper.png" alt="GitCard Paper light theme" width="430"></td>
    <td align="center"><img src="./assets/screenshot-aurora.png" alt="GitCard Aurora dark theme" width="430"></td>
  </tr>
</table>
</div>

---

## Technologies

| Layer | Choice | Why |
| --- | --- | --- |
| **UI & Styling** | Vanilla HTML5, CSS3, System Font Stack | Zero bundle overhead, instant startup, reliable PNG Canvas typography |
| **Architecture** | Native ES Modules (`js/*.js`) | Clean separation of pure logic, API transport, DOM rendering, and Canvas export |
| **Graphics & Icons** | Canvas 2D API &amp; inline SVG | Sharp 1080×1350 exports and consistent stroke icons with zero third-party libraries |
| **Data Source** | Public GitHub REST API (`2022-11-28`) | Real public data with zero tokens, zero backend, and zero tracking |
| **Security** | Strict `<meta>` CSP, `textContent`-only DOM, `https:` URL sanitizer | Prevents XSS and unsafe external redirects |
| **Testing** | Node.js built-in test runner (`node --test`) | Fast, zero-dependency unit tests for pure logic, API layer, and ASCII generator |

---

## How It Works

1. **Validate locally** — trims input, strips `@` or extracts the username from a `github.com/{username}` URL, and validates against `^[A-Za-z0-9](?:[A-Za-z0-9]|-(?=[A-Za-z0-9])){0,38}$`.
2. **Fetch public data** — calls three unauthenticated GitHub REST endpoints with `Accept: application/vnd.github+json` and `X-GitHub-Api-Version: 2022-11-28`:
   - `GET /users/{username}`
   - `GET /users/{username}/repos?type=owner&per_page=100&sort=updated` *(paginated via `Link` header, capped at 10 pages / 1,000 repos)*
   - `GET /users/{username}/events/public?per_page=100`
3. **Resilient transport & cache** — 10-second timeout per request, **1 automatic retry** (500ms backoff) on transient network/timeout/5xx errors, **never** retries 404 or rate limits, and stores results in a versioned 30-minute `localStorage` cache (`gitcard:v1:profile:*`).
4. **Compute & render** — computes owned non-fork statistics, top repository (stars → forks → latest update), primary language distribution (top 5 + `Other`), local-time activity pattern, score, badges, and developer title; samples the GitHub avatar with CORS into ASCII art.

---

## Score, Titles & Badges

### Developer Score (`0` to `1,000`)

The score is a transparent, playful comparison metric — **not an official GitHub ranking**. Logarithmic scaling and caps keep very large accounts from flattening everyone else:

| Component | Max Points | Formula |
| --- | ---: | --- |
| **Total stars** *(owned non-fork repos)* | `350` | $\min\left(350,\; 350 \times \frac{\log_{10}(1 + \text{stars})}{\log_{10}(1 + 100{,}000)}\right)$ |
| **Followers** | `250` | $\min\left(250,\; 250 \times \frac{\log_{10}(1 + \text{followers})}{\log_{10}(1 + 100{,}000)}\right)$ |
| **Non-fork repositories** | `150` | $\min\left(150,\; 150 \times \frac{\log_{10}(1 + \text{nonForkRepos})}{\log_{10}(1 + 500)}\right)$ |
| **Forks received** *(owned non-fork repos)* | `150` | $\min\left(150,\; 150 \times \frac{\log_{10}(1 + \text{forks})}{\log_{10}(1 + 50{,}000)}\right)$ |
| **Language diversity** | `100` | $100 \times \frac{\min(\text{distinctLanguages},\; 10)}{10}$ |

All five components are summed, rounded to the nearest whole number (`0`–`1,000`), and displayed with an interactive breakdown in **Profile insights**.

### Deterministic Developer Title Priority

Evaluated strictly in order — never randomized:

1. **Total stars ≥ 1,000** → `Open-Source Star Collector`
2. **Followers ≥ 5,000** → `Community Favorite`
3. **Distinct primary languages ≥ 6** → `Polyglot Explorer`
4. **Owned non-fork repos ≥ 100** → `Prolific Builder`
5. **Activity period + top primary language** → e.g. `Night-Owl JavaScript Builder` or `Early-Bird Python Crafter`
6. **Fallback** (no usable activity or language data) → `Rising Builder`

### Achievement Badges & Activity Rules

Up to **3 featured badges** appear on the card (all earned badges appear in **Profile insights**), strictly prioritized in this order:

| Priority | Badge | Exact Threshold |
| :---: | --- | --- |
| 1 | **Star Collector** | `≥ 100` total stars across owned non-fork repositories |
| 2 | **Community Favorite** | `≥ 1,000` followers |
| 3 | **Polyglot** | `≥ 5` distinct primary repository languages |
| 4 | **Prolific Builder** | `≥ 50` owned non-fork public repositories |
| 5 | **Veteran** | Account age `≥ 10` full years |
| 6 | **Night Owl** | Most active period resolves to `Night Owl` |

**Recent Activity Periods** *(converted to the viewer's local time; requires **≥ 10** valid recent public events, otherwise labeled "Not enough recent public activity")*:
- **Night Owl:** `00:00–04:59` &amp; `23:00–23:59` · **Early Bird:** `05:00–08:59` · **Daytime Builder:** `09:00–16:59` · **Evening Builder:** `17:00–22:59`
- Ties break deterministically in order: `Night Owl` → `Early Bird` → `Daytime Builder` → `Evening Builder`.

---

## GitHub API Limitations

- **Unauthenticated Rate Limit:** GitHub limits unauthenticated REST API requests to **60 per hour per IP**. GitCard caches profiles locally for 30 minutes and shows the local reset time from `X-RateLimit-Reset` when the limit is hit.
- **1,000-Repository Pagination Cap:** Accounts with more than 1,000 owned public repositories stop after 10 pages (`1,000` repos). Affected stats are labeled clearly near the statistics, language bar, insights, and PNG export.
- **Owned Non-Fork Scope:** Stars, forks received, top repository, and primary language counts exclude forked repositories; overall `Public repos` from `/users/{username}` is shown separately.
- **Primary Languages, Not Bytes of Code:** The language bar counts repositories by their primary language and is labeled *"Repositories by primary language"*.
- **No Contribution Streak:** Because unauthenticated public events cover at most 100 recent events (~90 days), GitCard never fabricates streaks or contribution graphs.

---

## Local Development

ES modules require serving over HTTP rather than opening `index.html` via `file://`:

```bash
git clone https://github.com/theaminam/gitcard.git
cd gitcard
python3 -m http.server 8000
```

Then open **http://localhost:8000** in your browser.

> **Using Node.js instead of Python:** run `npx --yes serve -l 8000 .` and open **http://localhost:8000**.

---

## Testing

Run the full unit test suite with Node.js (Node 18+, zero packages to install):

```bash
node --test
```

The test suite runs **32 unit tests across 11 suites**, covering username/URL parsing, compact formatting, `https:` sanitization, subpath share URLs, fork exclusion, top-repo tie-breaking, language aggregation with `Other`, activity periods, score formula, badges, developer titles, Battle comparison, API pagination/retry/caching/storage resilience, and ASCII portrait fallbacks.

---

## Deploying on GitHub Pages

GitCard is pre-configured for zero-build GitHub Pages deployment (including `.nojekyll` and subpath-safe relative paths):

1. Open **Settings → Pages** in this repository (`https://github.com/theaminam/gitcard/settings/pages`).
2. Under **Build and deployment**, set **Source** to **Deploy from a branch**.
3. Select branch **`main`** and folder **`/ (root)`**, then click **Save**.
4. Wait ~1 minute and visit **https://theaminam.github.io/gitcard/**.

---

## Project Structure

```text
gitcard/
├── .nojekyll                  # Skips Jekyll processing on GitHub Pages
├── index.html                 # Semantic HTML5 shell, strict CSP, OG/Twitter tags, relative paths
├── package.json               # Declares ESM ("type": "module") for `node --test` (0 dependencies)
├── css/
│   └── styles.css             # Terminal Neofetch themes (Midnight, Paper, Aurora) & responsive layout
├── js/
│   ├── app.js                 # App state, URL sync, theme persistence, AbortController guards
│   ├── api.js                 # GitHub REST client, Link pagination, 10s timeout, retry, cache safety
│   ├── ascii.js               # CORS Canvas avatar-to-ASCII sampler & framed ASCII initials fallback
│   ├── battle.js              # Battle mode arena, partial-failure cards, 6-row comparison table
│   ├── card.js                # Terminal card, empty/skeleton/error states, actions & insights
│   ├── export.js              # Canvas 2D 1080×1350 PNG card generator with wrapping/truncation
│   ├── stats.js               # Pure domain logic: score, title, badges, languages, activity, battle
│   └── utils.js               # Username/URL parsing, formatting, https sanitizer, language colors
├── assets/
│   ├── favicon.svg            # Terminal + developer ID card SVG mark
│   ├── favicon-32.png         # 32×32 PNG favicon fallback
│   ├── apple-touch-icon.png   # 180×180 Apple touch icon
│   ├── og-image.png           # 1280×640 Open Graph social preview image
│   ├── screenshot-desktop.png # Real desktop screenshot (Midnight theme)
│   ├── screenshot-paper.png   # Real desktop screenshot (Paper light theme)
│   ├── screenshot-aurora.png  # Real desktop screenshot (Aurora dark theme)
│   ├── screenshot-battle.png  # Real Battle mode screenshot (octocat vs torvalds)
│   ├── screenshot-export.png  # Real 1080×1350 exported PNG card (torvalds)
│   └── screenshot-mobile.png  # Real mobile layout screenshot (octocat)
├── tests/
│   ├── api.test.js            # Pagination, headers, retry policy, cache & storage safety tests
│   ├── ascii.test.js          # Fallback ASCII monogram & dark/light luminance ramp tests
│   ├── stats.test.js          # Score, title, badges, languages, activity & battle tests
│   └── utils.test.js          # Username regex, URL parsing, formatting & subpath URL tests
├── README.md                  # English documentation
├── README.fa.md               # Persian documentation
├── LICENSE                    # MIT License
└── .gitignore
```

---

## License & Disclaimer

Licensed under the [MIT License](./LICENSE) — Copyright © 2026 Amin.

GitCard is an independent open-source project and is **not affiliated with, endorsed by, or sponsored by GitHub, Inc.**

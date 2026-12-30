<p align="center">
  <img src="./assets/favicon.svg" width="72" height="72" alt="GitCard logo">
</p>

<h1 align="center">GitCard</h1>

<p align="center">
  Turn any public GitHub profile into a shareable terminal developer identity card — built with vanilla HTML, CSS, and ES modules.
</p>

<p align="center">
  <a href="./README.fa.md">نسخه فارسی (Persian README)</a> &middot;
  <strong>Live Demo:</strong> <code>https://YOUR_USERNAME.github.io/gitcard/</code> <em>(replace with your GitHub Pages URL after deploying)</em>
</p>

---

## Screenshots

### Desktop — Terminal Profile Card (`Midnight` default theme)

![GitCard desktop screenshot showing the octocat profile](./assets/screenshot-desktop.png)

### Battle Mode — Side-by-Side Comparison

![GitCard Battle mode comparing octocat and torvalds](./assets/screenshot-battle.png)

### Mobile Layout

<p align="center">
  <img src="./assets/screenshot-mobile.png" width="360" alt="GitCard mobile layout showing the octocat profile">
</p>

> **Updating screenshots after deployment:** Replace `./assets/screenshot-desktop.png`, `./assets/screenshot-battle.png`, and `./assets/screenshot-mobile.png` with captures from your live GitHub Pages site if you customize the theme or default example profiles.

---

## Features

- **Terminal Neofetch aesthetic:** Calm, high-contrast terminal window card with an in-browser Canvas-sampled ASCII art avatar (with a clean ASCII initials fallback if the avatar cannot load), monospace stat grid, blinking block cursor, and zero clutter.
- **100% real public GitHub data:** Zero tokens, zero backend, zero login, zero cookies, and zero tracking scripts.
- **Flexible input parsing:** Accepts `octocat`, `@torvalds`, or full profile URLs like `https://github.com/sindresorhus`, validated against GitHub's exact username rules before any network request.
- **Battle mode:** Compare two developers side by side across overall score, total stars, followers, public repositories, forks received, and primary language count, with clear row-winner indicators (never color alone) and partial-failure resilience.
- **Sharp 1080×1350 PNG export:** Rendered directly with the HTML5 Canvas 2D API in your active theme — sharp on every display, complete with text wrapping/truncation, ASCII portrait, stats, languages, badges, and GitCard mark.
- **Three accessible themes:** **Midnight** (dark charcoal default), **Paper** (clean light paper terminal), and **Aurora** (dark terminal with restrained violet and teal accents). Persisted in `localStorage` and respects `prefers-color-scheme` on first visit, all passing WCAG AA contrast.
- **Shareable links & recent history:** Syncs `?user=username` and `?battle=user1,user2` cleanly (safe on both domain roots and GitHub Pages repository subpaths), with removable recent search chips and progressive `Copy share link`, `Copy image`, and native `Share` actions.
- **Rate-limit friendly caching:** Versioned 30-minute `localStorage` cache with a manual `Refresh` action and graceful stale-cache fallback if a refresh hits GitHub's unauthenticated rate limit.

---

## How It Works

GitCard calls three public GitHub REST API endpoints directly from the browser using `Accept: application/vnd.github+json` and `X-GitHub-Api-Version: 2022-11-28`:

1. `GET /users/{username}` — profile identity, followers, following, public repository count, public gists, and account creation date.
2. `GET /users/{username}/repos?type=owner&per_page=100&sort=updated` — paginated via the `Link` header up to **10 pages (1,000 owned public repositories)**.
3. `GET /users/{username}/events/public?per_page=100` — recent public events used exclusively to estimate local-time activity period and busiest weekday.

Every request has a **10-second timeout** and retries **once** on transient network errors, timeouts, or `5xx` responses. `404` and rate-limit (`403`/`429`) responses are never retried automatically.

### Score Formula (0 to 1,000)

The overall score is a transparent, playful comparison metric — **not an official GitHub ranking**. Logarithmic scaling and caps keep very large accounts from flattening everyone else:

| Component | Weight | Exact Formula |
| --- | ---: | --- |
| **Total stars** *(owned non-fork repos)* | 350 | $\min\left(350,\; 350 \times \frac{\log_{10}(1 + \text{stars})}{\log_{10}(1 + 100{,}000)}\right)$ |
| **Followers** | 250 | $\min\left(250,\; 250 \times \frac{\log_{10}(1 + \text{followers})}{\log_{10}(1 + 100{,}000)}\right)$ |
| **Non-fork repositories** | 150 | $\min\left(150,\; 150 \times \frac{\log_{10}(1 + \text{nonForkRepos})}{\log_{10}(1 + 500)}\right)$ |
| **Forks received** *(owned non-fork repos)* | 150 | $\min\left(150,\; 150 \times \frac{\log_{10}(1 + \text{forks})}{\log_{10}(1 + 50{,}000)}\right)$ |
| **Language diversity** | 100 | $100 \times \frac{\min(\text{distinctLanguages},\; 10)}{10}$ |

The five components are summed and rounded to the nearest integer (`0`–`1,000`), and the full five-part breakdown is displayed in the **Profile insights** section below the card.

### Deterministic Developer Title Priority

Titles are never randomized. GitCard evaluates rules strictly in this order:

1. **Total stars ≥ 1,000** → `Open-Source Star Collector`
2. **Followers ≥ 5,000** → `Community Favorite`
3. **Distinct primary languages ≥ 6** → `Polyglot Explorer`
4. **Owned non-fork repositories ≥ 100** → `Prolific Builder`
5. **Activity period + top primary language** → e.g. `Night-Owl JavaScript Builder` or `Early-Bird Python Crafter` (if only language is present: `{Language} Builder/Crafter`; if only activity is present: `{Period} Builder`)
6. **Fallback** (no usable activity or language data) → `Rising Builder`

### Achievement Badges & Card Priority

Badges are earned strictly when public GitHub stats reach each threshold. Up to **3 featured badges** appear on the compact terminal card (for visual clarity), while all earned badges appear in **Profile insights**, ordered by this exact priority:

1. **Star Collector** — `≥ 100` total stars on owned non-fork repositories
2. **Community Favorite** — `≥ 1,000` followers
3. **Polyglot** — `≥ 5` distinct primary repository languages
4. **Prolific Builder** — `≥ 50` owned non-fork public repositories
5. **Veteran** — account age `≥ 10` full years
6. **Night Owl** — recent public activity period resolves to `Night Owl`

### Recent Activity Period Rules

Recent public events are converted to the viewer's **local timezone**. At least **10 valid events** are required; otherwise the UI honestly displays *"Not enough recent public activity"*.

- **Night Owl:** `00:00–04:59` and `23:00–23:59`
- **Early Bird:** `05:00–08:59`
- **Daytime Builder:** `09:00–16:59`
- **Evening Builder:** `17:00–22:59`

Ties are broken deterministically in this order: `Night Owl` → `Early Bird` → `Daytime Builder` → `Evening Builder`.

---

## Honest Data Scope & Limitations

- **Unauthenticated rate limit:** GitHub allows **60 requests per hour per IP** without authentication. GitCard caches profiles locally for 30 minutes and shows the reset time from `X-RateLimit-Reset` whenever the limit is reached.
- **1,000-repository safety cap:** Accounts with more than 1,000 owned public repositories (such as `sindresorhus`) stop after 10 pages (`1,000` repos). Affected statistics are labeled clearly in both the UI and exported PNG as *"Based on first 1,000 owned public repos"*.
- **Owned non-fork repositories only:** Total stars, total forks received, top repository, and primary language counts exclude forked repositories. The profile's overall public repository count from `/users/{username}` is displayed separately.
- **Primary language counts, not lines of code:** The language bar is labeled *"Repositories by primary language"* because GitHub's repository list exposes each repository's primary language, not byte-level code percentages across all repos.
- **No contribution streak or graph:** The unauthenticated REST API only exposes up to 100 recent public events (roughly 90 days), so GitCard never claims a contribution streak or full contribution history.

---

## Product & Engineering Decisions

- **Locked Terminal Neofetch design with WCAG AA themes:** GitCard preserves the flat, restrained Terminal Neofetch aesthetic across **Midnight** (default dark charcoal), **Paper** (clean light), and **Aurora** (dark with restrained violet-to-teal accents), mathematically checked for WCAG AA contrast and paired with recognizable flat GitHub language colors for the segmented language bar.
- **Zero dependencies, zero build step:** Pure HTML, CSS, and browser-native ES modules keep startup instantaneous and allow zero-config deployment to GitHub Pages.
- **Subpath-safe relative paths:** Every stylesheet, script, icon, and shareable URL preserves the current path so the app works identically on `https://username.github.io/gitcard/` and custom domains.
- **Strict Content Security Policy & XSS safety:** All untrusted API text is inserted via `textContent` (never raw HTML injection), external links require `https:` plus `rel="noopener noreferrer"`, and a restrictive `<meta http-equiv="Content-Security-Policy">` allows only local assets, `api.github.com`, and GitHub avatar hosts.

---

## Run Locally

Because ES modules require HTTP rather than `file://`, serve the folder with any static server:

```bash
python3 -m http.server 8000
```

Then open `http://localhost:8000` in your browser.

*(On Windows without Python, you can also run `npx --yes serve .` or any local static file server.)*

### Run Unit Tests

GitCard uses the built-in Node.js test runner (Node 18+ recommended, zero packages to install):

```bash
node --test
```

---

## Deploy for Free on GitHub Pages

1. Create a new public GitHub repository named **`gitcard`**.
   - **Suggested description:** `Turn any public GitHub profile into a shareable terminal developer card — vanilla JS, Battle mode, and 1080x1350 PNG export.`
   - **Suggested topics:** `github-api`, `developer-tools`, `profile-card`, `vanilla-javascript`, `open-source`, `github-pages`, `neofetch`
2. Push this project to your `main` branch.
3. Open **Settings → Pages** in your GitHub repository.
4. Under **Build and deployment**, select **Deploy from a branch**, choose **`main`** and folder **`/ (root)`**, and click **Save**.
5. Wait ~1 minute for GitHub Pages to publish, then replace the live demo placeholder link at the top of `README.md` and `README.fa.md` with your live URL (`https://YOUR_USERNAME.github.io/gitcard/`).

---

## Project Structure

```text
gitcard/
├── index.html                 # Semantic HTML shell, CSP, Open Graph/Twitter meta, relative asset paths
├── package.json               # Declares ESM ("type": "module") for `node --test` (zero dependencies)
├── css/
│   └── styles.css             # Terminal Neofetch themes (Midnight, Paper, Aurora) & responsive layout
├── js/
│   ├── app.js                 # App state, URL sync, theme persistence, AbortController guards
│   ├── api.js                 # GitHub REST client, Link pagination, 10s timeout, retry, localStorage cache
│   ├── ascii.js               # Canvas avatar-to-ASCII sampler and framed ASCII initials fallback
│   ├── battle.js              # Battle mode UI, partial-failure resilience, accessible 6-row comparison table
│   ├── card.js                # Terminal card, empty/skeleton/error states, actions, insights below the fold
│   ├── export.js              # Pure Canvas 2D 1080x1350 PNG card generator with wrapping/truncation
│   ├── stats.js               # Pure calculations: score, title, badges, languages, activity, battle winner
│   └── utils.js               # Username/URL parsing, compact numbers, https sanitization, language colors
├── assets/
│   ├── favicon.svg            # Hand-authored terminal + developer ID card SVG mark
│   ├── favicon-32.png         # 32x32 PNG favicon fallback
│   ├── apple-touch-icon.png   # 180x180 Apple touch icon
│   ├── og-image.png           # 1280x640 Open Graph / social preview image
│   ├── screenshot-desktop.png # Desktop screenshot (octocat)
│   ├── screenshot-battle.png  # Battle mode screenshot (octocat vs torvalds)
│   └── screenshot-mobile.png  # Mobile screenshot (octocat)
├── tests/
│   ├── api.test.js            # Unit tests for Link pagination, 10-page cap, headers, retry, cache safety
│   ├── ascii.test.js          # Unit tests for framed ASCII fallback monogram and dark/light ramps
│   ├── stats.test.js          # Unit tests for scoring, badges, titles, activity, languages, battle
│   └── utils.test.js          # Unit tests for username regex, URLs, formatting, sanitization, subpath URLs
├── README.md                  # English documentation
├── README.fa.md               # Persian documentation
├── LICENSE                    # MIT License
└── .gitignore
```

---

## Contributing

Contributions, bug reports, and theme or accessibility improvements are welcome:

1. Fork the repository and create a topic branch (`git checkout -b fix/my-improvement`).
2. Keep the project dependency-free (vanilla HTML, CSS, and ES modules) and preserve WCAG AA contrast in all themes.
3. Add or update unit tests in `tests/` and verify everything passes with `node --test`.
4. Open a pull request explaining what changed and why.

---

## License & Disclaimer

Released under the [MIT License](./LICENSE) — Copyright © 2026 GitCard contributors.

GitCard is an independent open-source project and is **not affiliated with, endorsed by, or sponsored by GitHub, Inc.**

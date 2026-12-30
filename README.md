<p align="center">
  <img src="./assets/favicon.svg" width="56" height="56" alt="GitCard logo">
</p>

<h1 align="center">GitCard</h1>

<p align="center">
  Turn any public GitHub profile into a shareable terminal developer card.
</p>

<p align="center">
  <a href="https://theaminam.github.io/gitcard/">Live Demo</a> &middot;
  <a href="./README.fa.md">نسخه فارسی</a>
</p>

![GitCard desktop preview showing the octocat profile card](./assets/screenshot-desktop.png)

## Features

- **Terminal Profile Card:** Displays an ASCII portrait generated from the user's GitHub avatar, key public stats, primary repository languages, top repository, achievement badges, a developer title, and a 0–1,000 comparison score.
- **Battle Mode:** Compares two GitHub profiles side by side across score, stars, followers, public repositories, forks received, and primary languages.
- **PNG Export & Sharing:** Downloads a sharp 1080×1350 PNG card ready for social media, and creates shareable `?user=` and `?battle=` links.
- **Three Themes:** Switch between **Midnight** (dark), **Paper** (light), and **Aurora** (dark violet and teal), with automatic light/dark detection on first visit.
- **No Sign-In Required:** Uses only public GitHub data—no tokens, login, cookies, or tracking.

## How to Use

1. Open the [Live Demo](https://theaminam.github.io/gitcard/).
2. Enter a GitHub username (`octocat`), `@handle` (`@torvalds`), or profile URL (`https://github.com/sindresorhus`) and click **Generate card**.
3. Use the buttons below the card to download the PNG, copy a shareable link, or switch to **Battle** mode to compare two profiles.

To run locally instead, serve the repository with any static HTTP server:

```bash
python3 -m http.server 8000
```

Then open `http://localhost:8000` in your browser.

## Good to Know

- All statistics come directly from public GitHub data. Star, fork, language, and top-repository counts cover owned non-fork repositories only.
- Very large accounts are sampled up to the first 1,000 owned public repositories returned by GitHub and labeled accordingly.
- Unauthenticated GitHub API usage is limited to 60 requests per hour per IP; results are cached locally for 30 minutes to reduce requests.
- Developer scores are meant for fun comparison, not as an official GitHub ranking.

## Technologies

Built with vanilla HTML, CSS, JavaScript (ES Modules), the HTML5 Canvas 2D API, and the public GitHub REST API, with zero external dependencies.

## License

[MIT License](./LICENSE) — Copyright © 2026 Amin.

GitCard is an independent open-source project and is not affiliated with GitHub, Inc.

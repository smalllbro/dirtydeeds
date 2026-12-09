# Year in Tabs

Spotify Wrapped for your browsing history — **100% client-side, zero uploads, GitHub Pages ready.**

## What it does
- Reads and merges **multiple history files at once** — combine **Chrome / Edge / Brave / Arc** (`History`), **Firefox** (`places.sqlite`), **Safari** (`History.db`), and **Google Takeout** (`History.json` / `MyActivity.json`) directly in your browser using `sql.js` (SQLite compiled to WebAssembly), with automatic overlap deduplication.
- **Privacy Shield** automatically filters out banking, medical, auth/SSO, NSFW, and noisy utility sites (Google Search, Gmail, Calendar, localhost) before anything renders.
- Generates an 8-slide interactive Wrapped deck:
  1. **Year / 90-Day Overview** (auto-adapts to Chrome's 90-day local retention)
  2. **Your Internet Eras** (monthly TF-IDF topic clustering from page titles)
  3. **Top Digital Hangouts** (noise-filtered top corners of the web)
  4. **Deepest Rabbit Hole** (reconstructed from `from_visit` click chains or tight sessions)
  5. **Daytime You vs. 2 AM You** (24-hour rhythm sparkline + contrasting topics)
  6. **The One-Day Obsession**
  7. **The Unfinished Loop & Curiosity DNA**
  8. **Your Curiosity Archetype** (shareable summary card)
- **Curate Before You Share:** toggle SFW/Utility filters, scrub individual domains live, and download any slide as a crisp PNG card.

## Local Development
```bash
npm install
npm run dev
```

## Run Tests & Build
```bash
npm test
npm run build
```

## Deploy to GitHub Pages
1. Push this repo to GitHub (`main` branch).
2. In **Settings → Pages**, set **Source** to **GitHub Actions**.
3. The included `.github/workflows/deploy.yml` builds and publishes `dist/` automatically.

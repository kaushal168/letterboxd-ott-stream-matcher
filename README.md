<div align="center">
  <a href="https://cinefind-ott.vercel.app/">
    <img src="./public/icon-192.png" alt="CineFind Logo" width="84" height="84" />
  </a>
  <h1>CineFind — Letterboxd Streaming & OTT Matcher</h1>
  <p>
    <strong>Find where any Letterboxd watchlist, custom list, diary, or film is streaming across Netflix, Prime Video, JioHotstar, Max, MUBI &amp; more — for free, across 6 countries.</strong>
  </p>

  <p>
    <a href="https://cinefind-ott.vercel.app/">
      <img src="https://img.shields.io/badge/Live_App-cinefind--ott.vercel.app-2563EB?style=for-the-badge&logo=vercel&logoColor=white" alt="Live App" />
    </a>
    <a href="https://github.com/kaushal168/letterboxd-ott-stream-matcher/stargazers">
      <img src="https://img.shields.io/github/stars/kaushal168/letterboxd-ott-stream-matcher?style=for-the-badge&color=F59E0B" alt="GitHub Stars" />
    </a>
    <a href="https://nextjs.org/">
      <img src="https://img.shields.io/badge/Next.js_16-000000?style=for-the-badge&logo=nextdotjs&logoColor=white" alt="Next.js 16" />
    </a>
    <a href="https://www.typescriptlang.org/">
      <img src="https://img.shields.io/badge/TypeScript-3178C6?style=for-the-badge&logo=typescript&logoColor=white" alt="TypeScript" />
    </a>
  </p>

  <p>
    <a href="https://cinefind-ott.vercel.app/"><strong>🚀 Open Live Web App</strong></a>
    &nbsp;·&nbsp;
    <a href="#-screenshots"><strong>📸 Screenshots</strong></a>
    &nbsp;·&nbsp;
    <a href="#-run-locally"><strong>🛠️ Self-Host / Run Locally</strong></a>
    &nbsp;·&nbsp;
    <a href="https://vercel.com/new/clone?repository-url=https%3A%2F%2Fgithub.com%2Fkaushal168%2Fletterboxd-ott-stream-matcher"><strong>▲ Deploy on Vercel</strong></a>
  </p>
</div>

<br />

<p align="center">
  <a href="https://cinefind-ott.vercel.app/">
    <img src="./docs/screenshots/hero-overview.png" alt="CineFind Letterboxd Streaming Finder Overview" width="100%" />
  </a>
</p>

---

## 💡 Why CineFind?

Stop checking JustWatch or Google one movie at a time to clear your Letterboxd backlog.
**CineFind** lets you paste any public **Letterboxd username, watchlist, custom list, diary, or single film link** (or search any movie/series directly) and instantly shows where every title is streaming in your country — no Letterboxd Pro subscription required.

> ⭐ **If CineFind helps you find what to watch tonight, please star this repo so more film lovers can discover it!**

---

## ✨ Key Features

- 🔍 **Instant Letterboxd Import & Direct Search**
  - Supports full URLs (`letterboxd.com/<user>/watchlist/`, `/list/.../`, `/films/diary/`, `/film/.../`) **or just a username** (`e.g. kaushal16`).
  - Also includes direct movie & TV series search (`Title` or `Title Year`).
- 🤝 **Watch Party (Dual-Watchlist Intersection)**
  - Compare **two Letterboxd watchlists or lists side-by-side** to find every shared film you both want to watch — and where to stream them tonight.
- 🌍 **Multi-Region OTT Matching (with Auto-Location)**
  - Automatically detects your country on visit (with instant switching) across **6 supported regions**:
    `🇮🇳 India (IN)` · `🇺🇸 USA (US)` · `🇬🇧 UK (GB)` · `🇨🇦 Canada (CA)` · `🇦🇺 Australia (AU)` · `🇫🇷 France (FR)`
- 🎛️ **Smart Filtering & Sorting**
  - **Availability toggles**: `Streamable Only`, `Not Streaming` (great for finding hidden/unavailable backlog titles), or `★ My Subscriptions` (save your own OTT services locally in one click).
  - Filter by **14+ normalized streaming platforms** (*Netflix, Amazon Prime Video, JioHotstar, Apple TV, Max (HBO), Hulu, MUBI, Paramount+, Peacock, Sony LIV, Crunchyroll, Shudder, AMC+, Lionsgate Play*), **Genre**, and **Language**.
  - Sort by **List Order**, **Highest Rated (TMDB)**, **Most Popular**, **Release Year (Newest / Oldest)**, or **Alphabetical (A–Z)**.
- 🎲 **Pick for Me (Roulette) & Keyboard-First UX**
  - Can't decide? Spin **Pick for Me** to randomly select a streamable film from your currently filtered list.
  - Navigate smoothly through the **Movie Details Modal** with `←` / `→` arrow keys (wraps first ↔ last across active filters), watch trailers, or jump straight to **Letterboxd** and **IMDb**.
  - Press **`⌘K` / `Ctrl+K`** anywhere to open the **Command Palette** to switch regions, load curated lists, or trigger filters.
- 🔗 **Compact Shareable URLs & Mobile PWA**
  - Every loaded list, region, and filter state syncs cleanly to the URL (`/?url=dave/list/imdb-top-250&region=IN&streamable=1`).
  - Installable on **iPhone (Safari/Chrome) & Android** directly from the mobile footer (`📲 Add to Home Screen`).

---

## 📸 Screenshots

### Filterable Poster Grid & Streaming Badges
<p align="center">
  <img src="./docs/screenshots/grid-streaming.png" alt="CineFind filtered movie grid showing Netflix, Amazon Prime Video, and JioHotstar streaming badges" width="100%" />
</p>

### Rich Movie Details Modal & `⌘K` Command Palette
<table>
  <tr>
    <td width="50%" valign="top">
      <img src="./docs/screenshots/movie-details.png" alt="CineFind Movie Details modal with IMDb link, Letterboxd link, YouTube trailer, streaming providers, and arrow key navigation" width="100%" />
      <p align="center"><sub><strong>Movie Details Modal</strong> — Backdrop, synopsis, OTT availability, Letterboxd &amp; IMDb links, trailer, and <code>←</code> / <code>→</code> list navigation.</sub></p>
    </td>
    <td width="50%" valign="top">
      <img src="./docs/screenshots/command-palette.png" alt="CineFind Cmd+K Command Palette for quick actions, curated lists, and switching regions" width="100%" />
      <p align="center"><sub><strong>Command Palette (<code>⌘K</code> / <code>Ctrl+K</code>)</strong> — Jump between actions, curated lists, and regions without leaving the keyboard.</sub></p>
    </td>
  </tr>
</table>

---

## ⚡ Architecture & Tech Stack

| Layer | Technology | Role |
| :--- | :--- | :--- |
| **Framework** | **Next.js 16** (App Router, Turbopack, Cache Components) | Partial prerendering, SSR geo-detection, API routes |
| **Language & UI** | **TypeScript**, **Tailwind CSS v4**, **Framer Motion** | Type-safe UI, responsive spotlight cards, smooth transitions |
| **HTML Scraping** | **Cheerio** | Lightweight server-side Letterboxd list/watchlist parsing |
| **Metadata & OTT** | **TMDB API** *(JustWatch Watch Providers)* | Chunked parallel enrichment (`videos`, `watch/providers`, `external_ids`) |
| **Rate Limit & L1 Cache** | **Upstash Redis** | Token-bucket API throttling & 20-minute list scrape cache |
| **Persistent L2 Cache** | **Turso (libSQL / SQLite)** | Edge-replicated SQLite storing movie metadata & 15-day regional OTT TTLs |

---

## 🚀 Run Locally

### Prerequisites
- **Node.js 20+**
- A free [TMDB API Key](https://www.themoviedb.org/settings/api)
- A [Turso SQLite](https://turso.tech/) database URL & auth token
- *(Optional)* [Upstash Redis](https://upstash.com/) credentials for L1 scrape caching & rate limiting (degrades gracefully if omitted)

### Steps

1. **Clone the repository**
   ```bash
   git clone https://github.com/kaushal168/letterboxd-ott-stream-matcher.git
   cd letterboxd-ott-stream-matcher
   ```

2. **Install dependencies**
   ```bash
   npm install
   ```

3. **Configure environment variables**
   Create a `.env` file in the project root:
   ```env
   TMDB_API_KEY=your_tmdb_api_key
   TURSO_DATABASE_URL=your_turso_database_url
   TURSO_AUTH_TOKEN=your_turso_auth_token

   # Optional — L1 scrape cache & API rate limiting (Upstash Redis)
   UPSTASH_REDIS_REST_URL=your_upstash_redis_rest_url
   UPSTASH_REDIS_REST_TOKEN=your_upstash_redis_rest_token
   ```

4. **Initialize the database schema**
   ```bash
   node scripts/init-db.mjs
   ```

5. **Start the development server**
   ```bash
   npm run dev
   ```
   Open [http://localhost:3000](http://localhost:3000) in your browser.

---

## 🤝 Contributing & Feedback

Issues, feature ideas, and pull requests are welcome! If you'd like support for another country or streaming filter, feel free to open an issue or submit a PR.

---

### 🎥 Let's Connect

🎬 Plot twist: We're about to become mutuals. If you're a cinephile who loves trading recommendations as much as building tools, let's connect on **[Letterboxd (@kaushal16)](https://letterboxd.com/kaushal16)**!

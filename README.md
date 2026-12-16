# The Plot & Playlist

Discover, track and talk about books, movies and series.

**Status: Phase 4 (community) complete.**

- **Accounts:** sign up and log in with email and password, forgot-password links, change password in Settings.
- **Playlists:** create, share, like, reorder and annotate mixed lists of books, movies and series; 21 featured starter playlists; "Add to Playlist" on every title.
- **Story Vibe quiz** and a **For You** page with daily picks from your answers, shelves and ratings.
- Everything from earlier phases: the 273-title catalog with themed genre pages, search, shelves with progress, ratings and reviews, public or private profiles, reading goals, and the admin area.

| Part               | Technology                                                                       |
| ------------------ | -------------------------------------------------------------------------------- |
| Frontend + backend | Next.js 16 (React 19), JavaScript                                                |
| Database           | PostgreSQL + Drizzle ORM                                                         |
| Sign-in            | Auth.js v5: Google, Apple, email links, plus a developer login for local testing |
| Tests              | Vitest (unit), Playwright (end-to-end)                                           |
| CI                 | GitHub Actions: lint, tests, migrations, build                                   |

---

## 1. Run it on your computer

You need:

- **Node.js 20.9 or newer.** Download the LTS version from https://nodejs.org.
- **A PostgreSQL database.** Pick one:
  - **Docker Desktop** (https://docker.com/products/docker-desktop): the project starts the database for you.
  - **A free cloud database** from https://neon.tech: create a project and copy its connection string. No Docker needed.

Then, in a terminal inside this folder:

```bash
npm install                 # 1. install everything (first time only)
cp .env.example .env        # 2. create your settings file (Windows: copy .env.example .env)
```

Open `.env` and fill in:

- `AUTH_SECRET`: paste any long random text. Running `npx auth secret` generates one and saves it in a `.env.local` file, which also works.
- `ADMIN_EMAIL`: your own email. That account becomes an admin.
- If you use Neon, replace `DATABASE_URL` with your Neon string and set `DATABASE_SSL=true`.

```bash
npm run db:up               # 3. start the local database (skip if using Neon)
npm run setup               # 4. create the tables and add starter data
npm run dev                 # 5. start the app
```

Open **http://localhost:3000**. To sign in, go to **Sign up / Log in** and use the **Developer login** box with any email. Use your `ADMIN_EMAIL` to see the **Admin** page.

---

## 2. Everyday commands

| Command                            | What it does                                                                                                                                                                                                                 |
| ---------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `npm run dev`                      | Start the app with live reload                                                                                                                                                                                               |
| `npm run build` then `npm start`   | Production build and run                                                                                                                                                                                                     |
| `npm run lint` / `npm run format`  | Check / tidy the code                                                                                                                                                                                                        |
| `npm test`                         | Unit tests, plus database tests when `DATABASE_URL` is set                                                                                                                                                                   |
| `npm run test:e2e`                 | Browser tests. Run `npx playwright install chromium` once first                                                                                                                                                              |
| `npm run db:generate`              | After editing `db/schema.js`: create a new migration file                                                                                                                                                                    |
| `npm run db:migrate`               | Apply migrations to the database                                                                                                                                                                                             |
| `npm run db:seed`                  | Add starter data and the starter catalog (safe to repeat; never overwrites your edits)                                                                                                                                       |
| `npm run covers:sync`              | Fetch missing covers, synopses and years for the whole catalog (add `-- --retry` to retry ones that found nothing)                                                                                                           |
| `npm run catalog:grow`             | Add about 1,000 more titles (450 books, 300 movies, 250 series) from Open Library, OMDb and TVmaze — see section 4                                                                                                           |
| `npm run catalog:grow -- --genres` | Fill every genre tab evenly to about 40 titles of each kind; on Movies & Series the Hollywood and Bollywood sides separately (`--per-genre 60` for more)                                                                     |
| `npm run catalog:sort`             | Re-sort existing titles: mark Indian films/series (Bollywood side), un-mark ones that aren't, and add genres their source lists but they're missing. `-- --dry-run` previews; every change goes in `catalog-sort-report.csv` |
| `npm run catalog:genres`           | Tag existing titles with the newer genres (add `-- --dry-run` to preview first); only adds, never removes                                                                                                                    |
| `npm run phase5:setup`             | One-off after the Phase 5 migration: gives existing members the badges they've earned, and adds three starter events if there are none                                                                                       |
| `npm run catalog:missing`          | List titles without a synopsis and save them to `missing-synopsis.csv`                                                                                                                                                       |
| `npm run preview`                  | Build the fast production version and run it at http://localhost:3000 (what visitors get)                                                                                                                                    |
| `npm run user:role -- EMAIL admin` | Give an account a role (`admin`, `moderator` or `user`); the way to make admins on the live site                                                                                                                             |
| `npm run user:password -- EMAIL`   | Set the password for an account from the terminal (e.g. your admin account)                                                                                                                                                  |
| `npm run db:check`                 | Check the database connection step by step                                                                                                                                                                                   |
| `npm run db:studio`                | Browse the database in your browser                                                                                                                                                                                          |
| `npm run db:down`                  | Stop the local database                                                                                                                                                                                                      |

`GET /api/health` returns `{ "ok": true }` when the app can reach the database.

---

## 3. Accounts and sign-in

Members sign up at `/signup` with their name, email and a password (at least 8 characters, not a common one), and log in at `/login`.

- **Passwords** are stored as scrypt hashes, never as text. After 8 wrong passwords an account is paused for 15 minutes, and sign-ups and reset requests are limited per network.
- **Forgot password:** `/forgot-password` sends a link that works once, for one hour. With `AUTH_RESEND_KEY` and `EMAIL_FROM` set, it is emailed (via https://resend.com). Without them, the link is printed in the terminal, and on your own computer it is also shown on the page.
- **Changing a password** (Settings, or a reset link) signs the account out everywhere else.
- **Accounts without a password** (made with the developer login in earlier phases): set one with `npm run user:password -- you@example.com`, through Forgot password, or in Settings while signed in.
- **Admin:** on your computer, an account that signs up with the `ADMIN_EMAIL` address becomes an admin. On the live site that is switched off (anyone could sign up with your address first); instead run `npm run user:role -- you@example.com admin` (roles: `admin`, `moderator`, `user`).
- **Developer login** (`AUTH_DEV_LOGIN=true`): a folded-away box under the log-in form that signs in as any email without a password. Handy for testing; switched off automatically in production.
- **Google and Apple** sign-in are wired up for later. Their keys still work in `.env`, but the log-in page doesn't show their buttons yet.

---

## 4. Covers, details & the admin area

**Covers and details** come from free services:

| What                                                                  | Source       | Sign-up                                                                |
| --------------------------------------------------------------------- | ------------ | ---------------------------------------------------------------------- |
| Book covers, synopses, years                                          | Open Library | none                                                                   |
| Series posters, summaries, years                                      | TVmaze       | none                                                                   |
| Movie posters, plots, years, and **IMDb ratings** for movies & series | OMDb         | free key, **email only**                                               |
| (Optional) movies & series                                            | TMDB         | account + form; if a TMDB key is set it is used instead of OMDb/TVmaze |

To get your free OMDb key:

1. Go to https://www.omdbapi.com/apikey.aspx and choose **FREE (1,000 daily limit)**.
2. Enter your email, name and a short note about the project, then **Submit**.
3. Open the email from OMDb, **click the activation link** (the key won't work until you do), and copy the key.
4. In `.env`, set `OMDB_API_KEY="your-key"`, then restart the app.

Then fetch everything at once (about 4–5 minutes, mostly books):

```bash
npm run covers:sync
```

Or use **Admin → Overview → Sync next batch**, which does about 20 titles per click. Only empty fields are filled, so anything you type yourself is never overwritten.

**Growing the library.** `npm run catalog:grow` adds well-rated, popular titles with covers, synopses, creators and ratings, including Indian books, films and series. It needs `OMDB_API_KEY` in `.env` for movies (books and series need no key).

```bash
npm run catalog:grow                       # add up to 450 books, 300 movies, 250 series
npm run catalog:grow -- --dry-run          # show what would be added; changes nothing
npm run catalog:grow -- --only movies      # just one kind (books, movies or series)
npm run catalog:grow -- --movies 100       # change a target (also --books N, --series N)
npm run catalog:grow -- --more             # add another batch on top of what was grown before
npm run catalog:grow -- --genres           # even out every genre (Hollywood and Bollywood separately)
npm run catalog:sort -- --dry-run          # re-sort existing titles: preview first, then run without --dry-run
```

- The first run takes about 15–25 minutes (it downloads TVmaze's whole show list, ~140 MB, and reads book descriptions politely slowly).
- Targets are totals: running it again only fills what's missing, so it's safe to repeat. If OMDb's free 1,000-a-day limit runs out, run it again the next day to finish the movies.
- Answers are cached in `data/.grow-cache/` (not committed), so re-runs are fast. Delete that folder to fetch everything fresh.
- Titles already in the library are never duplicated or changed. Books are paired with their screen adaptations automatically.
- Restart the site afterwards (or wait 5 minutes) to see the new titles.

**Admin area** (`/admin`, admins only):

| Page       | What you can do                                                                                                                                    |
| ---------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| Overview   | Catalog counts, titles missing covers or synopses, and the sync button                                                                             |
| Titles     | Search and filter every title; open one to edit it                                                                                                 |
| Edit title | Change any field (genres, synopsis, cover address, cover colours, font and emblem with a live preview), fetch details for that title, or delete it |
| Add title  | Create a title by hand                                                                                                                             |
| Import     | Search Open Library or TMDB and add a title, with its cover and details, in one click; or add a book by ISBN                                       |

Changes appear on the site straight away.

## 4b. Emails and confirming addresses

Emails go through Resend when `AUTH_RESEND_KEY`, `EMAIL_FROM` and `SITE_URL` are set (see `.env.example`).
Without them, links are printed in the terminal, and shown on the page while developing.

- **Sign-up** sends a "Confirm your email" link (works once, for 24 hours; only a hash is stored).
  Until confirmed, members can browse, shelve, rate, take the quiz and make private playlists, but
  posting, commenting, written reviews, voting, joining challenges and public playlists need a confirmed
  email. A banner under the header has a "Resend email" button (1 a minute, 5 a day per account).
- **Forgot password** sends a reset link (works once, for 1 hour). Using it also confirms the email.
- Accounts made before this feature, and Google/Apple sign-ins, count as confirmed.

## 4b. Google Analytics

Off unless `NEXT_PUBLIC_GA_ID` (your `G-…` Measurement ID) is set in Vercel. When it is:

- The standard Google tag (gtag.js) is in the `<head>` of every page. Analytics is on by default: a
  notice says so with a **Turn off** button ("Cookie settings" in the footer changes it later). Turning
  it off, or a browser's Global Privacy Control signal, stops all sending and removes Google's cookies.
- Only the events and fields listed in `lib/analytics.js` can be sent. Names, emails, usernames and anything
  people write are never sent; addresses and page titles are cleaned (`/u/[user]`, `/playlists/[id]`,
  no reset tokens, no search words). Search words are only sent when they matched the catalogue and don't
  look like an email, phone number or web address.
- `/admin` is never tracked. `/cookies` explains all of this to visitors.
- Tests: `npm test` (rules) and `npm run test:e2e:analytics` (stop `npm run dev` first).

## 5. Project layout

```
app/                 pages and API routes (Next.js App Router)
  page.js            home
  books/[genre]/     Books genre pages (/books/horror …)
  movies/[genre]/    Movies & Series genre pages
  title/[slug]/      title pages (/title/the-silent-patient)
  search/            search results
  welcome/           sign-up / log-in
  signup/ login/     sign-up and log-in pages; forgot-password/ and reset-password/ for new passwords
  playlists/         playlist hub, playlists/[id] (view, edit, reorder) + actions.js
  quiz/              Story Vibe quiz + actions.js
  for-you/           personal recommendations
  profile/           "My Profile": forwards to /u/<your username>
  u/[username]/      profiles: overview, lists, history, reviews, badges, settings (+ u/actions.js)
  admin/             admin area: overview, titles, add/edit, import, users
  api/               auth, health, search, avatar/<userId> (profile photos)
  actions/           server actions (sign in / out, shelves, ratings & reviews)
components/          Header, Footer, Cover, TitleCard, Avatar, Stars, library/ (shelf, rating, review), profile/ (tabs)…
services/            business logic: catalog, library, profiles, accounts, playlists, quiz, recommend… (pages call these, never the DB directly)
lib/                 db connection, sessions, genre themes, cover styles, metadata lookups, shelf-rules (shelves, goals, usernames)
db/                  schema.js (all tables), migrations/, migrate.js, seed.js, import-catalog.js, sync-metadata.js
data/                starter catalog (imported by setup), starter playlists & posts (Phases 3–4)
public/img/          logo and genre scene artwork
tests/               unit/ (Vitest) and e2e/ (Playwright)
auth.js              sign-in configuration
```

The database schema already includes every table the full plan needs: users, titles, genres, shelves, reviews, playlists, posts, comments, clubs, challenges, events, badges, notifications, reports and more. Later phases add features, not tables.

---

## 6. Roadmap

| Phase | Scope                                                                                      | Status  |
| ----- | ------------------------------------------------------------------------------------------ | ------- |
| 0     | Foundation: app, database, sign-in, design system, tests, CI                               | ✅ Done |
| 1     | Catalog in the database, genre pages, title pages, search, cover sync, admin catalog tools | ✅ Done |
| 2     | Profiles, shelves, ratings & reviews, reading goal, stats                                  | ✅ Done |
| 3     | Email + password accounts, playlists, Story Vibe quiz, "For You" recommendations           | ✅ Done |
| 4     | Community: posts, comments, likes, clubs, follows, notifications                           | ✅ Done |
| 5     | Challenges, events, badges, Book-vs-Screen voting, where to read/watch                     | ✅ Done |
| 6     | Moderation, privacy pages, accessibility & performance, launch                             | Next    |

---

## 7. Notes

- **Never commit `.env`.** It holds your secrets, and `.gitignore` already excludes it.
- **`npm audit` warnings** come from developer tools (ESLint, drizzle-kit), not from code that runs on your live site.
- **Covers:** covers and posters come from Open Library, TVmaze and OMDb (and TMDB if you add a key). Their credits are in the footer; keep them there. TVmaze data is shared under CC BY-SA, which requires that credit.
- **Ratings:** members rate ½–5 stars. A title shows the community average once 5 or more people have rated it (movies and series show it out of 10, like before); until then the starter rating is shown. Ratings from suspended accounts don't count.
- **Profile photos** are shrunk to 256×256 and stored in the database (no file storage service needed). Uploads can be up to 5 MB.
- **Community:** members post (with an optional club, linked title, poll and spoiler blur), comment with one level of replies, like, save, vote, join clubs and follow each other. Everything is text only: nothing people type is ever run as code. Authors can edit and delete their own posts; moderators and admins can delete or hide anything. Posts by suspended accounts disappear from everyone else's view.
- **Posting limits** stop floods: 8 posts an hour (25 a day), 30 comments per 10 minutes, 200 likes/saves/votes per 10 minutes, 60 follows an hour, 20 reports a day. Someone who hits a limit sees how many minutes to wait.
- **Reports & moderation:** "Report" (in a post's ⋯ menu, under comments, and on profiles) sends a report to **Admin → Reports**, which moderators can open too (Account menu → Reports). Hiding a post or comment removes it for everyone except its author and the moderators, and closes its reports. To make someone a moderator: `npm run user:role -- their@email.com moderator`.
- **Notifications** cover likes, comments, replies and new followers. The bell shows how many are new; undoing a like or follow takes its notification back.
- **Challenges** (Community → Challenges) work on the honour system: progress comes from what members mark as Finished (or, for review challenges, the reviews they write). Only things logged inside the member's window count, each title counts once, and at most a few count per day. Kinds: finished titles (optionally by type and genre), book + adaptation pairs (bingo), different genres, and written reviews. Moderators and admins create and edit them in **Admin → Challenges**.
- **Events** (Community → Events): watch-alongs, read-alongs, book clubs with a reading schedule, release days and discussions. Members read or watch wherever they like and talk on the event page; while an event is live the discussion updates every 10 seconds. Book-club parts each have their own thread that opens on its date. "I'm going" members get a reminder notification in the hour before it starts (sent when their browser next checks for notifications, so no background job is needed). Staff create events in **Admin → Events**. Hosts (moderators and admins) also get **host controls** on each event page and in the admin list: start now, end now, extend or reopen, close or reopen the chat, open a book-club part early, edit, cancel and delete.
- **Book vs Screen** (`/book-vs-screen`, the home page and title pages): anyone signed in can vote, change or take back a vote. Results also show the split among people who've logged both the book and the adaptation as finished (once at least 3 have).
- **Badges** are earned automatically and never taken away. `npm run phase5:setup` gives existing members the badges they've already earned and adds three starter events.
- **Where to read or watch** on title pages: Open Library, WorldCat and Amazon for books; JustWatch for films and series. These are plain links. The visitor's country (from Vercel) only picks the regional site and is never stored.
- **Clubs** are created by the database migration (10 starter clubs). The community pages, like Playlists, are for signed-in members; signed-out visitors see a prompt to log in.
- **Privacy:** profiles are public by default. A private profile still shows its name and photo, but lists, history and reviews are hidden from everyone except the owner and admins/moderators. Ratings still count towards title averages; review text stays visible on title pages.
- **Database SSL:** the connection now passes SSL settings to the database driver directly, so the "SSL modes" security warning is gone. No `.env` change is needed.
- **Playlists** can hold up to 300 titles, and each member can have up to 100. Private playlists are visible only to their owner (and admins and moderators). The starter playlists belong to a built-in account, `@plotandplaylist`, which nobody can log in to. Admins and moderators can feature any public playlist from its page.
- **Recommendations** are worked out on the server from your Story Vibe answers, what you shelve and favourite, and how you rate (4–5 stars pulls a genre up, 1–2 pushes it down). Titles you've shelved or rated are never recommended. Picks are reshuffled slightly each day.
- **Speed:** `npm run dev` is for building: it compiles each page on first visit and skips optimisations, so it feels slower. `npm run preview` shows the real speed. Fonts are served by the site itself (no trip to Google), database connections are kept open for 4 minutes, and pages ask the database for things in parallel. A thin progress bar and a gentle fade make page changes feel smooth; devices set to "reduce motion" get no animation.
- **Caching:** the catalog is kept in memory for up to 5 minutes. Admin edits clear it instantly on the server that made them; if you later run several servers, the others catch up within 5 minutes.

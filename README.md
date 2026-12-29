# 2026 Tracker 🎯

Mobile-first task tracker for 2026 goals with three completion types.

## Features

- **📅 Daily tasks** — Track completing N days total (e.g., 300/365 days)
- **📊 Progress tasks** — Accumulate values toward a goal (e.g., 1M steps)
- **✅ One-time tasks** — Single completion actions
- **🧩 Incremental history edits** — Daily dates and progress values are added/removed as individual completion records (not full task rewrites)
- **🎮 Check-in wizard** — Daily review of all active tasks one-by-one
- **🏆 Completed section** — Track achieved goals separately
- **🔐 Twitch OAuth** — Login via Twitch account
- **🔗 Public profiles** — Share your progress via `/user/:userId` link
- **📱 PWA support** — Install as standalone app, works offline

## WebMCP

Open [2026 Tracker](https://2026.pepega.app/) over HTTPS and sign in with Twitch. Keep your own profile open. A browser agent with WebMCP support can discover the [task tools](public/llms.txt) in the tab. In ChatGPT Desktop, check **Site tools** in the built-in browser. The site works without WebMCP. Support depends on the client and its settings.

Start with `list_tasks`, then use `get_task` for the full history. For example, call `add_progress_value` with `{"taskId":"<goal UUID>","value":3500,"date":"2026-03-05"}` to add 3,500 steps for 5 March. Use today or an earlier date (UTC). The tracker stores an explicit date at noon UTC. Without a date it uses the current time. Check the history after a connection error. Repeating the call adds the value again.

Use `update_progress_value` with `taskId` and the `completionId` from `get_task` to correct a date, replace a value or do both. The entry keeps its ID and any field you omit.

The tools can create, edit and delete goals and manage check-ins for all three goal types. Close the task editor before asking the agent to make changes. Deletions need confirmation in the tab. Leaving your profile or signing out removes the tools. The public guide contains no account data.

## Tech Stack

### Frontend

- Vue 3 + Composition API + TypeScript
- Pinia for state management
- Vue Router 5 for SPA navigation
- vue-i18n for internationalization (en/ru)
- CSS Modules (no frameworks)
- Vitest for testing
- Vite + Rolldown for blazing fast builds
- vite-plugin-pwa for PWA support
- oxlint for linting
- husky for git hooks

### Backend

- Cloudflare Workers (serverless)
- Hono (web framework)
- D1 (SQLite database)
- Drizzle ORM
- Valibot (validation)

## App updates

In production, visible tabs check for updates every five minutes and when they regain visibility or reconnect. When a new service worker takes control, the app reloads automatically. It waits until you leave task creation, editing or check-in and pending store actions and WebMCP writes finish. The footer identifies the running build. Compare it with `/version.json` to check which build the server offers.

## Development

Use Node.js 26.15.1 and pnpm 12.31.0. TypeScript 6.0.3 is pinned for compatibility with `vue-tsc`. When upgrading MSW, refresh `public/mockServiceWorker.js` from the installed package before running the browser tests.

```bash
# Install dependencies
pnpm install

# Start Vite dev server (frontend only)
pnpm run dev

# Start Cloudflare Worker locally (full stack)
pnpm run dev:worker

# Build for production
pnpm run build

# Deploy to Cloudflare
pnpm run deploy

# Preview production build
pnpm run preview

# Run unit and Worker API tests (local D1)
pnpm run test

# Run browser tests (Playwright)
pnpm run test:browser

# Run tests with UI
pnpm run test:ui

# Run tests in watch mode
pnpm run test:watch

# Lint code
pnpm run lint

# Lint and auto-fix
pnpm run lint:fix

# Update all dependencies to latest versions
pnpm run update:all
```

### Database Commands

```bash
# Generate migrations and convert to wrangler format
pnpm run db:generate

# Apply migrations to local D1 database
pnpm run db:migrate

# Apply migrations to production D1
pnpm run db:migrate:prod

# Open Drizzle Studio to browse database
pnpm run db:studio
```

### Environment Variables

For local development, copy a `.env.example` to a `.env` file and set your Twitch credentials:

```bash
TWITCH_CLIENT_ID=your_twitch_client_id
TWITCH_CLIENT_SECRET=your_twitch_client_secret
```

For production, set secrets via Wrangler:

```bash
wrangler secret put TWITCH_CLIENT_ID
wrangler secret put TWITCH_CLIENT_SECRET
```

Get Twitch credentials at https://dev.twitch.tv/console

## Project Structure

```text
src/
├── __tests__/     # Service worker update tests
├── api/           # API client (ky-based)
├── components/    # Reusable Vue components
│   └── __tests__/ # Task menu browser test
├── composables/   # Vue composables (useLocale, etc.)
├── locales/       # i18n translations (en.ts, ru.ts)
├── models/        # Task types and shared validators
│   ├── calendar-date.ts # Calendar date validation
│   └── __tests__/ # Unit tests
├── pwa.ts         # Production service worker updates
├── stores/        # Pinia stores (task-store, auth-store)
├── test-utils/    # Browser test helpers and API mocks
├── utils/         # Shared text helpers
├── webmcp/        # Tool registration, schemas and tests
├── views/         # Page components (routed)
│   └── __tests__/ # Browser tests
├── router/        # Vue Router config
├── App.vue        # Root component
└── main.ts        # Entry point
worker/
├── __tests__/     # API tests with an isolated local D1 database
├── index.ts       # Hono app entry point (API + OAuth)
├── schemas.ts     # Request validation
├── task-routes.ts # Task API
├── utils.ts       # OAuth helpers
└── db/
    ├── schema.ts  # Drizzle schema (users, sessions, tasks)
    ├── queries.ts # Database and user queries
    └── task-queries.ts # Task and history queries
public/llms.txt    # Public guide for browser agents
drizzle/           # Generated SQL migrations
```

See [AGENTS.md](AGENTS.md) for AI coding agent instructions.

# AGENTS.md — 2026 Tracker

AI coding agents instructions for this project.

## Project Overview

Mobile-first SPA task tracker with three goal types:

- **Daily tasks** — complete N days total (e.g., 300/365 days)
- **Progress tasks** — accumulate value (e.g., 1,000,000 steps)
- **One-time tasks** — single completion

### Authentication

- **Twitch OAuth** — users login via Twitch
- **Session-based auth** — httpOnly cookies with D1 session storage
- **Public profiles** — users can share their progress via `/user/:userId` link

## Agent Guidelines

### Critical Evaluation

Before implementing any task:

1. **Evaluate rationality** — assess if the requested solution is optimal
2. **Identify alternatives** — if better approaches exist, present them to the user
3. **Flag potential issues** — point out if the proposed solution may cause problems

### Communication Rules

- **Never write praise or compliments** — they add no value
- **Never highlight what's done well** — focus only on issues
- **Report only problems** — identify bugs, edge cases, code smells, architectural concerns
- **Report controversial points** — flag debatable design decisions or unclear requirements
- **Be direct and critical** — challenge assumptions, suggest improvements

The user wants actionable feedback on issues, not positive reinforcement.

### Task Completion

A task is considered complete only when you have personally verified:

- **Functionality works** — tested the implementation
- **Tests pass** — all test suites run successfully
- **No linter errors** — code passes linting checks
- **No type errors** — TypeScript compilation succeeds
- **No runtime issues** — application runs without errors
- **Build succeeds** — `pnpm run build` completes without errors
- **Documentation updated** — AGENTS.md and README.md updated if changes affect them

Do not mark a task as done until you have checked all of these criteria.

### Documentation Maintenance

Keep project documentation up to date when making changes:

- **Update AGENTS.md** when architecture, workflows, or agent guidelines change
- **Update README.md** when commands, features, or tech stack change
- **Keep both files in sync** — if you add/remove/modify commands, update both files
- **Reflect structural changes** — new directories, removed modules, architectural shifts must be documented

Documentation is part of the task — outdated docs are a bug.

Changes that don't require documentation updates:

- Bug fixes that don't change public behavior
- Internal refactoring without architectural impact
- Styling/CSS adjustments
- Component implementation details that don't affect usage

### Documentation Verification (Per Iteration)

On each iteration, before marking task complete, verify:

- Project structure in docs matches actual directories
- New files/directories are documented
- Removed or renamed entities are updated in docs
- Data models in docs match actual [TypeScript interfaces](#data-models)
- API endpoints documented match actual [API routes](#api-endpoints)

If discrepancies found — fix them as part of the current task.

### Agent Knowledge Evolution (MUST)

You MUST update AGENTS.md if during work you discover:

- New patterns or best practices useful for future tasks
- Outdated or incorrect agent instructions
- Missing guidelines that would have helped complete the task
- Reusable solutions or workarounds worth documenting

This ensures continuous improvement of agent effectiveness across iterations.

## Tech Stack

### Frontend

- **Vue 3** — Composition API only, `<script setup lang="ts">`
- **TypeScript** — strict mode, ES2024 target
- **Pinia** — state management
- **Vue Router 5** — SPA routing
- **vue-i18n** — internationalization (en/ru locales)
- **CSS Modules** — component-scoped styles
- **ky** — HTTP client (fetch wrapper) for API requests
- **Vite** — build tool
- **vite-plugin-pwa** — PWA support (manifest + service worker)
- **Vitest** — testing framework
- **oxlint** — linting (via eslint-config-greenpie)
- **husky** — git hooks (pre-commit: lint → test → build → browser tests)

### Browser Support

Modern browsers only, no polyfills:

- **Chrome/Edge** — 133+ (required for Popover API `hint` state)
- **Firefox/Safari** — not supported for `popover="hint"` (falls back to `manual`)

### PWA Configuration

[Vite PWA](vite.config.ts) generates the production service worker with `autoUpdate`. [The app](src/pwa.ts) registers it directly to control when a tab reloads. A replacement worker takes control immediately. The first installation does not reload the page.

[The reload guard](src/main.ts) waits for task creation, editing, check-in, store actions and WebMCP writes to finish. Test updates with production builds on the same origin. The footer shows the build running in the tab. The server exposes the deployed build at `/version.json`.

### Backend

- **Cloudflare Workers** — serverless API runtime
- **Hono** — lightweight web framework
- **D1** — SQLite database (Cloudflare)
- **Drizzle ORM** — type-safe database queries
- **Valibot** — request validation

## Architecture

```text
Vue Components → Pinia Stores → API Client (ky) → Cloudflare Worker (Hono) → D1 (SQLite)
```

All data mutations go through Pinia actions. API client uses `ky` (fetch wrapper) with `/api` prefix to communicate with the backend.

### WebMCP

`UserProfileView.vue` registers tools once the signed-in user’s own profile and tasks load. It removes them on navigation away or sign-out. The Worker checks the session and compares the optional `X-Tracker-Owner` header with the signed-in user ID. The header alone grants no access.

Keep the tool descriptions in `public/llms.txt` in sync with `src/webmcp/task-tools.ts`. The registry prefers `window.toolManager` and falls back to `document.modelContext`. Both use the same validated actions.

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
│   └── __tests__/ # Unit tests for models
├── pwa.ts         # Production service worker updates
├── stores/        # Pinia stores (task-store, auth-store)
├── test-utils/    # Test utilities (MSW mocks, helpers)
├── utils/         # Utility functions (text.ts)
├── webmcp/        # Tool registration, schemas and tests
├── views/         # Page components (routed)
│   └── __tests__/ # Browser tests for views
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

### Testing Convention

- Tests live in `__tests__/` directories next to the code they test
- Unit tests: `*.test.ts`
- Browser tests (Playwright): `*.browser.test.ts`

### Browser Test Coverage

- [Task menu](src/components/__tests__/TaskCard.browser.test.ts) checks desktop alignment with the trigger.
- [Check-in](src/views/__tests__/ControlView.browser.test.ts) covers all three task types, skips and mixed sessions.
- [Task creation](src/views/__tests__/AddTaskView.browser.test.ts) covers all three task types and checks the title.
- [WebMCP](src/webmcp/__tests__/profile.browser.test.ts) covers profile access, input checks, dated progress and tool removal.

#### API Mocking

Browser tests use **MSW (Mock Service Worker)** for HTTP request interception.

- Setup: `startMockServer()` / `stopMockServer()` in `beforeAll`/`afterAll`
- Data management: `setMockTasks()`, `getMockTasksStorage()`, `resetMockStorage()`
- Fixed test date: `TEST_DATE = '2026-01-15'` for deterministic results
- Mock handlers in `src/test-utils/api-mocks.ts`

## Naming Conventions

| Entity | Convention | Example |
| ------ | ---------- | ------- |
| Files (TS, CSS) | kebab-case | `task-api.ts`, `task-store.ts` |
| Vue components | PascalCase | `TaskCard.vue`, `CheckInWizard.vue` |
| CSS modules | kebab-case | `task-card.module.css` |
| TypeScript types/interfaces | PascalCase | `Task`, `DailyTask` |
| Pinia stores | camelCase with "use" prefix | `useTaskStore` |
| CSS classes (in modules) | camelCase | `.taskCard`, `.progressBar` |

## Code Style

### Vue Components

```vue
<template>
  <!-- Single root element preferred -->
</template>

<script setup lang="ts">
  // 1. Imports
  import { ref, computed } from 'vue'
  import type { Task } from '@/models/task'

  // 2. Props & Emits (use destructuring with defaults)
  const { title, count = 0 } = defineProps<{
    title: string
    count?: number
  }>()
  const emit = defineEmits<Emits>()

  // 3. Composables & Stores
  const store = useTaskStore()

  // 4. Refs & Reactive
  const isLoading = ref(false)

  // 5. Computed
  const progress = computed(() => /* ... */)

  // 6. Functions
  function handleClick() { /* ... */ }
</script>

<style module>
  .container {
    /* mobile-first: base styles for mobile */
  }

  @media (min-width: 768px) {
    .container {
      /* tablet+ overrides */
    }
  }
</style>
```

### TypeScript

- Use `type` for unions, `interface` for objects
- Prefer discriminated unions for task types
- No `any`, use `unknown` if needed
- Use `satisfies` for type-safe object literals
- Use function declarations (`function foo() {}`) instead of arrow functions assigned to variables (`const foo = () => {}`) for named functions

### CSS

- Mobile-first approach (min-width media queries)
- CSS custom properties for theming in `:root`
- No CSS frameworks or UI libraries
- Use CSS modules (`$style.className`)

## Commands

```bash
# Frontend
pnpm run dev            # Start Vite dev server
pnpm run build          # Production build
pnpm run preview        # Preview production build

# Linting
pnpm run lint           # Run oxlint
pnpm run lint:fix       # Run oxlint with auto-fix

# Backend
pnpm run dev:worker     # Start Cloudflare Worker locally
pnpm run deploy         # Build & deploy to Cloudflare

# Database
pnpm run db:generate    # Generate migrations + convert to wrangler format
pnpm run db:migrate     # Apply migrations to local D1
pnpm run db:migrate:prod # Apply migrations to production D1
pnpm run db:studio      # Open Drizzle Studio

# Testing
pnpm run test           # Run unit and Worker API tests once
pnpm run test:browser   # Run browser tests (Playwright)
pnpm run test:ui        # Run tests with UI
pnpm run test:watch     # Run tests in watch mode

# Dependencies
pnpm run update:all    # Update all deps to latest versions (taze)
```

## Data Models

### Task Types (Discriminated Union)

```typescript
type TaskType = 'daily' | 'progress' | 'one-time'

interface BaseTask {
  id: string
  title: string
  description?: string
  type: TaskType
  createdAt: string      // ISO date
  updatedAt: string
  checkInEnabled: boolean
}

interface DailyTask extends BaseTask {
  type: 'daily'
  targetDays: number       // e.g., 300
  completedDates: string[] // ISO dates when completed
}

interface ProgressTask extends BaseTask {
  type: 'progress'
  targetValue: number      // e.g., 1000000
  currentValue: number     // accumulated
  completedValues: { id: number; date: string; value: number }[]
  unit: string             // e.g., "steps"
}

interface OneTimeTask extends BaseTask {
  type: 'one-time'
  completedAt?: string     // ISO date when done
}

type Task = DailyTask | ProgressTask | OneTimeTask
```

### Completion Logic

| Type | Completed When |
| ---- | -------------- |
| Daily | `completedDates.length >= targetDays` |
| Progress | `currentValue >= targetValue` |
| One-time | `completedAt` is set |

## Database Schema

### Tables

Tables can be found in `worker/db/schema.ts`.

### API Endpoints

#### Auth and User Settings

| Method | Endpoint | Description |
| ------ | -------- | ----------- |
| GET | `/api/auth/twitch` | Redirect to Twitch OAuth |
| GET | `/api/auth/twitch/callback` | OAuth callback handler |
| GET | `/api/auth/me` | Get current user (or null) |
| POST | `/api/auth/logout` | Logout, clear session |
| PATCH | `/api/users/me` | Update user settings (isPublic, language). Requires sign-in. |

#### Public Profile

| Method | Endpoint | Description |
| ------ | -------- | ----------- |
| GET | `/api/users/:userId/profile` | Get public user profile with tasks |

#### Task Routes (require auth)

| Method | Endpoint | Description |
| ------ | -------- | ----------- |
| GET | `/api/tasks` | Get all tasks |
| GET | `/api/tasks/:id` | Get single task |
| POST | `/api/tasks` | Create task |
| PUT | `/api/tasks/:id` | Update task metadata (not completion history) |
| DELETE | `/api/tasks/:id` | Delete task |
| POST | `/api/tasks/:id/checkin` | Record check-in |
| POST | `/api/tasks/:id/daily-completions` | Add a single daily completion date |
| DELETE | `/api/tasks/:taskId/daily-completions/:date` | Delete a single daily completion date |
| POST | `/api/tasks/:id/completions` | Add one value. An optional `date` (YYYY-MM-DD) sets noon UTC on that day. Future dates are invalid. Omit it to use the current time. |
| PATCH | `/api/tasks/:taskId/completions/:completionId` | Correct the date, value or both. The entry keeps its ID and any omitted fields. A supplied date follows the POST rules. |
| DELETE | `/api/tasks/:taskId/completions/:completionId` | Delete a single progress value |

`PUT /api/tasks/:id` must not be used to sync `completedDates` or `completedValues`; use the dedicated completion endpoints instead.

## Key Flows

### Check-in Flow (ControlView)

1. Load active (not completed) tasks
2. Show tasks one-by-one in wizard
3. For each task:
   - Show task info
   - Ask "Completed today?" (Yes/No)
   - If Yes + Progress task → ask for value input
   - Record check-in, update task
4. Next task or finish

### Task Creation

1. Enter title, optional description
2. Select type (daily/progress/one-time)
3. If daily → enter target days
4. If progress → enter target value + unit
5. Save to store → API (POST /api/tasks) → D1 database

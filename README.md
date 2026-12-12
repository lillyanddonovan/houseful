# houseful

**The home you run together.**

Houseful is a shared household task list that keeps the everyday work visible: who owns it, what it is worth, and how the work is really spread. One household, multiple accounts, shared tasks, points, fair-share insights and a playful kids’ corner.

Built with Next.js 16 (App Router), TypeScript, Tailwind CSS v4 and Supabase (Auth + Postgres + Row Level Security).

---

## What’s inside

- **Five clear tabs** — Areas, Calendar, Feed, Kids’ corner and Settings. Quick to scan, with detail one tap deeper.
- **Areas at a glance** — every space is a row on the home screen, showing its open jobs and a colour-changing attention bar with plain words underneath. Tap an area to see its tasks, when each was last cleaned, its rhythm and its points.
- **A time-boxed shortlist** — tell the Today card how long the household has (15, 30, 45 or 60 minutes) and it picks the jobs that need attention and still fit, with one-tap completion. The budget is saved on the household so every device sees the same plan; the shortlist itself is worked out in the browser, no AI.
- **Calendar** — a Monday-to-Sunday week that lays out what each day actually asks of you. Jobs are spread under a daily minute cap, overdue work rolls forward, and anything that does not fit moves to a lighter day.
- **Room setup wizard** — pick rooms as boxes, keep, rename and re-time the suggested starter jobs, then deal them like Fair Play cards. Each job can be given an effort, a rhythm and a current state (dirty to clean), and a room can be duplicated so a second bedroom starts with the same jobs. The wizard stays available from Areas and Settings after onboarding.
- **A two-week rhythm** — setup starts with a small set of liveable jobs, then layers in the next stages later. A routine review is prompted about every two months.
- **Automatic urgency** — priority is never typed in. Attention rises from the days since each job was last done compared with its rhythm, shown as a colour-changing bar. The same math rolls up to each room.
- **Recurring tasks** — daily, every X days, weekly, fortnightly, monthly, every X months, or annually. Completing a repeating job keeps the done history and spawns the next occurrence.
- **Shared ownership** — tasks can be assigned to one person or many. Open load is split evenly across assignees.
- **Honest credit** — points go to whoever marks a task complete, with completion attribution.
- **Feed and fair share** — Houseful posts a recap daily or weekly (or not at all), highlighting what each person finished and what needs the most attention. Members can share a finished job, heart each other’s posts, and see a this-week/all-time contribution list plus a fair-share summary.
- **Kids’ corner** — big chore cards, a star jar and a weekly goal. Kids need no separate login; grown-ups can complete chores on a child’s behalf and the stars still go to the child. The whole corner can be hidden from settings.
- **House rules** — admins control who can add, edit and complete tasks. Roles are owner, admin, adult and child.
- **Easy onboarding** — create a household or join one with a six-character invite code. Sign in with email/password or a magic link.
- **Preview mode** — with no Supabase credentials, the full app runs on sample data so you can explore every screen before wiring up a backend.

---

## Running locally

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

Without credentials the app opens in **preview mode** and `/app` is fully browsable using demo data. Mutations show a read-only notice.

### Available scripts

| Script | Purpose |
| --- | --- |
| `npm run dev` | Start the development server |
| `npm run build` | Production build |
| `npm run start` | Run the production build |
| `npm run lint` | ESLint |
| `npm run typecheck` | TypeScript, no emit |

---

## Connecting Supabase

1. Create a project at [supabase.com/dashboard](https://supabase.com/dashboard).
2. In the **SQL Editor**, run all six migrations in order:
   - `supabase/migrations/20261207000000_houseful_schema.sql` — tables, triggers, RPCs and Row Level Security policies.
   - `supabase/migrations/20261208000000_houseful_rooms_rhythm.sql` — rooms, recurring rhythms, derived attention, and setup/review fields.
   - `supabase/migrations/20261209000000_houseful_feed.sql` — the house feed, hearts and display preferences.
   - `supabase/migrations/20261210000000_houseful_events.sql` — lightweight household events and the activation funnel.
   - `supabase/migrations/20261211000000_houseful_daily_friction.sql` — the shared daily time budget (`households.plan_minutes`) and its `set_plan_minutes` RPC.
   - `supabase/migrations/20261212000000_houseful_feed_autopost.sql` — feed auto-post mode and hour, `mark_feed_autoposted()`, and the owner-only `reset_household()` RPC.
3. Copy `.env.example` to `.env.local` and fill in the values from
   **Project Settings → API**:

   ```bash
   NEXT_PUBLIC_SUPABASE_URL=https://your-project-ref.supabase.co
   NEXT_PUBLIC_SUPABASE_ANON_KEY=your-anon-or-publishable-key
   # or, for newer projects:
   # NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=your-publishable-key
   ```

4. In **Authentication → URL Configuration**, add the redirect URLs:
   - `http://localhost:3000/auth/callback`
   - `https://your-domain.com/auth/callback`

5. Restart `npm run dev`, then create your household at `/onboarding`.

Email/password works immediately. Magic links need email delivery configured in Supabase (the built-in sender is fine for testing).

### Database model

- `households` — one shared house, with task permission policies, an invite code, setup/review timestamps, feed frequency and auto-post mode, a kids’ corner visibility toggle and the shared daily time budget.
- `household_members` — people in the house. Child profiles can exist without a login (`user_id` is null).
- `rooms` — the spaces in a home, each with an emoji and sort order. Room attention is derived, not stored.
- `tasks` — title, notes, category, room, points, duration, frequency, status, due date, last-completed timestamp, creator and completer.
- `task_assignees` — many-to-many between tasks and members.
- `feed_posts` and `feed_hearts` — recaps, shared wins and the hearts left on them.
- `events` — small, append-only product events used to measure activation. Written through the signed-in Supabase client, never a service-role key.

Priority is derived from `last_completed_at` (or `created_at` for jobs never done) relative to `frequency_interval`/`frequency_unit`; there is no manual priority column in the UI. RLS keeps every household’s data private. The schema is structured so households can be treated as separate projects later without redesigning the core tables.

### Measuring activation

The north-star for the first-run work is **the share of households that complete at least three jobs in their first seven days**. The events migration includes a ready-to-run funnel query in its comments:

- cohort: households created in the last 28 days
- activation: completed tasks with `completed_at` inside the household’s first seven days
- output: households, `activated_1_job`, `activated_3_jobs` and the percentage

Events are best-effort. If the events migration has not been applied yet, the app keeps working and simply drops the event.

### Daily rhythm

The daily time budget is stored on the household (`households.plan_minutes`), not in browser storage, so the same household sees the same plan on a phone and a laptop. `null` means “plan the whole day”; `15`, `30`, `45` and `60` cap each day at that many minutes. Any member can change it through the `set_plan_minutes` RPC without gaining admin rights over the rest of the household record.

Completing a job is optimistic: it leaves the list immediately, the server write happens behind the scenes, and a short undo window restores it if the tap was accidental. Rescheduling is explicit — tap a job to move it to tomorrow or skip one cycle.

### Feed updates

Admins choose how finished jobs reach the feed: instantly as each one is completed, in one daily update at a chosen hour, or only when someone taps Share. The daily update is written when someone next opens the feed after that hour, so it needs no cron job or AI service. Separately, the household can still choose a daily, weekly or off recap rhythm.

### Starting fresh

The household owner can reset from **Settings → Start fresh**. This removes all areas, jobs, feed posts, events and other members, regenerates the invite code, and returns the owner to area setup. The signed-in account, owner profile and household record stay.

---

## Deploying to Vercel

1. Push this repository to GitHub.
2. Import it in Vercel.
3. Add the same Supabase environment variables in **Project Settings → Environment Variables**.
4. Add the production `/auth/callback` URL to Supabase’s redirect allowlist.
5. Deploy. The framework preset is detected automatically.

> Keep `NEXT_PUBLIC_SUPABASE_ANON_KEY` / `PUBLISHABLE_KEY` public — they are designed for the browser. Never put a service-role key in a `NEXT_PUBLIC_*` variable.

---

## Project structure

```text
src/
  app/
    app/            # authenticated app shell (my day, areas, house, feed, insights, kids, settings, setup)
    actions/        # server actions for household, task, room and feed mutations
    auth/callback/  # Supabase auth code exchange
    login/          # sign in / sign up / magic link
    onboarding/     # create or join a household
    setup/          # setup guide shown when Supabase is not configured
    page.tsx        # marketing landing page
  components/       # UI, task workspace, room wizard/planner, calendar, feed, kids, settings, auth
  lib/              # auth, data, analytics, quick-start, feed, permissions, demo data, room catalog, utils, constants, types
  proxy.ts          # Supabase session refresh
supabase/
  migrations/       # base schema, rooms/rhythms, feed/preferences, events, daily rhythm and feed auto-post/reset migrations
```

---

## Notes

- Points are credited to the person who completes a task; a child task completed by an adult credits the child.
- A shared task’s open points are split evenly across its assignees for load calculations.
- Attention, room pressure and the time-boxed shortlist are all calculated in the browser from task history — no AI service and no server round-trip.
- Feed recaps are built on the server from completion history when the chosen daily or weekly rhythm has elapsed; there is no AI summary service.
- Completing a repeating task keeps the completed row for history and spawns the next occurrence with copied assignees.
- One household per person for now; the schema leaves room for multiple households later.

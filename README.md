# houseful

**The home you run together.**

Houseful is a shared household task list that makes the invisible work visible: who owns it, what it is worth, and how the load is really spread. One household, multiple accounts, shared tasks, points, fair-share insights and a playful kids’ corner.

Built with Next.js 16 (App Router), TypeScript, Tailwind CSS v4 and Supabase (Auth + Postgres + Row Level Security).

---

## What’s inside

- **My day** — a time-budgeted shortlist plus only the tasks assigned to you, sorted by how warm each job is getting.
- **Rooms & rhythms** — every job lives in a room. The onboarding wizard suggests rooms and starter jobs, with editable frequencies and durations, and deals them out like Fair Play cards.
- **A two-week rhythm** — setup starts with a small set of liveable jobs, then layers in the next stages later. A routine review is prompted about every two months.
- **Daily shortlist** — pick 15, 30, 45 or 60 minutes and the app greedily fits the warmest jobs that fit. Worked out on the device, with no AI.
- **Automatic urgency** — priority is never typed in. Heat rises from the days since each job was last done compared with its rhythm. The same math rolls up to a room temperature.
- **Recurring tasks** — daily, every X days, weekly, fortnightly, monthly, every X months, or annually. Completing a repeating job keeps the done history and spawns the next occurrence.
- **The whole house** — the full shared list, grouped by today, coming up and anytime. Search, filter by person or room, and see unassigned work.
- **Shared ownership** — tasks can be assigned to one person or many. Open load is split evenly across assignees.
- **Honest credit** — points go to whoever marks a task complete, with completion attribution.
- **Fair-share insights** — completed points, open load, balance score, a seven-day series, a category breakdown and room temperature.
- **Kids’ corner** — big chore cards, a star jar and a weekly goal. Kids need no separate login; grown-ups can complete chores on a child’s behalf and the stars still go to the child.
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
2. In the **SQL Editor**, run both migrations in order:
   - `supabase/migrations/20261207000000_houseful_schema.sql` — tables, triggers, RPCs and Row Level Security policies.
   - `supabase/migrations/20261208000000_houseful_rooms_rhythm.sql` — rooms, recurring rhythms, derived heat, and setup/review fields.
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

- `households` — one shared house, with task permission policies, an invite code, and setup/review timestamps.
- `household_members` — people in the house. Child profiles can exist without a login (`user_id` is null).
- `rooms` — the spaces in a home, each with an emoji and sort order. Room temperature is derived, not stored.
- `tasks` — title, notes, category, room, points, duration, frequency, status, due date, last-completed timestamp, creator and completer.
- `task_assignees` — many-to-many between tasks and members.

Priority is derived from `last_completed_at` (or `created_at` for jobs never done) relative to `frequency_interval`/`frequency_unit`; there is no manual priority column in the UI. RLS keeps every household’s data private. The schema is structured so households can be treated as separate projects later without redesigning the core tables.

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
    app/            # authenticated app shell (my day, rooms, house, insights, kids, settings, setup)
    actions/        # server actions for household, task and room mutations
    auth/callback/  # Supabase auth code exchange
    login/          # sign in / sign up / magic link
    onboarding/     # create or join a household
    setup/          # setup guide shown when Supabase is not configured
    page.tsx        # marketing landing page
  components/       # UI, task workspace, room wizard/planner, shortlist, kids, settings, auth
  lib/              # auth, data, permissions, demo data, room catalog, utils, constants, types
  proxy.ts          # Supabase session refresh
supabase/
  migrations/       # base schema plus rooms/rhythms migration
```

---

## Notes

- Points are credited to the person who completes a task; a child task completed by an adult credits the child.
- A shared task’s open points are split evenly across its assignees for load calculations.
- Heat, room temperature and the daily shortlist are all calculated in the browser from task history — no AI service and no server round-trip.
- Completing a repeating task keeps the completed row for history and spawns the next occurrence with copied assignees.
- One household per person for now; the schema leaves room for multiple households later.

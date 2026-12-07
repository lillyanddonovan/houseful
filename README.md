# houseful

**The home you run together.**

Houseful is a shared household task list that makes the invisible work visible: who owns it, what it is worth, and how the load is really spread. One household, multiple accounts, shared tasks, points, fair-share insights and a playful kids’ corner.

Built with Next.js 16 (App Router), TypeScript, Tailwind CSS v4 and Supabase (Auth + Postgres + Row Level Security).

---

## What’s inside

- **My day** — a focused home screen showing only the tasks assigned to you.
- **The whole house** — the full shared list, grouped by today, coming up and anytime. Search, filter by person, and see unassigned work.
- **Shared ownership** — tasks can be assigned to one person or many. Open load is split evenly across assignees.
- **Honest credit** — points go to whoever marks a task complete, with completion attribution.
- **Fair-share insights** — completed points, open load, balance score, a seven-day series and a category breakdown.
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
2. In the **SQL Editor**, run the migration at
   `supabase/migrations/20261207000000_houseful_schema.sql`.
   It creates the tables, triggers, RPCs and Row Level Security policies.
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

- `households` — one shared house, with task permission policies and an invite code.
- `household_members` — people in the house. Child profiles can exist without a login (`user_id` is null).
- `tasks` — title, notes, category, priority, points, status, due date, creator and completer.
- `task_assignees` — many-to-many between tasks and members.

RLS keeps every household’s data private. The schema is structured so households can be treated as separate projects later without redesigning the core tables.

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
    app/            # authenticated app shell (my day, house, insights, kids, settings)
    actions/        # server actions for household and task mutations
    auth/callback/  # Supabase auth code exchange
    login/          # sign in / sign up / magic link
    onboarding/     # create or join a household
    setup/          # setup guide shown when Supabase is not configured
    page.tsx        # marketing landing page
  components/       # UI, task workspace, kids corner, settings, onboarding, auth
  lib/              # auth, data, permissions, demo data, utils, constants, types
  proxy.ts          # Supabase session refresh
supabase/
  migrations/       # schema, RLS, triggers and onboarding RPCs
```

---

## Notes

- Points are credited to the person who completes a task; a child task completed by an adult credits the child.
- A shared task’s open points are split evenly across its assignees for load calculations.
- One household per person for now; the schema leaves room for multiple households later.

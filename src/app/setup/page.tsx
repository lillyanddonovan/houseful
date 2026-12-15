import Link from "next/link";
import {
  ArrowRight,
  CheckCircle2,
  Circle,
  Database,
  KeyRound,
  Terminal,
} from "lucide-react";
import { Logo } from "@/components/logo";
import { ButtonLink } from "@/components/ui";
import { isSupabaseConfigured } from "@/lib/supabase/config";

export const metadata = { title: "Connect Supabase" };

function Step({
  done,
  step,
  title,
  children,
  icon,
}: {
  done?: boolean;
  step: string;
  title: string;
  children: React.ReactNode;
  icon: React.ReactNode;
}) {
  return (
    <li className="relative flex gap-4 pb-6 last:pb-0">
      <div className="flex flex-col items-center">
        <span
          className={
            done
              ? "flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-teal text-white"
              : "flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-line bg-paper text-teal"
          }
        >
          {done ? <CheckCircle2 className="h-4.5 w-4.5" /> : icon}
        </span>
        <span className="mt-1 w-px flex-1 bg-line last:hidden" />
      </div>
      <div className="min-w-0 flex-1 pt-0.5">
        <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-muted">
          Step {step}
        </p>
        <h2 className="mt-0.5 font-display text-lg font-medium tracking-[-0.015em] text-deep">
          {title}
        </h2>
        <div className="mt-1.5 text-[12px] leading-6 text-muted">{children}</div>
      </div>
    </li>
  );
}

export default function SetupPage() {
  const configured = isSupabaseConfigured();

  return (
    <main className="min-h-dvh bg-canvas">
      <div className="mx-auto w-full max-w-3xl px-4 py-10 sm:px-6 sm:py-14">
        <Logo href="/" />

        <div className="mt-10 flex flex-col gap-4 rounded-[26px] border border-line bg-paper p-6 shadow-soft sm:p-8">
          <span className="inline-flex w-fit items-center gap-1.5 rounded-full bg-[#f6f0e3] px-3 py-1 text-[10px] font-semibold uppercase tracking-[0.16em] text-[#7c6744]">
            {configured ? "Almost ready" : "Setup needed"}
          </span>
          <h1 className="font-display text-[clamp(2rem,4vw,2.8rem)] font-medium leading-[1.05] tracking-[-0.035em] text-deep">
            {configured
              ? "Supabase is connected."
              : "Let’s connect your house."}
          </h1>
          <p className="max-w-xl text-[13px] leading-6 text-muted">
            {configured
              ? "Your environment variables are set. If pages still fail, make sure all six Houseful migrations have been run in your Supabase project."
              : "Houseful needs a Supabase project for sign-in and the shared database. Add two environment variables, run six SQL files, and you are in."}
          </p>
          {!configured && (
            <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
              <ButtonLink href="/app" size="sm">
                Preview the app
                <ArrowRight className="h-3.5 w-3.5" />
              </ButtonLink>
              <p className="text-[11px] text-muted">
                Explore every screen with sample data — no account needed.
              </p>
            </div>
          )}
        </div>

        <div className="mt-6 rounded-[26px] border border-line bg-paper p-6 shadow-soft sm:p-8">
          <ol>
            <Step
              step="1"
              title="Create a Supabase project"
              icon={<Database className="h-4 w-4" />}
              done={configured}
            >
              Head to{" "}
              <a
                href="https://supabase.com/dashboard"
                target="_blank"
                rel="noreferrer"
                className="font-medium text-teal underline-offset-2 hover:underline"
              >
                supabase.com/dashboard
              </a>{" "}
              and create a project. Give it a name like{" "}
              <span className="font-medium text-deep">houseful</span>.
            </Step>

            <Step
              step="2"
              title="Run the database migrations"
              icon={<Terminal className="h-4 w-4" />}
            >
              Open the SQL Editor in Supabase and run these six files in
              order. The first creates the tables, security policies and
              onboarding functions:
              <code className="mt-2 block rounded bg-wash px-1.5 py-0.5 font-mono text-[11px] text-deep">
                supabase/migrations/20261207000000_houseful_schema.sql
              </code>
              <span className="mt-2 block">
                The second adds areas, recurring rhythms, automatic attention
                and the setup/review fields:
              </span>
              <code className="mt-2 block rounded bg-wash px-1.5 py-0.5 font-mono text-[11px] text-deep">
                supabase/migrations/20261208000000_houseful_rooms_rhythm.sql
              </code>
              <span className="mt-2 block">
                The third adds the house feed, hearts and display preferences:
              </span>
              <code className="mt-2 block rounded bg-wash px-1.5 py-0.5 font-mono text-[11px] text-deep">
                supabase/migrations/20261209000000_houseful_feed.sql
              </code>
              <span className="mt-2 block">
                The fourth adds lightweight household events and the activation
                funnel:
              </span>
              <code className="mt-2 block rounded bg-wash px-1.5 py-0.5 font-mono text-[11px] text-deep">
                supabase/migrations/20261210000000_houseful_events.sql
              </code>
              <span className="mt-2 block">
                The fifth adds the shared daily time budget and its
                <span className="font-mono text-[11px] text-deep">
                  {" "}set_plan_minutes{" "}
                </span>
                function:
              </span>
              <code className="mt-2 block rounded bg-wash px-1.5 py-0.5 font-mono text-[11px] text-deep">
                supabase/migrations/20261211000000_houseful_daily_friction.sql
              </code>
              <span className="mt-2 block">
                The sixth adds feed auto-posting controls and the owner-only
                household reset:
              </span>
              <code className="mt-2 block rounded bg-wash px-1.5 py-0.5 font-mono text-[11px] text-deep">
                supabase/migrations/20261212000000_houseful_feed_autopost.sql
              </code>
            </Step>

            <Step
              step="3"
              title="Add your environment variables"
              icon={<KeyRound className="h-4 w-4" />}
              done={configured}
            >
              In Supabase, go to{" "}
              <span className="font-medium text-deep">
                Project Settings → API
              </span>
              . Copy the project URL and anon/publishable key into{" "}
              <code className="rounded bg-wash px-1.5 py-0.5 font-mono text-[11px] text-deep">
                .env.local
              </code>
              :
              <pre className="mt-2 overflow-x-auto rounded-xl bg-deep px-4 py-3 text-[11px] leading-5 text-[#eaf0f0]">
{`NEXT_PUBLIC_SUPABASE_URL=https://your-project.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=your-anon-key`}
              </pre>
              <p className="mt-2">
                Also add these to your Vercel project settings before deploying.
              </p>
            </Step>

            <Step
              step="4"
              title="Restart and sign in"
              icon={<ArrowRight className="h-4 w-4" />}
            >
              Restart the dev server, then create a household. If you have
              already done all of this,{" "}
              <Link
                href="/login"
                className="font-medium text-teal underline-offset-2 hover:underline"
              >
                go to sign in
              </Link>
              .
            </Step>
          </ol>
        </div>

        <div className="mt-6 flex flex-col items-start justify-between gap-3 rounded-2xl bg-mist/60 px-4 py-3.5 text-[11px] text-muted sm:flex-row sm:items-center">
          <p className="inline-flex items-center gap-2">
            <Circle className="h-2.5 w-2.5 fill-teal text-teal" />
            {configured
              ? "Environment variables detected."
              : "The app runs, but auth and data stay dormant until this is done."}
          </p>
          <ButtonLink href="/" variant="ghost" size="sm">
            Back to home
          </ButtonLink>
        </div>
      </div>
    </main>
  );
}

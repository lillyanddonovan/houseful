"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  ArrowRight,
  Check,
  Loader2,
  Sparkles,
} from "lucide-react";
import { startWithThreeJobsAction } from "@/app/actions/quick-start";
import { QUICK_START_JOBS, QUICK_START_TOTALS } from "@/lib/quick-start";
import { formatMinutes } from "@/lib/utils";

/**
 * The empty first run used to be a link into a long setup wizard. This card
 * makes the first useful moment a single tap: three areas, three jobs, all due
 * today, already assigned to the person setting up the house.
 */
export function QuickStart({ householdName }: { householdName: string }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  const start = () => {
    if (pending) return;
    setError(null);
    startTransition(async () => {
      const result = await startWithThreeJobsAction();
      if (result?.error) {
        setError(result.error);
        return;
      }
      router.refresh();
    });
  };

  return (
    <section className="overflow-hidden rounded-[26px] border border-line bg-paper shadow-soft">
      <div className="grid gap-0 md:grid-cols-[1.05fr_0.95fr]">
        <div className="bg-deep p-5 text-white sm:p-6">
          <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-seaglass">
            First run
          </p>
          <h2 className="mt-2 font-display text-2xl font-medium leading-tight tracking-[-0.03em]">
            Start {householdName} with three tasks today.
          </h2>
          <p className="mt-2 text-[12.5px] leading-6 text-white/80">
            Set up three small areas and put one task in each, all due today. A
            couple more arrive each day for the first week, so there is always
            something small to keep the rhythm going. Each task comes back
            weekly, not daily.
          </p>
          <p className="mt-2 text-[11.5px] leading-5 text-white/75">
            This is the smallest start. To choose your own tasks, open area setup
            and tick as many as you like. We spread them across the first month,
            with no more than three a day in the first week.
          </p>
          <div className="mt-4 flex flex-wrap items-center gap-2 text-[11px] text-white/85">
            <span className="inline-flex items-center gap-1 rounded-full bg-white/10 px-2.5 py-1">
              <Check className="h-3 w-3" strokeWidth={3} />
              3 areas
            </span>
            <span className="inline-flex items-center gap-1 rounded-full bg-white/10 px-2.5 py-1">
              {QUICK_START_TOTALS.points} pts
            </span>
            <span className="inline-flex items-center gap-1 rounded-full bg-white/10 px-2.5 py-1">
              {formatMinutes(QUICK_START_TOTALS.minutes)} today
            </span>
            <span className="inline-flex items-center gap-1 rounded-full bg-white/10 px-2.5 py-1">
              2 more each day
            </span>
          </div>
        </div>

        <div className="p-5 sm:p-6">
          <ul className="space-y-2.5">
            {QUICK_START_JOBS.map((job) => (
              <li key={job.title} className="flex items-center gap-3">
                <span
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-wash text-lg"
                  aria-hidden="true"
                >
                  {job.roomEmoji}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[12.5px] font-semibold text-deep">
                    {job.title}
                  </p>
                  <p className="text-[10.5px] text-muted">
                    {job.roomName} · {formatMinutes(job.durationMinutes)} ·{" "}
                    {job.points} pts
                  </p>
                </div>
                <Check
                  className="h-4 w-4 shrink-0 text-seaglass"
                  strokeWidth={3}
                />
              </li>
            ))}
          </ul>

          {error && (
            <p
              role="alert"
              className="mt-3 rounded-xl bg-[#f7eae5] px-3 py-2 text-[12px] leading-5 text-[#98543f]"
            >
              {error}
            </p>
          )}

          <button
            type="button"
            onClick={start}
            disabled={pending}
            className="mt-4 inline-flex h-11 w-full items-center justify-center gap-2 rounded-2xl bg-teal px-4 text-sm font-semibold text-white shadow-soft transition-colors hover:bg-[#557d7f] disabled:opacity-60"
          >
            {pending ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Sparkles className="h-4 w-4" />
            )}
            {pending ? "Setting up your house…" : "Start with 3 today"}
          </button>
          <Link
            href="/app/setup"
            className="mt-2 flex min-h-11 items-center justify-center gap-1.5 rounded-2xl px-4 text-[12px] font-semibold text-muted transition-colors hover:text-deep"
          >
            Choose your own tasks
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      </div>
    </section>
  );
}

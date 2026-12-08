"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ArrowRight, RefreshCw, Sparkles } from "lucide-react";

export function HouseholdNudges({
  setupComplete,
  reviewDue,
}: {
  setupComplete: boolean;
  reviewDue: boolean;
}) {
  const pathname = usePathname();
  const showSetup = !setupComplete && pathname !== "/app/setup";
  const showReview = reviewDue && pathname !== "/app/rooms";

  if (!showSetup && !showReview) return null;

  return (
    <div className="mb-5 space-y-2">
      {showSetup && (
        <Link
          href="/app/setup"
          className="flex items-center gap-3 rounded-2xl border border-[#d8e4e3] bg-[#eef4f3] px-4 py-3 text-[11.5px] text-deep transition-colors hover:border-seaglass"
        >
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-paper text-teal">
            <Sparkles className="h-4 w-4" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block font-semibold">
              Set up the rooms in your house.
            </span>
            <span className="block text-[10.5px] text-muted">
              Pick the spaces, keep the starter jobs, and deal the cards between
              the adults.
            </span>
          </span>
          <ArrowRight className="h-3.5 w-3.5 shrink-0 text-teal" />
        </Link>
      )}
      {showReview && (
        <Link
          href="/app/rooms"
          className="flex items-center gap-3 rounded-2xl border border-[#e4d3ae] bg-[#f6f0e3] px-4 py-3 text-[11.5px] text-[#7c6744] transition-colors hover:border-[#d3a35d]"
        >
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-paper text-[#7c6744]">
            <RefreshCw className="h-4 w-4" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block font-semibold">
              It has been a couple of months. Time for a rhythm check.
            </span>
            <span className="block text-[10.5px] text-[#8a7350]">
              Review the rooms, retire what no longer fits, and layer in what is
              missing.
            </span>
          </span>
          <ArrowRight className="h-3.5 w-3.5 shrink-0" />
        </Link>
      )}
    </div>
  );
}

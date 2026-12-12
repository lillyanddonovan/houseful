"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ArrowRight, Layers, RefreshCw, Sparkles } from "lucide-react";

export function HouseholdNudges({
  setupComplete,
  layerDue,
  reviewDue,
  hasAreas,
}: {
  setupComplete: boolean;
  layerDue: boolean;
  reviewDue: boolean;
  hasAreas: boolean;
}) {
  const pathname = usePathname();
  // On the empty home screen the QuickStart card is already the call to action.
  const showSetup =
    !setupComplete &&
    pathname !== "/app/setup" &&
    !(pathname === "/app" && !hasAreas);
  const showLayer = layerDue && pathname !== "/app/areas";
  const showReview = reviewDue && pathname !== "/app/areas";

  if (!showSetup && !showLayer && !showReview) return null;

  return (
    <div className="mb-5 space-y-2">
      {showSetup && (
        <Link
          href={hasAreas ? "/app/setup" : "/app"}
          className="flex items-center gap-3 rounded-2xl border border-[#d8e4e3] bg-[#eef4f3] px-4 py-3 text-[11.5px] text-deep transition-colors hover:border-seaglass"
        >
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-paper text-teal">
            <Sparkles className="h-4 w-4" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block font-semibold">
              {hasAreas
                ? "Set up the areas in your house."
                : "Start with three jobs."}
            </span>
            <span className="block text-[10.5px] text-muted">
              {hasAreas
                ? "Pick the spaces, keep the starter jobs, and share them out across the household."
                : "Add three small jobs due today, then tick them off. It takes a minute."}
            </span>
          </span>
          <ArrowRight className="h-3.5 w-3.5 shrink-0 text-teal" />
        </Link>
      )}
      {showLayer && (
        <Link
          href="/app/areas"
          className="flex items-center gap-3 rounded-2xl border border-[#d8e4e3] bg-[#eef4f3] px-4 py-3 text-[11.5px] text-deep transition-colors hover:border-seaglass"
        >
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-paper text-teal">
            <Layers className="h-4 w-4" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block font-semibold">
              The first week is done. Layer in the next jobs.
            </span>
            <span className="block text-[10.5px] text-muted">
              Your starter rhythm is running. Open the areas to add the next
              round, one room at a time.
            </span>
          </span>
          <ArrowRight className="h-3.5 w-3.5 shrink-0 text-teal" />
        </Link>
      )}
      {showReview && (
        <Link
          href="/app/areas"
          className="flex items-center gap-3 rounded-2xl border border-[#e4d3ae] bg-[#f6f0e3] px-4 py-3 text-[11.5px] text-[#7c6744] transition-colors hover:border-[#d3a35d]"
        >
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-paper text-[#7c6744]">
            <RefreshCw className="h-4 w-4" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block font-semibold">
              It has been a couple of months. Time for a rhythm check.
            </span>
            <span className="block text-[10.5px] text-[#7c6744]">
              Review the areas, retire what no longer fits, and layer in what is
              missing.
            </span>
          </span>
          <ArrowRight className="h-3.5 w-3.5 shrink-0" />
        </Link>
      )}
    </div>
  );
}

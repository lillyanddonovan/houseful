"use client";

import { useEffect } from "react";
import Link from "next/link";
import { RefreshCw } from "lucide-react";

export default function AppError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    // Keep the detail in the console for debugging; the UI stays calm.
    console.error(error);
  }, [error]);

  return (
    <div className="mx-auto mt-10 max-w-md rounded-[26px] border border-line bg-paper p-6 text-center shadow-soft">
      <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-teal">
        Something slipped
      </p>
      <h1 className="mt-1 font-display text-2xl font-medium tracking-[-0.02em] text-deep">
        We couldn&rsquo;t load this part of the house.
      </h1>
      <p className="mt-2 text-[12px] leading-5 text-muted">
        Your jobs are safe. Try again in a moment, or head back to the areas.
      </p>
      <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
        <button
          type="button"
          onClick={reset}
          className="inline-flex h-10 items-center gap-2 rounded-2xl bg-deep px-4 text-[13px] font-medium text-white transition-colors hover:bg-ink"
        >
          <RefreshCw className="h-4 w-4" />
          Try again
        </button>
        <Link
          href="/app"
          className="inline-flex h-10 items-center rounded-2xl border border-line bg-paper px-4 text-[13px] font-medium text-deep transition-colors hover:border-seaglass hover:bg-wash"
        >
          Back to areas
        </Link>
      </div>
    </div>
  );
}

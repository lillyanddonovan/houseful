"use client";

import { useState } from "react";
import { Check, Copy, Users } from "lucide-react";

/**
 * Invites used to live only inside Settings. A solo household sees this card on
 * the home screen from day one, right beside the first jobs.
 */
export function InvitePrompt({
  inviteCode,
  householdName,
}: {
  inviteCode: string;
  householdName: string;
}) {
  const [copied, setCopied] = useState(false);
  const code = inviteCode.toUpperCase();

  const copy = async () => {
    if (!navigator.clipboard) return;
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2200);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-[#d8e4e3] bg-[#eef4f3] px-4 py-3">
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-paper text-teal">
        <Users className="h-4 w-4" />
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-[11.5px] font-semibold text-deep">
          {householdName} works better with your people.
        </p>
        <p className="text-[11px] text-muted">
          Share the invite code so everyone sees the same tasks and points.
        </p>
      </div>
      <button
        type="button"
        onClick={copy}
        className="inline-flex min-h-11 shrink-0 items-center gap-2 rounded-xl border border-line bg-paper px-3 text-[11.5px] font-semibold text-deep transition-colors hover:border-seaglass sm:min-h-9"
        aria-label={`Copy invite code ${code}`}
      >
        <code className="font-mono tracking-[0.14em]">{code}</code>
        {copied ? (
          <Check className="h-3.5 w-3.5 text-teal" />
        ) : (
          <Copy className="h-3.5 w-3.5 text-muted" />
        )}
      </button>
    </div>
  );
}

"use client";

import { useActionState, useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  CalendarDays,
  Check,
  Loader2,
  Plus,
  Trash2,
} from "lucide-react";
import {
  createVacationAction,
  deleteVacationAction,
} from "@/app/actions/vacations";
import type { ActionState, HouseholdMember, HouseholdVacation } from "@/lib/types";
import {
  addDays,
  cn,
  toDateKey,
} from "@/lib/utils";
import { describeVacation, upcomingVacations } from "@/lib/vacations";
import { Button, Field, inputClass, selectClass } from "@/components/ui";

function Message({ state }: { state: ActionState }) {
  if (!state?.error && !state?.success) return null;
  return (
    <p
      role="status"
      className={cn(
        "rounded-xl px-3.5 py-2.5 text-[11.5px] leading-5",
        state.error
          ? "bg-[#f7eae5] text-[#98543f]"
          : "bg-[#e7f0ef] text-[#3f6668]",
      )}
    >
      {state.error ?? state.success}
    </p>
  );
}

export function TimeAwayCard({
  vacations,
  members,
  canManage,
  ready,
}: {
  vacations: HouseholdVacation[];
  members: HouseholdMember[];
  canManage: boolean;
  ready: boolean;
}) {
  const router = useRouter();
  const [state, formAction, pending] = useActionState(
    createVacationAction,
    null,
  );
  const [removePending, startRemove] = useTransition();
  const [removingId, setRemovingId] = useState<string | null>(null);
  const [startsOn, setStartsOn] = useState(toDateKey(new Date()));
  const [endsOn, setEndsOn] = useState(
    toDateKey(addDays(new Date(), 7)),
  );

  useEffect(() => {
    if (state?.success) router.refresh();
  }, [state, router]);

  const upcoming = upcomingVacations(vacations);

  const remove = (vacationId: string) => {
    if (!window.confirm("Remove this time away? The jobs stay where they are.")) {
      return;
    }
    setRemovingId(vacationId);
    startRemove(async () => {
      const result = await deleteVacationAction(vacationId);
      setRemovingId(null);
      if (result?.error) return;
      router.refresh();
    });
  };

  if (!ready) {
    return (
      <p className="rounded-xl border border-dashed border-seaglass bg-wash/70 px-3.5 py-2.5 text-[11px] leading-5 text-muted">
        Time away needs the latest database update. An admin can run the newest
        Supabase migration to switch it on.
      </p>
    );
  }

  return (
    <div className="space-y-4">
      <p className="text-[11.5px] leading-5 text-muted">
        Set a date range for the whole house or one person. Jobs due inside it
        move to the first day back, and urgent jobs only the away person owns go
        to the adult with the lightest load.
      </p>

      {upcoming.length > 0 && (
        <ul className="space-y-2">
          {upcoming.map((vacation) => (
            <li
              key={vacation.id}
              className="flex items-center justify-between gap-3 rounded-xl border border-line bg-wash px-3.5 py-2.5"
            >
              <div className="min-w-0">
                <p className="truncate text-[12px] font-semibold text-deep">
                  {describeVacation(vacation, members)}
                </p>
                <p className="mt-0.5 text-[10px] text-muted">
                  {vacation.member_id
                    ? "Individual time away"
                    : "Whole household time away"}
                </p>
              </div>
              {canManage && (
                <button
                  type="button"
                  onClick={() => remove(vacation.id)}
                  disabled={removePending && removingId === vacation.id}
                  aria-label={`Remove time away ${describeVacation(vacation, members)}`}
                  className="tap-target flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-muted transition-colors hover:bg-[#f5eae6] hover:text-clay"
                >
                  {removePending && removingId === vacation.id ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Trash2 className="h-3.5 w-3.5" />
                  )}
                </button>
              )}
            </li>
          ))}
        </ul>
      )}

      {canManage ? (
        <form action={formAction} className="space-y-3">
          <Field label="Who is away?" htmlFor="vacation-member">
            <select
              id="vacation-member"
              name="memberId"
              className={cn(selectClass, "h-10 text-[12px]")}
              defaultValue=""
            >
              <option value="">Whole household</option>
              {members.map((person) => (
                <option key={person.id} value={person.id}>
                  {person.emoji} {person.display_name}
                </option>
              ))}
            </select>
          </Field>

          <div className="grid grid-cols-2 gap-3">
            <Field label="First day" htmlFor="vacation-start">
              <input
                id="vacation-start"
                type="date"
                name="startsOn"
                required
                value={startsOn}
                onChange={(event) => setStartsOn(event.target.value)}
                className={cn(inputClass, "h-10 text-[12px]")}
              />
            </Field>
            <Field label="Last day" htmlFor="vacation-end">
              <input
                id="vacation-end"
                type="date"
                name="endsOn"
                required
                min={startsOn}
                value={endsOn}
                onChange={(event) => setEndsOn(event.target.value)}
                className={cn(inputClass, "h-10 text-[12px]")}
              />
            </Field>
          </div>

          <Message state={state} />
          <Button type="submit" size="sm" disabled={pending}>
            {pending ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : state?.success ? (
              <Check className="h-4 w-4" />
            ) : (
              <Plus className="h-4 w-4" />
            )}
            Set time away
          </Button>
          <p className="flex items-center gap-1.5 text-[11px] leading-4 text-muted">
            <CalendarDays className="h-3 w-3 shrink-0 text-teal" />
            Jobs already done stay in the history. Nothing is deleted.
          </p>
        </form>
      ) : (
        <p className="text-[11.5px] leading-5 text-muted">
          An admin can set time away for the house or for one person.
        </p>
      )}
    </div>
  );
}

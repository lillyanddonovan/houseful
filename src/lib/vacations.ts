import type { HouseholdMember, HouseholdVacation, Task } from "@/lib/types";
import { rolloutDueDates } from "@/lib/rollout";
import {
  addDays,
  formatDate,
  parseDateOnly,
  pointShare,
  taskHeat,
  toDateKey,
} from "@/lib/utils";

export type VacationMove = {
  taskId: string;
  dueDate: string;
  assigneeIds?: string[];
};

export function vacationCovers(
  vacation: HouseholdVacation,
  dateKey: string,
) {
  return dateKey >= vacation.starts_on && dateKey <= vacation.ends_on;
}

/** Vacations running on the reference day. */
export function activeVacations(
  vacations: HouseholdVacation[],
  reference = new Date(),
) {
  const key = toDateKey(reference);
  return vacations.filter((vacation) => vacationCovers(vacation, key));
}

export function vacationAppliesToMember(
  vacation: HouseholdVacation,
  memberId: string,
) {
  return vacation.member_id === null || vacation.member_id === memberId;
}

export function vacationForMember(
  vacations: HouseholdVacation[],
  memberId: string,
  reference = new Date(),
) {
  return (
    activeVacations(vacations, reference).find((vacation) =>
      vacationAppliesToMember(vacation, memberId),
    ) ?? null
  );
}

export function isMemberAway(
  vacations: HouseholdVacation[],
  memberId: string,
  reference = new Date(),
) {
  return Boolean(vacationForMember(vacations, memberId, reference));
}

export function upcomingVacations(
  vacations: HouseholdVacation[],
  reference = new Date(),
) {
  const key = toDateKey(reference);
  return [...vacations]
    .filter((vacation) => vacation.ends_on >= key)
    .sort((a, b) => a.starts_on.localeCompare(b.starts_on));
}

export function firstDayBack(vacation: HouseholdVacation) {
  return toDateKey(addDays(parseDateOnly(vacation.ends_on), 1));
}

export function describeVacation(
  vacation: HouseholdVacation,
  members: HouseholdMember[],
) {
  const person = vacation.member_id
    ? members.find((member) => member.id === vacation.member_id)
    : null;
  const who = person ? person.display_name : "The whole house";
  return `${who} · ${formatDate(vacation.starts_on)} to ${formatDate(vacation.ends_on)}`;
}

/**
 * Moves the jobs that fall inside a time away to the first day back, then
 * spreads them so the return does not land as one enormous list. Urgent jobs
 * that only the away person owns are offered to the least-loaded adult who is
 * still home.
 */
export function planVacation(
  vacation: HouseholdVacation,
  tasks: Task[],
  members: HouseholdMember[],
  vacations: HouseholdVacation[],
): VacationMove[] {
  const awayMemberId = vacation.member_id;
  const affected = tasks.filter((task) => {
    if (task.status === "done" || !task.due_date) return false;
    if (task.due_date < vacation.starts_on || task.due_date > vacation.ends_on) {
      return false;
    }
    if (!awayMemberId) return true;
    return task.assignees.some((assignee) => assignee.id === awayMemberId);
  });

  if (affected.length === 0) return [];

  const returnKey = firstDayBack(vacation);
  const dates = rolloutDueDates(
    affected.map((task) => ({
      lastCompletedAt: task.last_completed_at,
      frequencyInterval: task.frequency_interval,
      frequencyUnit: task.frequency_unit,
      points: task.points,
      need: taskHeat(task).score,
    })),
    parseDateOnly(returnKey),
  );

  const openLoads = new Map<string, number>();
  for (const task of tasks) {
    if (task.status === "done") continue;
    for (const assignee of task.assignees) {
      openLoads.set(
        assignee.id,
        (openLoads.get(assignee.id) ?? 0) + pointShare(task),
      );
    }
  }

  const availableAdults = members.filter(
    (member) =>
      member.role !== "child" &&
      member.id !== awayMemberId &&
      !isMemberAway(vacations, member.id, parseDateOnly(returnKey)),
  );

  return affected.map((task, index) => {
    const heat = taskHeat(task);
    const soleAssignee =
      Boolean(awayMemberId) &&
      task.assignees.length > 0 &&
      task.assignees.every((assignee) => assignee.id === awayMemberId);
    let assigneeIds: string[] | undefined;

    if (soleAssignee && heat.score >= 85 && availableAdults.length > 0) {
      const leastLoaded = [...availableAdults].sort(
        (a, b) => (openLoads.get(a.id) ?? 0) - (openLoads.get(b.id) ?? 0),
      )[0];
      assigneeIds = [leastLoaded.id];
      openLoads.set(
        leastLoaded.id,
        (openLoads.get(leastLoaded.id) ?? 0) + pointShare(task),
      );
    }

    return {
      taskId: task.id,
      dueDate: dates[index],
      assigneeIds,
    };
  });
}

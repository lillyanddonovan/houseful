import type { Household, HouseholdMember, Task } from "@/lib/types";

export function isAdmin(member: HouseholdMember) {
  return member.role === "owner" || member.role === "admin";
}

export function isAdult(member: HouseholdMember) {
  return member.role === "owner" || member.role === "admin" || member.role === "adult";
}

export function canCreateTask(
  member: HouseholdMember,
  household: Household,
) {
  if (household.task_create_policy === "everyone") return true;
  if (household.task_create_policy === "adults") return isAdult(member);
  return isAdmin(member);
}

export function canEditTask(
  member: HouseholdMember,
  household: Household,
  task: Task,
  userId: string,
) {
  if (household.task_edit_policy === "everyone") return true;
  if (household.task_edit_policy === "creator") return task.created_by === userId;
  return isAdmin(member);
}

export function canCompleteTask(
  member: HouseholdMember,
  household: Household,
  task: Task,
) {
  if (household.task_complete_policy === "everyone") return true;
  if (household.task_complete_policy === "admins") return isAdmin(member);
  if (task.assignees.some((assignee) => assignee.id === member.id)) return true;
  if (task.assignees.length === 0) return isAdult(member);
  // Adults may complete household tasks assigned to other members (permission-based),
  // while preserving the original assignee and attributing completion to the actual completer.
  return isAdult(member);
}

export function canCompleteForMember(
  actor: HouseholdMember,
  target: HouseholdMember,
  task: Task,
) {
  if (!task.assignees.some((assignee) => assignee.id === target.id)) {
    return false;
  }
  if (actor.id === target.id) return true;
  return isAdult(actor) && target.role === "child";
}

export function canManageMembers(member: HouseholdMember) {
  return isAdmin(member);
}

export function canManageHousehold(member: HouseholdMember) {
  return isAdmin(member);
}

export function hasChildMember(members: HouseholdMember[]) {
  return members.some((person) => person.role === "child");
}

export function showKidsCorner(
  household: Household,
  members: HouseholdMember[],
) {
  return household.show_kids_corner !== false && hasChildMember(members);
}

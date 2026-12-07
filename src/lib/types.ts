export type HouseholdRole = "owner" | "admin" | "adult" | "child";
export type TaskStatus = "todo" | "in_progress" | "done";
export type TaskPriority = "low" | "medium" | "high";
export type TaskCategory =
  | "cleaning"
  | "kitchen"
  | "laundry"
  | "maintenance"
  | "organizing"
  | "pets"
  | "garden"
  | "other";

export type CreatePolicy = "everyone" | "adults" | "admins";
export type EditPolicy = "everyone" | "creator" | "admins";
export type CompletePolicy = "everyone" | "assignees" | "admins";

export type Household = {
  id: string;
  name: string;
  owner_id: string;
  invite_code: string;
  task_create_policy: CreatePolicy;
  task_edit_policy: EditPolicy;
  task_complete_policy: CompletePolicy;
  created_at: string;
};

export type HouseholdMember = {
  id: string;
  household_id: string;
  user_id: string | null;
  display_name: string;
  role: HouseholdRole;
  emoji: string;
  color: string;
  created_at: string;
};

export type Task = {
  id: string;
  household_id: string;
  title: string;
  notes: string | null;
  category: TaskCategory;
  status: TaskStatus;
  priority: TaskPriority;
  points: number;
  due_date: string | null;
  created_by: string;
  completed_by: string | null;
  completed_at: string | null;
  created_at: string;
  updated_at: string;
  assignees: HouseholdMember[];
};

export type TaskMovement = {
  taskId: string;
  status: TaskStatus;
  completedBy: string | null;
  completedAt: string | null;
};

export type ActionState = {
  error?: string;
  success?: string;
} | null;

export type MemberStats = {
  member: HouseholdMember;
  completedPoints: number;
  completedCount: number;
  openLoad: number;
  openCount: number;
  allTimePoints: number;
};

export type HouseholdPulse = {
  openTasks: number;
  unassignedTasks: number;
  openPoints: number;
  doneThisWeek: number;
  pointsThisWeek: number;
  balanceScore: number;
  nextDue: Task | null;
};

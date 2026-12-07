import type { User } from "@supabase/supabase-js";
import type { Household, HouseholdMember, Task } from "@/lib/types";

const now = new Date();

function isoDaysAgo(days: number, hours = 9) {
  const date = new Date(now);
  date.setDate(date.getDate() - days);
  date.setHours(hours, 0, 0, 0);
  return date.toISOString();
}

function dateKey(offsetDays: number) {
  const date = new Date(now);
  date.setDate(date.getDate() + offsetDays);
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export const DEMO_HOUSEHOLD: Household = {
  id: "demo-household",
  name: "The Willow House",
  owner_id: "demo-user-lil",
  invite_code: "WILLOW",
  task_create_policy: "everyone",
  task_edit_policy: "everyone",
  task_complete_policy: "assignees",
  created_at: isoDaysAgo(120),
};

export const DEMO_MEMBERS: HouseholdMember[] = [
  {
    id: "demo-member-lil",
    household_id: DEMO_HOUSEHOLD.id,
    user_id: "demo-user-lil",
    display_name: "Lil",
    role: "owner",
    emoji: "🌿",
    color: "#628B8D",
    created_at: isoDaysAgo(120),
  },
  {
    id: "demo-member-sam",
    household_id: DEMO_HOUSEHOLD.id,
    user_id: "demo-user-sam",
    display_name: "Sam",
    role: "adult",
    emoji: "🌞",
    color: "#C49552",
    created_at: isoDaysAgo(118),
  },
  {
    id: "demo-member-ada",
    household_id: DEMO_HOUSEHOLD.id,
    user_id: null,
    display_name: "Ada",
    role: "child",
    emoji: "🍋",
    color: "#B86B55",
    created_at: isoDaysAgo(90),
  },
  {
    id: "demo-member-theo",
    household_id: DEMO_HOUSEHOLD.id,
    user_id: null,
    display_name: "Theo",
    role: "child",
    emoji: "🐾",
    color: "#7E9277",
    created_at: isoDaysAgo(90),
  },
];

const byId = (id: string) =>
  DEMO_MEMBERS.filter((member) => member.id === id);

const lil = byId("demo-member-lil");
const sam = byId("demo-member-sam");
const ada = byId("demo-member-ada");
const theo = byId("demo-member-theo");

function task(
  id: string,
  partial: Omit<Task, "id" | "household_id" | "created_at" | "updated_at" | "notes"> & {
    createdDaysAgo?: number;
    notes?: string | null;
  },
): Task {
  return {
    id,
    household_id: DEMO_HOUSEHOLD.id,
    notes: partial.notes ?? null,
    created_at: isoDaysAgo(partial.createdDaysAgo ?? 4),
    updated_at: isoDaysAgo(0),
    title: partial.title,
    category: partial.category,
    status: partial.status,
    priority: partial.priority,
    points: partial.points,
    due_date: partial.due_date,
    created_by: partial.created_by,
    completed_by: partial.completed_by,
    completed_at: partial.completed_at,
    assignees: partial.assignees,
  };
}

export const DEMO_TASKS: Task[] = [
  task("demo-task-1", {
    title: "Wipe down the kitchen benches",
    notes: "The spray is under the sink. Don’t forget the crumbs by the toaster.",
    category: "kitchen",
    status: "todo",
    priority: "medium",
    points: 10,
    due_date: dateKey(0),
    created_by: "demo-user-lil",
    completed_by: null,
    completed_at: null,
    assignees: lil,
    createdDaysAgo: 2,
  }),
  task("demo-task-2", {
    title: "Fold and put away the laundry",
    notes: "Two baskets in the hallway. Towels go in the linen cupboard.",
    category: "laundry",
    status: "in_progress",
    priority: "medium",
    points: 20,
    due_date: dateKey(1),
    created_by: "demo-user-sam",
    completed_by: null,
    completed_at: null,
    assignees: [...sam, ...lil],
    createdDaysAgo: 1,
  }),
  task("demo-task-3", {
    title: "Take the bins out",
    category: "cleaning",
    status: "todo",
    priority: "high",
    points: 15,
    due_date: dateKey(-1),
    created_by: "demo-user-lil",
    completed_by: null,
    completed_at: null,
    assignees: sam,
    createdDaysAgo: 3,
  }),
  task("demo-task-4", {
    title: "Water the balcony plants",
    category: "garden",
    status: "todo",
    priority: "low",
    points: 5,
    due_date: dateKey(0),
    created_by: "demo-user-lil",
    completed_by: null,
    completed_at: null,
    assignees: ada,
    createdDaysAgo: 1,
  }),
  task("demo-task-5", {
    title: "Tidy the shoes by the front door",
    category: "organizing",
    status: "todo",
    priority: "low",
    points: 10,
    due_date: dateKey(2),
    created_by: "demo-user-sam",
    completed_by: null,
    completed_at: null,
    assignees: theo,
    createdDaysAgo: 2,
  }),
  task("demo-task-6", {
    title: "Clean the bathroom",
    notes: "Shower, sink, mirror, and the floor. The cloths are in the tall cupboard.",
    category: "cleaning",
    status: "todo",
    priority: "medium",
    points: 30,
    due_date: dateKey(4),
    created_by: "demo-user-lil",
    completed_by: null,
    completed_at: null,
    assignees: [...lil, ...sam],
    createdDaysAgo: 5,
  }),
  task("demo-task-7", {
    title: "Book the plumber for the dripping tap",
    category: "maintenance",
    status: "todo",
    priority: "high",
    points: 20,
    due_date: dateKey(3),
    created_by: "demo-user-sam",
    completed_by: null,
    completed_at: null,
    assignees: [],
    createdDaysAgo: 2,
  }),
  task("demo-task-8", {
    title: "Feed Miso and refresh her water",
    category: "pets",
    status: "done",
    priority: "medium",
    points: 5,
    due_date: dateKey(0),
    created_by: "demo-user-lil",
    completed_by: "demo-member-ada",
    completed_at: isoDaysAgo(0, 8),
    assignees: ada,
    createdDaysAgo: 1,
  }),
  task("demo-task-9", {
    title: "Do a grocery shop for the week",
    category: "kitchen",
    status: "done",
    priority: "medium",
    points: 30,
    due_date: dateKey(-2),
    created_by: "demo-user-sam",
    completed_by: "demo-member-sam",
    completed_at: isoDaysAgo(2, 18),
    assignees: sam,
    createdDaysAgo: 4,
  }),
  task("demo-task-10", {
    title: "Vacuum the living room",
    category: "cleaning",
    status: "done",
    priority: "low",
    points: 15,
    due_date: dateKey(-3),
    created_by: "demo-user-lil",
    completed_by: "demo-member-lil",
    completed_at: isoDaysAgo(0, 7),
    assignees: lil,
    createdDaysAgo: 5,
  }),
  task("demo-task-11", {
    title: "Put away the clean dishes",
    category: "kitchen",
    status: "done",
    priority: "low",
    points: 5,
    due_date: dateKey(-1),
    created_by: "demo-user-sam",
    completed_by: "demo-member-theo",
    completed_at: isoDaysAgo(1, 19),
    assignees: theo,
    createdDaysAgo: 2,
  }),
];

export const DEMO_MEMBER =
  DEMO_MEMBERS.find((member) => member.id === "demo-member-lil") ??
  DEMO_MEMBERS[0];

export const DEMO_USER = {
  id: "demo-user-lil",
  email: "lil@example.com",
  app_metadata: {},
  user_metadata: { full_name: "Lil" },
  aud: "authenticated",
  created_at: DEMO_HOUSEHOLD.created_at,
} as User;

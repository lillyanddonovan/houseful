import type { FrequencyUnit, TaskCategory } from "@/lib/types";

export type QuickStartJob = {
  roomName: string;
  roomEmoji: string;
  title: string;
  category: TaskCategory;
  points: number;
  durationMinutes: number;
  frequencyInterval: number;
  frequencyUnit: FrequencyUnit;
};

/**
 * The first run should feel like a small win, not a configuration project.
 * Three common areas, one recognisable job in each, all due today: 35 points
 * and 35 minutes in total.
 */
export const QUICK_START_JOBS: QuickStartJob[] = [
  {
    roomName: "Kitchen",
    roomEmoji: "🍋",
    title: "Wipe down the benches",
    category: "kitchen",
    points: 10,
    durationMinutes: 10,
    frequencyInterval: 1,
    frequencyUnit: "week",
  },
  {
    roomName: "Bathroom",
    roomEmoji: "🛁",
    title: "Clean the sink",
    category: "cleaning",
    points: 10,
    durationMinutes: 10,
    frequencyInterval: 1,
    frequencyUnit: "week",
  },
  {
    roomName: "Living room",
    roomEmoji: "🛋️",
    title: "Vacuum the floor",
    category: "cleaning",
    points: 15,
    durationMinutes: 15,
    frequencyInterval: 1,
    frequencyUnit: "week",
  },
];

export const QUICK_START_TOTALS = QUICK_START_JOBS.reduce(
  (totals, job) => ({
    points: totals.points + job.points,
    minutes: totals.minutes + job.durationMinutes,
  }),
  { points: 0, minutes: 0 },
);

export type QuickStartRoom = {
  name: string;
  emoji: string;
  jobs: QuickStartJob[];
};

/** Groups the flat starter list into the rooms the action creates. */
export function groupQuickStartJobs(
  jobs: QuickStartJob[] = QUICK_START_JOBS,
): QuickStartRoom[] {
  const rooms = new Map<string, QuickStartRoom>();

  for (const job of jobs) {
    const key = job.roomName.trim().toLowerCase();
    const room = rooms.get(key) ?? {
      name: job.roomName,
      emoji: job.roomEmoji,
      jobs: [],
    };
    room.jobs.push(job);
    rooms.set(key, room);
  }

  return [...rooms.values()];
}

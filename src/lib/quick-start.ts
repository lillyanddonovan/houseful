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
  /** Days after the first day. Missing means today. */
  dayOffset?: number;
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
    category: "cleaning",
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

/**
 * The one-tap start also seeds the rest of the first week, so there is
 * something new to do tomorrow without opening the setup wizard. Two extra
 * jobs a day keeps a gentle rhythm after the three on day one.
 */
export const QUICK_START_WEEK: QuickStartJob[] = [
  ...QUICK_START_JOBS.map((job) => ({ ...job, dayOffset: 0 })),
  {
    roomName: "Kitchen",
    roomEmoji: "🍋",
    title: "Clean the stovetop",
    category: "cleaning",
    points: 10,
    durationMinutes: 10,
    frequencyInterval: 1,
    frequencyUnit: "week",
    dayOffset: 1,
  },
  {
    roomName: "Bathroom",
    roomEmoji: "🛁",
    title: "Clean the mirrors",
    category: "cleaning",
    points: 5,
    durationMinutes: 5,
    frequencyInterval: 1,
    frequencyUnit: "week",
    dayOffset: 1,
  },
  {
    roomName: "Living room",
    roomEmoji: "🛋️",
    title: "Tidy up the couch",
    category: "organizing",
    points: 5,
    durationMinutes: 5,
    frequencyInterval: 1,
    frequencyUnit: "week",
    dayOffset: 2,
  },
  {
    roomName: "Kitchen",
    roomEmoji: "🍋",
    title: "Clean the microwave",
    category: "cleaning",
    points: 10,
    durationMinutes: 10,
    frequencyInterval: 1,
    frequencyUnit: "week",
    dayOffset: 2,
  },
  {
    roomName: "Bathroom",
    roomEmoji: "🛁",
    title: "Replace the towels",
    category: "laundry",
    points: 5,
    durationMinutes: 5,
    frequencyInterval: 1,
    frequencyUnit: "week",
    dayOffset: 3,
  },
  {
    roomName: "Living room",
    roomEmoji: "🛋️",
    title: "Dust the surfaces",
    category: "cleaning",
    points: 10,
    durationMinutes: 10,
    frequencyInterval: 1,
    frequencyUnit: "week",
    dayOffset: 3,
  },
  {
    roomName: "Kitchen",
    roomEmoji: "🍋",
    title: "Sweep and mop the floor",
    category: "cleaning",
    points: 15,
    durationMinutes: 15,
    frequencyInterval: 1,
    frequencyUnit: "week",
    dayOffset: 4,
  },
  {
    roomName: "Living room",
    roomEmoji: "🛋️",
    title: "Clean the TV",
    category: "cleaning",
    points: 5,
    durationMinutes: 5,
    frequencyInterval: 2,
    frequencyUnit: "week",
    dayOffset: 4,
  },
  {
    roomName: "Kitchen",
    roomEmoji: "🍋",
    title: "Clean the bin",
    category: "cleaning",
    points: 10,
    durationMinutes: 10,
    frequencyInterval: 2,
    frequencyUnit: "week",
    dayOffset: 5,
  },
  {
    roomName: "Bathroom",
    roomEmoji: "🛁",
    title: "Dust the bathroom surfaces",
    category: "cleaning",
    points: 5,
    durationMinutes: 5,
    frequencyInterval: 1,
    frequencyUnit: "week",
    dayOffset: 5,
  },
  {
    roomName: "Bathroom",
    roomEmoji: "🛁",
    title: "Clean the shower",
    category: "cleaning",
    points: 20,
    durationMinutes: 20,
    frequencyInterval: 1,
    frequencyUnit: "week",
    dayOffset: 6,
  },
  {
    roomName: "Living room",
    roomEmoji: "🛋️",
    title: "Water the flowers",
    category: "garden",
    points: 5,
    durationMinutes: 5,
    frequencyInterval: 1,
    frequencyUnit: "week",
    dayOffset: 6,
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

/** Groups the flat first-run list into the rooms the action creates. */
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

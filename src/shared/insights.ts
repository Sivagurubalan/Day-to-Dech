import { CATEGORY_META, TASK_CATEGORIES, TaskCategory } from "./taxonomy";
import {
  AdherenceEvent,
  HabitLog,
  InsightDataset,
  InsightDay,
  InsightSlice,
  WorkSession,
} from "./types";

export function startOfDay(isoString: string): string {
  return isoString.slice(0, 10);
}

export function addDays(dateStr: string, diff: number): string {
  const d = new Date(dateStr + "T00:00:00Z");
  d.setUTCDate(d.getUTCDate() + diff);
  return d.toISOString().slice(0, 10);
}

export function mondayOf(dateStr: string): string {
  const d = new Date(dateStr + "T00:00:00Z");
  const day = d.getUTCDay(); // 0 is Sunday, 1 is Monday...
  const diff = day === 0 ? -6 : 1 - day;
  d.setUTCDate(d.getUTCDate() + diff);
  return d.toISOString().slice(0, 10);
}

export function emptyDays(startMondayStr: string, count: number): InsightDay[] {
  const days: InsightDay[] = [];
  for (let i = 0; i < count; i++) {
    days.push({
      date: addDays(startMondayStr, i),
      minutes: 0,
      completions: 0,
    });
  }
  return days;
}

/** One dataset feeds pie (share) and bar (daily) so the numbers cannot disagree. */
export function buildInsightDataset(input: {
  now?: Date;
  sessions: WorkSession[];
  habits: HabitLog[];
  adherence: AdherenceEvent[];
}): InsightDataset {
  const now = input.now ?? new Date();
  const today = now.toISOString().slice(0, 10);
  const thisMonday = mondayOf(today);
  const lastMonday = addDays(thisMonday, -7);

  const minutesByCategory = new Map<TaskCategory, number>();
  const completionsByCategory = new Map<TaskCategory, number>();

  TASK_CATEGORIES.forEach((c) => {
    minutesByCategory.set(c, 0);
    completionsByCategory.set(c, 0);
  });

  const thisWeek = emptyDays(thisMonday, 7);
  const lastWeek = emptyDays(lastMonday, 7);
  const dayIndex = new Map<string, InsightDay>();
  [...thisWeek, ...lastWeek].forEach((d) => dayIndex.set(d.date, d));

  for (const session of input.sessions) {
    minutesByCategory.set(
      session.category,
      (minutesByCategory.get(session.category) ?? 0) + session.minutes,
    );
    const day = dayIndex.get(startOfDay(session.startedAt));
    if (day) day.minutes += session.minutes;
  }

  for (const habit of input.habits) {
    completionsByCategory.set(
      habit.category,
      (completionsByCategory.get(habit.category) ?? 0) + 1,
    );
    const day = dayIndex.get(startOfDay(habit.at));
    if (day) day.completions += 1;
  }

  for (const event of input.adherence) {
    if (event.choice !== "done") continue;
    completionsByCategory.set(
      event.category,
      (completionsByCategory.get(event.category) ?? 0) + 1,
    );
    const at = event.resolvedAt ?? event.firedAt;
    const day = dayIndex.get(startOfDay(at));
    if (day) day.completions += 1;
  }

  const totalMinutes = [...minutesByCategory.values()].reduce((a, b) => a + b, 0);
  const slices: InsightSlice[] = TASK_CATEGORIES.map((category) => {
    const minutes = minutesByCategory.get(category) ?? 0;
    return {
      category,
      label: CATEGORY_META[category].label,
      minutes,
      completions: completionsByCategory.get(category) ?? 0,
      share: totalMinutes === 0 ? 0 : minutes / totalMinutes,
    };
  }).filter((s) => s.minutes > 0 || s.completions > 0);

  const datesWithDone = new Set(
    [
      ...input.habits.map((h) => startOfDay(h.at)),
      ...input.adherence
        .filter((e) => e.choice === "done")
        .map((e) => startOfDay(e.resolvedAt ?? e.firedAt)),
    ],
  );

  let streak = 0;
  let cursor = today;
  while (datesWithDone.has(cursor)) {
    streak += 1;
    cursor = addDays(cursor, -1);
  }

  const resolved = input.adherence.filter((e) => e.choice);
  const done = resolved.filter((e) => e.choice === "done").length;
  const completionRate = resolved.length === 0 ? 0 : done / resolved.length;

  return {
    generatedAt: now.toISOString(),
    slices,
    thisWeek,
    lastWeek,
    streak,
    completionRate,
    totalMinutes,
  };
}

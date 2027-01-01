import { GoalTask } from '../types/goals';

export const TWENTY_FOUR_HOURS_MS = 24 * 60 * 60 * 1000;

/**
 * Returns true if the daily popup has never been shown/dismissed, or if at least
 * 24 hours have passed since it was last completed or dismissed.
 */
export function shouldShowDailyPopup(
  lastCompletedOrDismissedAt: number | undefined,
  nowMs: number = Date.now()
): boolean {
  if (!lastCompletedOrDismissedAt || lastCompletedOrDismissedAt <= 0) {
    return true;
  }
  return nowMs - lastCompletedOrDismissedAt >= TWENTY_FOUR_HOURS_MS;
}

/**
 * Pure helper to compute real-time dashboard task metrics for a given date.
 */
export function computeDailyTaskMetrics(
  tasks: GoalTask[],
  dateStr: string,
  nowMs: number = Date.now()
): {
  total: number;
  completed: number;
  pending: number;
  upcoming: GoalTask[];
} {
  const dayTasks = tasks.filter((t) => t.dateStr === dateStr);
  const completed = dayTasks.filter((t) => t.completed).length;
  const pendingTasks = dayTasks.filter((t) => !t.completed);

  const nowDate = new Date(nowMs);
  const nowHHMM = `${String(nowDate.getHours()).padStart(2, '0')}:${String(
    nowDate.getMinutes()
  ).padStart(2, '0')}`;

  const upcoming = pendingTasks
    .filter((t) => !t.timeStr || t.timeStr >= nowHHMM)
    .sort((a, b) => (a.timeStr || '99:99').localeCompare(b.timeStr || '99:99'));

  return {
    total: dayTasks.length,
    completed,
    pending: pendingTasks.length,
    upcoming,
  };
}

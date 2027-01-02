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

export interface PendingTaskUpdateInput {
  taskId: string;
  action: 'done' | 'snooze' | string;
  snoozeUntilMs?: number;
}

/**
 * Pure helper that applies pending native Goal Call actions (done / snooze)
 * onto the current GoalTask list. Returns whether any task changed plus the
 * IDs of tasks marked done so their native alarms can be cancelled.
 */
export function applyPendingTaskUpdatesList(
  currentTasks: GoalTask[],
  updates: PendingTaskUpdateInput[],
  nowMs: number = Date.now()
): { nextTasks: GoalTask[]; changed: boolean; completedTaskIds: string[] } {
  if (!updates.length) {
    return { nextTasks: currentTasks, changed: false, completedTaskIds: [] };
  }

  let changed = false;
  const completedTaskIds: string[] = [];

  const nextTasks = currentTasks.map((task) => {
    const upd = updates.find((u) => u.taskId === task.id);
    if (!upd) return task;
    if (upd.action === 'done') {
      changed = true;
      completedTaskIds.push(task.id);
      return { ...task, completed: true, updatedAt: nowMs };
    }
    if (upd.action === 'snooze' && upd.snoozeUntilMs && upd.snoozeUntilMs > 0) {
      changed = true;
      const d = new Date(upd.snoozeUntilMs);
      const dateStr = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
        d.getDate()
      ).padStart(2, '0')}`;
      const timeStr = `${String(d.getHours()).padStart(2, '0')}:${String(
        d.getMinutes()
      ).padStart(2, '0')}`;
      return { ...task, dateStr, timeStr, updatedAt: nowMs };
    }
    return task;
  });

  return { nextTasks, changed, completedTaskIds };
}

/**
 * Merges multiple per-date GoalTask snapshot arrays into a single deduplicated list,
 * keeping the copy with the latest updatedAt timestamp for each task ID.
 */
export function mergeDailyTaskSnapshots(snapshots: GoalTask[][]): GoalTask[] {
  const byId = new Map<string, GoalTask>();
  for (const list of snapshots) {
    if (!Array.isArray(list)) continue;
    for (const task of list) {
      if (!task || typeof task.id !== 'string' || !task.id) continue;
      const existing = byId.get(task.id);
      if (!existing || (task.updatedAt || 0) >= (existing.updatedAt || 0)) {
        byId.set(task.id, task);
      }
    }
  }
  return Array.from(byId.values()).sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
}

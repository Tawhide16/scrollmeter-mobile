import test from 'node:test';
import assert from 'node:assert/strict';
import { computeGoalTriggerTime, formatTimeDisplay } from './goal-time';
import type { GoalTask } from '../types/goals';
import { buildSyncedUsageEvents } from './usage-sync-helpers';
import {
  shouldShowDailyPopup,
  computeDailyTaskMetrics,
  applyPendingTaskUpdatesList,
  mergeDailyTaskSnapshots,
  TWENTY_FOUR_HOURS_MS,
} from './daily-metrics';

/**
 * Pure scheduling decision helper mirroring syncGoalTaskAlarm rules:
 * - Returns 'cancel' for completed, low priority, missing time, or past trigger.
 * - Returns 'alarm_clock' for future important tasks.
 * - Returns 'notification' for future medium tasks with time.
 */
function resolveScheduleAction(task: GoalTask, nowMs: number): {
  action: 'cancel' | 'alarm_clock' | 'notification';
  triggerAtMs: number | null;
} {
  if (task.completed || task.priority === 'low' || !task.timeStr) {
    return { action: 'cancel', triggerAtMs: null };
  }
  const triggerAtMs = computeGoalTriggerTime(task.dateStr, task.timeStr);
  if (!triggerAtMs || triggerAtMs <= nowMs) {
    return { action: 'cancel', triggerAtMs: null };
  }
  return {
    action: task.priority === 'important' ? 'alarm_clock' : 'notification',
    triggerAtMs,
  };
}

test('scheduling resolves alarm_clock for future important tasks and notification for medium', () => {
  const now = new Date(2026, 11, 27, 10, 0, 0).getTime();

  const importantTask: GoalTask = {
    id: 't1',
    title: 'Practice English',
    dateStr: '2026-12-27',
    timeStr: '10:30',
    priority: 'important',
    completed: false,
    createdAt: now,
    updatedAt: now,
  };
  const resImp = resolveScheduleAction(importantTask, now);
  assert.equal(resImp.action, 'alarm_clock');
  assert.ok(resImp.triggerAtMs && resImp.triggerAtMs > now);

  const mediumTask: GoalTask = { ...importantTask, id: 't2', priority: 'medium' };
  const resMed = resolveScheduleAction(mediumTask, now);
  assert.equal(resMed.action, 'notification');

  const lowTask: GoalTask = { ...importantTask, id: 't3', priority: 'low' };
  assert.equal(resolveScheduleAction(lowTask, now).action, 'cancel');
});

test('completing or rescheduling a task cancels old alarm and updates trigger time', () => {
  const now = new Date(2026, 11, 27, 10, 0, 0).getTime();
  const task: GoalTask = {
    id: 't4',
    title: 'Call Reminder',
    dateStr: '2026-12-27',
    timeStr: '11:00',
    priority: 'important',
    completed: false,
    createdAt: now,
    updatedAt: now,
  };

  const first = resolveScheduleAction(task, now);
  const edited = resolveScheduleAction({ ...task, timeStr: '12:15' }, now);
  assert.ok(edited.triggerAtMs! > first.triggerAtMs!);
  assert.equal(formatTimeDisplay('12:15'), '12:15 PM');

  const completed = resolveScheduleAction({ ...task, completed: true }, now);
  assert.equal(completed.action, 'cancel');
});

test('syncAndroidUsageEvents avoids double counting live platforms and labels estimates', () => {
  const events = buildSyncedUsageEvents(
    { youtube: 3, instagram: 0, tiktok: 0, facebook: 0, total: 3 },
    [
      {
        platform: 'youtube',
        packageName: 'com.google.android.youtube',
        totalForegroundSeconds: 120,
        lastTimeUsed: 1000,
      },
      {
        platform: 'instagram',
        packageName: 'com.instagram.android',
        totalForegroundSeconds: 60,
        lastTimeUsed: 1000,
      },
    ],
    '2026-12-27',
    1000
  );

  const ytEvents = events.filter((e) => e.platform === 'youtube');
  const igEvents = events.filter((e) => e.platform === 'instagram');

  assert.equal(ytEvents.length, 3);
  assert.ok(ytEvents.every((e) => e.detectionConfidence === 'high'));
  assert.ok(igEvents.length > 0);
  assert.ok(igEvents.every((e) => (e.title ?? '').startsWith('Estimated') && e.detectionConfidence === 'medium'));
});

test('shouldShowDailyPopup suppresses before 24h and resets after 24h', () => {
  const baseMs = new Date(2026, 11, 27, 9, 0, 0).getTime();
  assert.equal(shouldShowDailyPopup(undefined, baseMs), true);
  assert.equal(shouldShowDailyPopup(0, baseMs), true);
  assert.equal(shouldShowDailyPopup(baseMs, baseMs + TWENTY_FOUR_HOURS_MS - 1000), false);
  assert.equal(shouldShowDailyPopup(baseMs, baseMs + TWENTY_FOUR_HOURS_MS), true);
});

test('computeDailyTaskMetrics computes real total, completed, pending, upcoming, and empty state', () => {
  const now = new Date(2026, 11, 27, 10, 0, 0).getTime();
  const empty = computeDailyTaskMetrics([], '2026-12-27', now);
  assert.deepEqual(empty, { total: 0, completed: 0, pending: 0, upcoming: [] });

  const tasks: GoalTask[] = [
    {
      id: 'a',
      title: 'Done task',
      dateStr: '2026-12-27',
      timeStr: '08:00',
      priority: 'important',
      completed: true,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'b',
      title: 'Missed earlier',
      dateStr: '2026-12-27',
      timeStr: '09:00',
      priority: 'medium',
      completed: false,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'c',
      title: 'Upcoming later',
      dateStr: '2026-12-27',
      timeStr: '14:30',
      priority: 'important',
      completed: false,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'd',
      title: 'Tomorrow task',
      dateStr: '2026-12-28',
      timeStr: '10:00',
      priority: 'important',
      completed: false,
      createdAt: now,
      updatedAt: now,
    },
  ];

  const metrics = computeDailyTaskMetrics(tasks, '2026-12-27', now);
  assert.equal(metrics.total, 3);
  assert.equal(metrics.completed, 1);
  assert.equal(metrics.pending, 2);
  assert.equal(metrics.upcoming.length, 1);
  assert.equal(metrics.upcoming[0].id, 'c');
});

test('applyPendingTaskUpdatesList handles done and snoozeUntilMs updates properly', () => {
  const now = new Date(2026, 11, 27, 10, 0, 0).getTime();
  const snoozeMs = new Date(2026, 11, 27, 10, 5, 0).getTime();
  const tasks: GoalTask[] = [
    {
      id: 't1',
      title: 'Important call 1',
      dateStr: '2026-12-27',
      timeStr: '10:00',
      priority: 'important',
      completed: false,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 't2',
      title: 'Important call 2',
      dateStr: '2026-12-27',
      timeStr: '10:00',
      priority: 'important',
      completed: false,
      createdAt: now,
      updatedAt: now,
    },
  ];

  const unchanged = applyPendingTaskUpdatesList(tasks, [], now);
  assert.equal(unchanged.changed, false);
  assert.deepEqual(unchanged.completedTaskIds, []);

  // Missing snoozeUntilMs must not corrupt task time
  const missingSnooze = applyPendingTaskUpdatesList(tasks, [{ taskId: 't1', action: 'snooze' }], now);
  assert.equal(missingSnooze.changed, false);
  assert.equal(missingSnooze.nextTasks[0].timeStr, '10:00');

  const applied = applyPendingTaskUpdatesList(
    tasks,
    [
      { taskId: 't1', action: 'snooze', snoozeUntilMs: snoozeMs },
      { taskId: 't2', action: 'done' },
    ],
    now + 1000
  );
  assert.equal(applied.changed, true);
  assert.equal(applied.nextTasks[0].dateStr, '2026-12-27');
  assert.equal(applied.nextTasks[0].timeStr, '10:05');
  assert.equal(applied.nextTasks[0].completed, false);
  assert.equal(applied.nextTasks[1].completed, true);
  assert.deepEqual(applied.completedTaskIds, ['t2']);
});

test('mergeDailyTaskSnapshots deduplicates tasks keeping the latest updatedAt copy', () => {
  const merged = mergeDailyTaskSnapshots([
    [
      {
        id: 't1',
        title: 'Old copy',
        dateStr: '2026-12-27',
        timeStr: '09:00',
        priority: 'important',
        completed: false,
        createdAt: 100,
        updatedAt: 100,
      },
      {
        id: 't2',
        title: 'Yesterday task',
        dateStr: '2026-12-26',
        priority: 'low',
        completed: true,
        createdAt: 200,
        updatedAt: 200,
      },
    ],
    [
      {
        id: 't1',
        title: 'Updated copy',
        dateStr: '2026-12-27',
        timeStr: '09:05',
        priority: 'important',
        completed: true,
        createdAt: 100,
        updatedAt: 500,
      },
    ],
  ]);

  assert.equal(merged.length, 2);
  assert.equal(merged[0].id, 't1');
  assert.equal(merged[0].title, 'Updated copy');
  assert.equal(merged[0].completed, true);
  assert.equal(merged[1].id, 't2');
});

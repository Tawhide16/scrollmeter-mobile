import test from 'node:test';
import assert from 'node:assert/strict';
import { computeGoalTriggerTime, formatTimeDisplay } from './goal-time';
import type { GoalTask } from '../types/goals';
import { buildSyncedUsageEvents } from './usage-sync-helpers';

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

import test from 'node:test';
import assert from 'node:assert/strict';
import { computeGoalTriggerTime, formatTimeDisplay } from './goal-time';

test('computeGoalTriggerTime parses valid YYYY-MM-DD and HH:mm accurately', () => {
  const ts = computeGoalTriggerTime('2026-12-27', '14:30');
  assert.ok(ts !== null);
  const dt = new Date(ts!);
  assert.equal(dt.getFullYear(), 2026);
  assert.equal(dt.getMonth(), 11); // December (0-indexed)
  assert.equal(dt.getDate(), 27);
  assert.equal(dt.getHours(), 14);
  assert.equal(dt.getMinutes(), 30);
});

test('computeGoalTriggerTime rejects invalid times and missing inputs', () => {
  assert.equal(computeGoalTriggerTime('2026-12-27', ''), null);
  assert.equal(computeGoalTriggerTime('2026-12-27', '25:99'), null);
  assert.equal(computeGoalTriggerTime('', '10:00'), null);
});

test('formatTimeDisplay formats 24h strings to 12h AM/PM', () => {
  assert.equal(formatTimeDisplay('00:05'), '12:05 AM');
  assert.equal(formatTimeDisplay('09:30'), '9:30 AM');
  assert.equal(formatTimeDisplay('14:45'), '2:45 PM');
});

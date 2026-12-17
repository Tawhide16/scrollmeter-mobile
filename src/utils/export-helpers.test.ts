import test from 'node:test';
import assert from 'node:assert/strict';
import {
  eventsToCsv,
  generateMarkdownReport,
  validateImportPayload,
} from './export-helpers';
import type { ViewingEvent, DailySummary } from '../types/scrollmeter';

test('eventsToCsv formats mobile viewing events and escapes quotes', () => {
  const events: ViewingEvent[] = [
    {
      eventId: 'evt-1',
      platform: 'instagram',
      contentType: 'reel',
      contentId: 'ig-1',
      creatorName: 'Tech, "Pro"',
      watchSeconds: 30,
      startedAt: 1700000000000,
      detectionConfidence: 'high',
    },
  ];

  const csv = eventsToCsv(events);
  const lines = csv.split('\n');
  assert.equal(lines.length, 2);
  assert.ok(lines[0].includes('Event ID,Platform'));
  assert.ok(lines[1].includes('"Tech, ""Pro"""'));
});

test('generateMarkdownReport produces mobile wellbeing summary', () => {
  const events: ViewingEvent[] = [
    {
      eventId: 'evt-1',
      platform: 'youtube',
      contentType: 'short',
      contentId: 'yt-1',
      creatorName: 'Veritasium',
      watchSeconds: 120,
      startedAt: Date.now(),
      detectionConfidence: 'high',
    },
  ];

  const summary: DailySummary = {
    dateStr: '2026-12-17',
    total: 1,
    estimatedSeconds: 120,
    uniqueCreatorsCount: 1,
    platformBreakdown: { youtube: 1, instagram: 0, tiktok: 0, facebook: 0 },
    trendVsLastWeekPercent: 0,
  };

  const md = generateMarkdownReport(events, summary);
  assert.ok(md.includes('ScrollMeter Digital Wellbeing Report'));
  assert.ok(md.includes('Veritasium'));
  assert.ok(md.includes('Zero data leaves your device'));
});

test('validateImportPayload validates valid backups and rejects invalid ones', () => {
  const valid = validateImportPayload({
    events: [{ platform: 'facebook', startedAt: 1700000000000, watchSeconds: 20 }],
  });
  assert.equal(valid.isValid, true);
  assert.equal(valid.count, 1);

  assert.equal(validateImportPayload(null).isValid, false);
  assert.equal(validateImportPayload({ events: [{ platform: 'invalid', startedAt: 123 }] }).isValid, false);
});

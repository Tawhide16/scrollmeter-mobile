import test from 'node:test';
import assert from 'node:assert/strict';
import { createViewingEvent, isDuplicateEvent } from './event-normaliser';
import {
  buildDailySummary,
  getTopCreators,
  formatDuration,
  calculateBurnoutRisk,
  calculatePlatformParity,
  calculateSessionVelocity,
} from './analytics';
import type { ViewingEvent } from '../types/scrollmeter';

test('createViewingEvent normalises mobile viewing event', () => {
  const ev = createViewingEvent({
    platform: 'instagram',
    contentId: 'ig_reel_1',
    creatorName: 'Tech Burner',
    watchSeconds: 25,
  });

  assert.equal(ev.platform, 'instagram');
  assert.equal(ev.contentType, 'reel');
  assert.equal(ev.creatorName, 'Tech Burner');
  assert.equal(ev.watchSeconds, 25);
});

test('isDuplicateEvent detects duplicate within window', () => {
  const ev = createViewingEvent({
    platform: 'youtube',
    contentId: 'yt_short_1',
    creatorName: 'MrBeast',
    watchSeconds: 30,
  });

  assert.equal(isDuplicateEvent([ev], 'youtube', 'yt_short_1'), true);
  assert.equal(isDuplicateEvent([ev], 'tiktok', 'yt_short_1'), false);
});

test('buildDailySummary and getTopCreators aggregate correctly', () => {
  const events: ViewingEvent[] = [
    createViewingEvent({ platform: 'youtube', contentId: 'y1', creatorName: 'A', watchSeconds: 30 }),
    createViewingEvent({ platform: 'youtube', contentId: 'y2', creatorName: 'A', watchSeconds: 40 }),
    createViewingEvent({ platform: 'facebook', contentId: 'f1', creatorName: 'B', watchSeconds: 20 }),
  ];

  const summary = buildDailySummary(events);
  assert.equal(summary.total, 3);
  assert.equal(summary.platformBreakdown.youtube, 2);
  assert.equal(summary.platformBreakdown.facebook, 1);

  const top = getTopCreators(events, 5);
  assert.equal(top[0].creatorName, 'A');
  assert.equal(top[0].totalViews, 2);
});

test('calculateBurnoutRisk and calculatePlatformParity classify properly', () => {
  const dNight = new Date();
  dNight.setHours(1, 30, 0, 0);
  const nightEvents: ViewingEvent[] = Array.from({ length: 30 }, (_, i) =>
    createViewingEvent({
      platform: 'tiktok',
      contentId: `n_${i}`,
      creatorName: 'Creator',
      startedAt: dNight.getTime() + i * 60000,
      watchSeconds: 120,
    })
  );

  const burnout = calculateBurnoutRisk(nightEvents);
  assert.ok(burnout.score >= 50);
  assert.ok(burnout.nightOwlMinutes >= 50);

  const parity = calculatePlatformParity(nightEvents);
  assert.equal(parity.dominantPlatform, 'tiktok');
  assert.equal(parity.status, 'Monopolized');

  assert.equal(formatDuration(90), '1m 30s');
  assert.ok(calculateSessionVelocity(nightEvents).totalSessions >= 1);
});

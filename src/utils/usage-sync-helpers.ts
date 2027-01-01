import { Platform, ViewingEvent } from '../types/scrollmeter';
import { toDateKey } from './analytics';
import { createViewingEvent } from './event-normaliser';

export interface NativeAppUsageStat {
  platform: Platform;
  packageName: string;
  totalForegroundSeconds: number;
  lastTimeUsed: number;
}

export interface LiveAccessibilityCounts {
  youtube: number;
  instagram: number;
  tiktok: number;
  facebook: number;
  total: number;
  youtubeSeconds?: number;
  instagramSeconds?: number;
  tiktokSeconds?: number;
  facebookSeconds?: number;
  totalSeconds?: number;
}

/**
 * Combines live Accessibility reel counts and UsageStatsManager estimates without
 * double-counting the same platform. Uses live counts whenever available, and
 * clearly labels UsageStats fallback entries as estimates.
 */
export function buildSyncedUsageEvents(
  liveCounts: LiveAccessibilityCounts,
  stats: NativeAppUsageStat[],
  dayKey: string = toDateKey(new Date()),
  nowMs: number = Date.now()
): ViewingEvent[] {
  const events: ViewingEvent[] = [];
  const livePlatforms = new Set<Platform>();

  for (const plat of ['youtube', 'instagram', 'tiktok', 'facebook'] as Platform[]) {
    const count = liveCounts[plat] || 0;
    const secKey = `${plat}Seconds` as keyof LiveAccessibilityCounts;
    const recordedSeconds = Number(liveCounts[secKey] || 0);
    if (count > 0 || recordedSeconds > 0) {
      livePlatforms.add(plat);
    }
    const cappedCount = Math.min(count, 500);
    if (cappedCount > 0) {
      const perReelSec =
        recordedSeconds > 0 ? Math.max(1, Math.round(recordedSeconds / cappedCount)) : 12;
      for (let i = 0; i < cappedCount; i++) {
        events.push(
          createViewingEvent({
            platform: plat,
            contentId: `live_scroll_${plat}_${dayKey}_${i}`,
            creatorName: `${plat.toUpperCase()} Live Reel`,
            title: `Scrolled ${plat} reel #${i + 1}`,
            watchSeconds: perReelSec,
            startedAt: nowMs,
            detectionConfidence: 'high',
          })
        );
      }
    } else if (recordedSeconds > 0) {
      events.push(
        createViewingEvent({
          platform: plat,
          contentId: `live_watch_${plat}_${dayKey}`,
          creatorName: `${plat.toUpperCase()} Live Session`,
          title: `Watched ${plat} reels (${recordedSeconds}s)`,
          watchSeconds: recordedSeconds,
          startedAt: nowMs,
          detectionConfidence: 'high',
        })
      );
    }
  }

  for (const item of stats) {
    // Requirement 4: never add both live counts and usage-time estimates for the same platform
    if (livePlatforms.has(item.platform)) continue;
    if (item.totalForegroundSeconds < 5) continue;

    const estimatedReels = Math.max(1, Math.round(item.totalForegroundSeconds / 28));
    const perEventSec = Math.max(5, Math.round(item.totalForegroundSeconds / estimatedReels));

    for (let i = 0; i < Math.min(estimatedReels, 500); i++) {
      events.push(
        createViewingEvent({
          platform: item.platform,
          contentId: `android_est_${item.platform}_${dayKey}_${i}`,
          creatorName: `${item.platform.toUpperCase()} (Estimated)`,
          title: `Estimated ${item.platform} usage (~${perEventSec}s)`,
          watchSeconds: perEventSec,
          startedAt: item.lastTimeUsed || nowMs,
          detectionConfidence: 'medium',
        })
      );
    }
  }

  return events;
}

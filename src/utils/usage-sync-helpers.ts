import { Platform, ViewingEvent } from '../types/scrollmeter';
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
}

/**
 * Combines live Accessibility reel counts and UsageStatsManager estimates without
 * double-counting the same platform. Uses live counts whenever available, and
 * clearly labels UsageStats fallback entries as estimates.
 */
export function buildSyncedUsageEvents(
  liveCounts: LiveAccessibilityCounts,
  stats: NativeAppUsageStat[],
  dayKey: string = new Date().toISOString().slice(0, 10),
  nowMs: number = Date.now()
): ViewingEvent[] {
  const events: ViewingEvent[] = [];
  const livePlatforms = new Set<Platform>();

  for (const plat of ['youtube', 'instagram', 'tiktok', 'facebook'] as Platform[]) {
    const count = liveCounts[plat] || 0;
    if (count > 0) {
      livePlatforms.add(plat);
    }
    for (let i = 0; i < Math.min(count, 50); i++) {
      events.push(
        createViewingEvent({
          platform: plat,
          contentId: `live_scroll_${plat}_${dayKey}_${i}`,
          creatorName: `${plat.toUpperCase()} Live Reel`,
          title: `Scrolled ${plat} reel #${i + 1}`,
          watchSeconds: 24,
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

    for (let i = 0; i < Math.min(estimatedReels, 25); i++) {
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

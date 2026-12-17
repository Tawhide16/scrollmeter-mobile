import { NativeModules, Platform as RNPlatform } from 'react-native';
import { Platform, ViewingEvent } from '../types/scrollmeter';
import { createViewingEvent } from './event-normaliser';

export interface NativeAppUsageStat {
  platform: Platform;
  packageName: string;
  totalForegroundSeconds: number;
  lastTimeUsed: number;
}

interface ScrollMeterUsageModuleType {
  hasUsagePermission(): Promise<boolean>;
  openUsageAccessSettings(): void;
  getDailyShortFormUsage(): Promise<NativeAppUsageStat[]>;
}

const NativeUsageModule: ScrollMeterUsageModuleType | undefined =
  RNPlatform.OS === 'android' ? NativeModules.ScrollMeterUsage : undefined;

export function isAndroidUsageTrackerAvailable(): boolean {
  return RNPlatform.OS === 'android' && !!NativeUsageModule;
}

export async function checkAndroidUsagePermission(): Promise<boolean> {
  if (!NativeUsageModule) return false;
  try {
    return await NativeUsageModule.hasUsagePermission();
  } catch {
    return false;
  }
}

export function openAndroidUsageSettings(): void {
  if (NativeUsageModule) {
    NativeUsageModule.openUsageAccessSettings();
  }
}

/**
 * Queries real Android UsageStatsManager foreground usage for YouTube, Instagram,
 * TikTok, and Facebook, and converts them into ScrollMeter ViewingEvents.
 */
export async function syncAndroidUsageEvents(): Promise<{
  available: boolean;
  granted: boolean;
  events: ViewingEvent[];
  stats: NativeAppUsageStat[];
}> {
  if (!NativeUsageModule) {
    return { available: false, granted: false, events: [], stats: [] };
  }

  const granted = await checkAndroidUsagePermission();
  if (!granted) {
    return { available: true, granted: false, events: [], stats: [] };
  }

  const stats = await NativeUsageModule.getDailyShortFormUsage();
  const events: ViewingEvent[] = [];

  for (const item of stats) {
    if (item.totalForegroundSeconds < 5) continue;
    // Estimate ~28s average per short-form session chunk when importing OS app foreground stats
    const estimatedReels = Math.max(1, Math.round(item.totalForegroundSeconds / 28));
    const perEventSec = Math.max(5, Math.round(item.totalForegroundSeconds / estimatedReels));
    const dayKey = new Date().toISOString().slice(0, 10);

    for (let i = 0; i < Math.min(estimatedReels, 25); i++) {
      events.push(
        createViewingEvent({
          platform: item.platform,
          contentId: `android_usage_${item.platform}_${dayKey}_${i}`,
          creatorName: `${item.platform.toUpperCase()} App Activity`,
          title: `Tracked ${item.platform} session (${perEventSec}s)`,
          watchSeconds: perEventSec,
          startedAt: item.lastTimeUsed || Date.now(),
          detectionConfidence: 'medium',
        })
      );
    }
  }

  return { available: true, granted: true, events, stats };
}

import { NativeModules, Platform as RNPlatform } from 'react-native';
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

interface ScrollMeterUsageModuleType {
  hasUsagePermission(): Promise<boolean>;
  openUsageAccessSettings(): void;
  hasOverlayPermission(): Promise<boolean>;
  openOverlaySettings(): void;
  isAccessibilityEnabled(): Promise<boolean>;
  openAccessibilitySettings(): void;
  getLiveAccessibilityCounts(): Promise<LiveAccessibilityCounts>;
  getDailyShortFormUsage(): Promise<NativeAppUsageStat[]>;
}

const NativeUsageModule: ScrollMeterUsageModuleType | undefined =
  RNPlatform.OS === 'android' ? NativeModules.ScrollMeterUsage : undefined;

export function isAndroidUsageTrackerAvailable(): boolean {
  return RNPlatform.OS === 'android' && !!NativeUsageModule;
}

export async function checkAndroidPermissionsStatus(): Promise<{
  available: boolean;
  usageGranted: boolean;
  overlayGranted: boolean;
  accessibilityGranted: boolean;
}> {
  if (!NativeUsageModule) {
    return {
      available: false,
      usageGranted: false,
      overlayGranted: false,
      accessibilityGranted: false,
    };
  }
  try {
    const [usageGranted, overlayGranted, accessibilityGranted] = await Promise.all([
      NativeUsageModule.hasUsagePermission(),
      NativeUsageModule.hasOverlayPermission(),
      NativeUsageModule.isAccessibilityEnabled(),
    ]);
    return { available: true, usageGranted, overlayGranted, accessibilityGranted };
  } catch {
    return {
      available: true,
      usageGranted: false,
      overlayGranted: false,
      accessibilityGranted: false,
    };
  }
}

export function openAndroidUsageSettings(): void {
  NativeUsageModule?.openUsageAccessSettings();
}

export function openAndroidOverlaySettings(): void {
  NativeUsageModule?.openOverlaySettings();
}

export function openAndroidAccessibilitySettings(): void {
  NativeUsageModule?.openAccessibilitySettings();
}

export async function syncAndroidUsageEvents(): Promise<{
  available: boolean;
  granted: boolean;
  events: ViewingEvent[];
  stats: NativeAppUsageStat[];
  liveCounts: LiveAccessibilityCounts;
}> {
  const emptyCounts: LiveAccessibilityCounts = {
    youtube: 0,
    instagram: 0,
    tiktok: 0,
    facebook: 0,
    total: 0,
  };

  if (!NativeUsageModule) {
    return { available: false, granted: false, events: [], stats: [], liveCounts: emptyCounts };
  }

  const liveCounts = await NativeUsageModule.getLiveAccessibilityCounts().catch(() => emptyCounts);
  const granted = await NativeUsageModule.hasUsagePermission().catch(() => false);
  const events: ViewingEvent[] = [];
  const dayKey = new Date().toISOString().slice(0, 10);

  // 1. Sync live Accessibility reel scroll counts first
  for (const plat of ['youtube', 'instagram', 'tiktok', 'facebook'] as Platform[]) {
    const count = liveCounts[plat] || 0;
    for (let i = 0; i < Math.min(count, 50); i++) {
      events.push(
        createViewingEvent({
          platform: plat,
          contentId: `live_scroll_${plat}_${dayKey}_${i}`,
          creatorName: `${plat.toUpperCase()} Live Reel`,
          title: `Scrolled ${plat} reel #${i + 1}`,
          watchSeconds: 24,
          startedAt: Date.now(),
          detectionConfidence: 'high',
        })
      );
    }
  }

  if (!granted) {
    return { available: true, granted: false, events, stats: [], liveCounts };
  }

  const stats = await NativeUsageModule.getDailyShortFormUsage();
  for (const item of stats) {
    if (item.totalForegroundSeconds < 5) continue;
    const estimatedReels = Math.max(1, Math.round(item.totalForegroundSeconds / 28));
    const perEventSec = Math.max(5, Math.round(item.totalForegroundSeconds / estimatedReels));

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

  return { available: true, granted: true, events, stats, liveCounts };
}

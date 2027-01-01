import { NativeModules, Platform as RNPlatform } from 'react-native';
import { Platform, ViewingEvent } from '../types/scrollmeter';
import { toDateKey } from './analytics';
import {
  buildSyncedUsageEvents,
  LiveAccessibilityCounts,
  NativeAppUsageStat,
} from './usage-sync-helpers';

export type { LiveAccessibilityCounts, NativeAppUsageStat };
export { buildSyncedUsageEvents };

interface ScrollMeterUsageModuleType {
  hasUsagePermission(): Promise<boolean>;
  openUsageAccessSettings(): void;
  hasOverlayPermission(): Promise<boolean>;
  openOverlaySettings(): void;
  isAccessibilityEnabled(): Promise<boolean>;
  openAccessibilitySettings(): void;
  getLiveAccessibilityCounts(): Promise<LiveAccessibilityCounts>;
  getDailyShortFormUsage(): Promise<NativeAppUsageStat[]>;
  isOverlayEnabled?(): Promise<boolean>;
  setOverlayEnabled?(enabled: boolean): Promise<boolean>;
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

export async function getFloatingOverlayEnabled(): Promise<boolean> {
  if (!NativeUsageModule?.isOverlayEnabled) return true;
  try {
    return await NativeUsageModule.isOverlayEnabled();
  } catch {
    return true;
  }
}

export async function setFloatingOverlayEnabled(enabled: boolean): Promise<boolean> {
  if (!NativeUsageModule?.setOverlayEnabled) return enabled;
  try {
    return await NativeUsageModule.setOverlayEnabled(enabled);
  } catch {
    return enabled;
  }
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
  const dayKey = toDateKey(new Date());

  if (!granted) {
    const events = buildSyncedUsageEvents(liveCounts, [], dayKey);
    return { available: true, granted: false, events, stats: [], liveCounts };
  }

  const stats = await NativeUsageModule.getDailyShortFormUsage();
  const events = buildSyncedUsageEvents(liveCounts, stats, dayKey);

  return { available: true, granted: true, events, stats, liveCounts };
}

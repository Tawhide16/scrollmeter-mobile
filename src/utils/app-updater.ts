import { Platform } from 'react-native';
import * as Updates from 'expo-updates';
import pkg from '../../package.json';

export const CURRENT_APP_VERSION = pkg.version || '1.0.0';
const GITHUB_RELEASE_API = 'https://api.github.com/repos/Tawhide16/scrollmeter-mobile/releases/latest';

export interface AppUpdateStatus {
  hasUpdate: boolean;
  updateType: 'ota' | 'apk' | 'none';
  latestVersion?: string;
  downloadUrl?: string;
  releaseNotes?: string;
}

function compareSemver(a: string, b: string): number {
  const pa = a.replace(/^v/i, '').split('.').map((n) => parseInt(n, 10) || 0);
  const pb = b.replace(/^v/i, '').split('.').map((n) => parseInt(n, 10) || 0);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const diff = (pa[i] || 0) - (pb[i] || 0);
    if (diff !== 0) return diff;
  }
  return 0;
}

/**
 * Checks for both Expo OTA JS updates and newer GitHub APK releases.
 */
export async function checkForAppUpdates(): Promise<AppUpdateStatus> {
  // 1. Check Expo OTA Update (if running in a standalone/EAS build)
  if (Platform.OS !== 'web' && !__DEV__) {
    try {
      const ota = await Updates.checkForUpdateAsync();
      if (ota.isAvailable) {
        return {
          hasUpdate: true,
          updateType: 'ota',
          latestVersion: 'New OTA Patch',
          releaseNotes: 'An instant app update is ready to download and apply.',
        };
      }
    } catch {
      // Ignore if running in Expo Go or offline
    }
  }

  // 2. Check remote GitHub Release for newer APK version
  try {
    const res = await fetch(GITHUB_RELEASE_API, {
      headers: { Accept: 'application/vnd.github+json' },
    });
    if (res.ok) {
      const data = await res.json();
      const tag = (data.tag_name || '').replace(/^v/i, '');
      if (tag && compareSemver(tag, CURRENT_APP_VERSION) > 0) {
        const apkAsset = Array.isArray(data.assets)
          ? data.assets.find((a: any) => String(a.name || '').endsWith('.apk'))
          : null;
        return {
          hasUpdate: true,
          updateType: 'apk',
          latestVersion: tag,
          downloadUrl: apkAsset?.browser_download_url || data.html_url,
          releaseNotes: data.name || `ScrollMeter v${tag} is now available.`,
        };
      }
    }
  } catch {
    // Offline or no releases published yet
  }

  return { hasUpdate: false, updateType: 'none', latestVersion: CURRENT_APP_VERSION };
}

export async function applyOtaUpdate(): Promise<boolean> {
  try {
    await Updates.fetchUpdateAsync();
    await Updates.reloadAsync();
    return true;
  } catch {
    return false;
  }
}

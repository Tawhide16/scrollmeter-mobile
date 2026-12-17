import { Platform as RNPlatform } from 'react-native';
import * as FileSystem from 'expo-file-system';
import { ViewingEvent, UserSettings } from '../types/scrollmeter';
import { validateImportPayload } from './export-helpers';

const VAULT_FILENAME = 'scrollmeter-device-vault.json';

interface DeviceVaultPayload {
  schemaVersion: '1.0';
  updatedAt: string;
  events: ViewingEvent[];
  settings: UserSettings;
}

/**
 * Prompts the user to pick a persistent folder on their Android device
 * (e.g. Documents or Downloads) that survives app uninstall.
 */
export async function requestDeviceVaultFolder(): Promise<string | null> {
  if (RNPlatform.OS !== 'android') return null;
  const SAF = (FileSystem as any).StorageAccessFramework;
  if (!SAF) return null;

  try {
    const perms = await SAF.requestDirectoryPermissionsAsync();
    if (perms.granted && perms.directoryUri) {
      return perms.directoryUri;
    }
    return null;
  } catch (err) {
    console.warn('SAF directory permission request failed:', err);
    return null;
  }
}

/**
 * Writes the full ScrollMeter backup (events + goals + settings) to the
 * user-selected device folder so it persists even if the app is uninstalled.
 */
export async function syncToDeviceVault(
  directoryUri: string,
  events: ViewingEvent[],
  settings: UserSettings
): Promise<boolean> {
  if (RNPlatform.OS !== 'android' || !directoryUri) return false;
  const SAF = (FileSystem as any).StorageAccessFramework;
  if (!SAF) return false;

  try {
    const existingFiles: string[] = await SAF.readDirectoryAsync(directoryUri);
    let targetUri = existingFiles.find((u) => decodeURIComponent(u).endsWith(VAULT_FILENAME));

    if (!targetUri) {
      targetUri = await SAF.createFileAsync(directoryUri, VAULT_FILENAME, 'application/json');
    }
    if (!targetUri) return false;

    const payload: DeviceVaultPayload = {
      schemaVersion: '1.0',
      updatedAt: new Date().toISOString(),
      events,
      settings,
    };

    await FileSystem.writeAsStringAsync(targetUri, JSON.stringify(payload, null, 2));
    return true;
  } catch (err) {
    console.warn('Failed to sync to device vault:', err);
    return false;
  }
}

/**
 * Reads and restores events + goals + settings from a previously saved
 * scrollmeter-device-vault.json in the user's chosen device folder.
 */
export async function restoreFromDeviceVault(directoryUri: string): Promise<{
  success: boolean;
  events?: ViewingEvent[];
  settings?: UserSettings;
  error?: string;
}> {
  if (RNPlatform.OS !== 'android' || !directoryUri) {
    return { success: false, error: 'Device Vault folder restore is supported on Android.' };
  }
  const SAF = (FileSystem as any).StorageAccessFramework;
  if (!SAF) return { success: false, error: 'StorageAccessFramework unavailable.' };

  try {
    const files: string[] = await SAF.readDirectoryAsync(directoryUri);
    const vaultUri = files.find((u) => decodeURIComponent(u).endsWith(VAULT_FILENAME));
    if (!vaultUri) {
      return {
        success: false,
        error: `No ${VAULT_FILENAME} found in the selected folder.`,
      };
    }

    const raw = await FileSystem.readAsStringAsync(vaultUri);
    const parsed = JSON.parse(raw);
    const validation = validateImportPayload(parsed);
    if (!validation.isValid || !validation.data) {
      return { success: false, error: validation.error || 'Corrupted vault file.' };
    }

    return {
      success: true,
      events: validation.data,
      settings: parsed.settings as UserSettings | undefined,
    };
  } catch (err) {
    return { success: false, error: 'Could not read Device Vault file.' };
  }
}

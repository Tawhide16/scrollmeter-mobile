import AsyncStorage from '@react-native-async-storage/async-storage';
import { ViewingEvent, UserSettings, Platform } from '../types/scrollmeter';
import { DEFAULT_USER_SETTINGS } from './mock-data';

const STORAGE_KEY_EVENTS = 'scrollmeter_mobile_events_v1';
const STORAGE_KEY_SETTINGS = 'scrollmeter_mobile_settings_v1';

/**
 * Loads stored viewing events. Never seeds fake/demo data for real users;
 * returns an empty array on fresh install or after "Delete All".
 */
export async function loadStoredEvents(): Promise<ViewingEvent[]> {
  try {
    const raw = await AsyncStorage.getItem(STORAGE_KEY_EVENTS);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        // Strip any legacy dummy/seed events so only real tracked data is shown
        return parsed.filter(
          (e) =>
            typeof e?.eventId === 'string' &&
            !e.eventId.startsWith('seed_') &&
            !e.eventId.startsWith('hist_')
        );
      }
    }
  } catch (err) {
    console.warn('Failed to load events from AsyncStorage:', err);
  }
  return [];
}

export async function saveStoredEvents(events: ViewingEvent[], retentionDays?: number): Promise<void> {
  try {
    let toSave = events;
    if (retentionDays && retentionDays > 0) {
      const cutoff = Date.now() - retentionDays * 24 * 60 * 60 * 1000;
      toSave = events.filter((e) => e.startedAt >= cutoff);
    }
    await AsyncStorage.setItem(STORAGE_KEY_EVENTS, JSON.stringify(toSave));
  } catch (err) {
    console.warn('Failed to save events to AsyncStorage:', err);
  }
}

export async function loadStoredSettings(): Promise<UserSettings> {
  try {
    const raw = await AsyncStorage.getItem(STORAGE_KEY_SETTINGS);
    if (raw) {
      return { ...DEFAULT_USER_SETTINGS, ...JSON.parse(raw) };
    }
  } catch (err) {
    console.warn('Failed to load settings from AsyncStorage:', err);
  }
  return DEFAULT_USER_SETTINGS;
}

export async function saveStoredSettings(settings: UserSettings): Promise<void> {
  try {
    await AsyncStorage.setItem(STORAGE_KEY_SETTINGS, JSON.stringify(settings));
  } catch (err) {
    console.warn('Failed to save settings to AsyncStorage:', err);
  }
}

export function purgeDataOlderThanDays(events: ViewingEvent[], days: number): ViewingEvent[] {
  if (days <= 0) return events;
  const cutoff = Date.now() - days * 24 * 60 * 60 * 1000;
  return events.filter((e) => e.startedAt >= cutoff);
}

export function purgeDataForPlatform(events: ViewingEvent[], platform: Platform): ViewingEvent[] {
  return events.filter((e) => e.platform !== platform);
}

export async function permanentlyDeleteAllLocalData(): Promise<void> {
  try {
    await AsyncStorage.multiRemove([STORAGE_KEY_EVENTS, STORAGE_KEY_SETTINGS]);
  } catch (err) {
    console.warn('Failed to clear AsyncStorage:', err);
  }
}

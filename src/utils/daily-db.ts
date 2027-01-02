import AsyncStorage from '@react-native-async-storage/async-storage';
import { Directory, File, Paths } from 'expo-file-system';
import { Platform } from 'react-native';
import { GoalTask } from '../types/goals';
import {
  TWENTY_FOUR_HOURS_MS,
  shouldShowDailyPopup,
  computeDailyTaskMetrics,
  mergeDailyTaskSnapshots,
} from './daily-metrics';

export { TWENTY_FOUR_HOURS_MS, shouldShowDailyPopup, computeDailyTaskMetrics };
const DAILY_ENTRIES_KEY = 'scrollmeter_daily_entries_v1';
const POPUP_LAST_AT_KEY = 'scrollmeter_daily_popup_last_at_v1';

export interface DailyEntryRecord {
  dateStr: string; // YYYY-MM-DD
  careerGoal: string;
  primarySkill: string;
  microHabit: string;
  alertThresholdMinutes: number;
  dismissed?: boolean;
  updatedAt: number;
}

export interface DailyDaySnapshot {
  dateStr: string;
  tasks: GoalTask[];
  entry: DailyEntryRecord | null;
  updatedAt: number;
}

function getDailyDbDir(): Directory | null {
  if (Platform.OS === 'web') return null;
  return new Directory(Paths.document, 'daily_db');
}

function ensureDailyDbDir(): Directory | null {
  const dir = getDailyDbDir();
  if (!dir) return null;
  if (!dir.exists) {
    dir.create({ intermediates: true, idempotent: true });
  }
  return dir;
}

export async function loadLastDailyPopupTimestamp(): Promise<number | undefined> {
  try {
    const raw = await AsyncStorage.getItem(POPUP_LAST_AT_KEY);
    if (raw) {
      const n = Number(raw);
      if (Number.isFinite(n) && n > 0) return n;
    }
    const dir = getDailyDbDir();
    if (dir && dir.exists) {
      const metaFile = new File(dir, 'popup_meta.json');
      if (metaFile.exists) {
        const txt = await metaFile.text();
        const parsed = JSON.parse(txt);
        if (typeof parsed?.lastPopupAt === 'number' && parsed.lastPopupAt > 0) {
          return parsed.lastPopupAt;
        }
      }
    }
  } catch {
    // ignore read errors
  }
  return undefined;
}

export async function saveLastDailyPopupTimestamp(tsMs: number): Promise<void> {
  try {
    await AsyncStorage.setItem(POPUP_LAST_AT_KEY, String(tsMs));
    const dir = ensureDailyDbDir();
    if (dir) {
      const metaFile = new File(dir, 'popup_meta.json');
      await metaFile.write(JSON.stringify({ lastPopupAt: tsMs }));
    }
  } catch (err) {
    console.warn('Failed to save daily popup timestamp:', err);
  }
}

export async function loadAllDailyEntries(): Promise<Record<string, DailyEntryRecord>> {
  try {
    const raw = await AsyncStorage.getItem(DAILY_ENTRIES_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object') return parsed;
    }
  } catch {
    // ignore
  }
  return {};
}

export async function saveDailyEntryForDate(entry: DailyEntryRecord): Promise<void> {
  try {
    const all = await loadAllDailyEntries();
    all[entry.dateStr] = entry;
    await AsyncStorage.setItem(DAILY_ENTRIES_KEY, JSON.stringify(all));

    const dir = ensureDailyDbDir();
    if (dir) {
      const dayFile = new File(dir, `${entry.dateStr}_entry.json`);
      await dayFile.write(JSON.stringify(entry));
    }
  } catch (err) {
    console.warn('Failed to save daily entry:', err);
  }
}

/**
 * Mirrors each date's tasks into its own date-keyed file under Paths.document/daily_db/
 * so older days remain safely persisted across restarts, updates, and offline use.
 */
export async function syncTasksToDatePartitionedDb(tasks: GoalTask[]): Promise<void> {
  try {
    const dir = ensureDailyDbDir();
    if (!dir) return;
    const byDate: Record<string, GoalTask[]> = {};
    for (const t of tasks) {
      if (!byDate[t.dateStr]) byDate[t.dateStr] = [];
      byDate[t.dateStr].push(t);
    }
    const activeFiles = new Set<string>();
    for (const [dateStr, dayTasks] of Object.entries(byDate)) {
      const filename = `${dateStr}_tasks.json`;
      activeFiles.add(filename);
      const dayFile = new File(dir, filename);
      await dayFile.write(JSON.stringify(dayTasks));
    }
    // Remove stale per-date task snapshot files after all tasks for a date are deleted
    for (const item of dir.list()) {
      if (item instanceof File) {
        const filename = item.uri.split('/').pop() || '';
        if (filename.endsWith('_tasks.json') && !activeFiles.has(filename)) {
          item.delete();
        }
      }
    }
  } catch (err) {
    console.warn('Failed to mirror date-partitioned tasks:', err);
  }
}

/**
 * Fallback reader that reconstructs all saved GoalTasks from date-partitioned
 * JSON snapshots under Paths.document/daily_db/ when AsyncStorage is missing/corrupt.
 */
export async function loadTasksFromDatePartitionedDb(): Promise<GoalTask[]> {
  try {
    const dir = getDailyDbDir();
    if (!dir || !dir.exists) return [];
    const snapshots: GoalTask[][] = [];
    for (const item of dir.list()) {
      if (item instanceof File) {
        const filename = item.uri.split('/').pop() || '';
        if (!filename.endsWith('_tasks.json')) continue;
        try {
          const raw = await item.text();
          const parsed = JSON.parse(raw);
          if (Array.isArray(parsed)) {
            snapshots.push(parsed as GoalTask[]);
          }
        } catch {
          // Skip corrupted single-day snapshot so other days still recover
        }
      }
    }
    return mergeDailyTaskSnapshots(snapshots);
  } catch (err) {
    console.warn('Failed to read date-partitioned tasks fallback:', err);
    return [];
  }
}

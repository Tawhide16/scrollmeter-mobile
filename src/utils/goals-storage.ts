import AsyncStorage from '@react-native-async-storage/async-storage';
import { Directory, File, Paths } from 'expo-file-system';
import { Platform } from 'react-native';
import { GoalTask } from '../types/goals';
import {
  syncTasksToDatePartitionedDb,
  loadTasksFromDatePartitionedDb,
} from './daily-db';

export { computeGoalTriggerTime, formatTimeDisplay } from './goal-time';

const GOALS_STORAGE_KEY = 'scrollmeter_private_goal_tasks_v1';

export function getPrivateVoicesDir(): Directory | null {
  if (Platform.OS === 'web') return null;
  return new Directory(Paths.document, 'goal_voices');
}

export function ensurePrivateVoicesDir(): Directory | null {
  const dir = getPrivateVoicesDir();
  if (!dir) return null;
  if (!dir.exists) {
    dir.create({ intermediates: true, idempotent: true });
  }
  return dir;
}

export async function loadGoalTasks(): Promise<GoalTask[]> {
  try {
    const raw = await AsyncStorage.getItem(GOALS_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed;
    }
  } catch (err) {
    console.warn('Failed to load goal tasks from AsyncStorage:', err);
  }

  // Fallback recovery from mirrored date-partitioned daily_db snapshots
  const recovered = await loadTasksFromDatePartitionedDb();
  if (recovered.length > 0) {
    try {
      await AsyncStorage.setItem(GOALS_STORAGE_KEY, JSON.stringify(recovered));
    } catch {
      // ignore re-hydration errors
    }
  }
  return recovered;
}

export async function saveGoalTasks(tasks: GoalTask[]): Promise<void> {
  try {
    await AsyncStorage.setItem(GOALS_STORAGE_KEY, JSON.stringify(tasks));
    await syncTasksToDatePartitionedDb(tasks);
  } catch (err) {
    console.warn('Failed to save goal tasks:', err);
  }
}

/**
 * Copies a picked or recorded audio file into app-private document storage
 * (Paths.document/goal_voices/) using the modern expo-file-system File/Directory API.
 * Survives cache clears and is deleted automatically on uninstall.
 */
export async function copyAudioToAppPrivateStorage(
  sourceUri: string,
  taskId: string,
  extHint: string = 'm4a'
): Promise<string> {
  if (Platform.OS === 'web') return sourceUri;
  const dir = ensurePrivateVoicesDir();
  if (!dir) return sourceUri;

  const cleanExt = extHint.replace(/[^a-zA-Z0-9]/g, '').toLowerCase() || 'm4a';
  const destFile = new File(dir, `voice_${taskId}_${Date.now()}.${cleanExt}`);
  const srcFile = new File(sourceUri);
  srcFile.copy(destFile);
  return destFile.uri;
}

export async function deletePrivateVoiceFile(voiceUri?: string): Promise<void> {
  if (!voiceUri || Platform.OS === 'web') return;
  try {
    const dir = getPrivateVoicesDir();
    if (dir && voiceUri.startsWith(dir.uri)) {
      const f = new File(voiceUri);
      if (f.exists) {
        f.delete();
      }
    }
  } catch (err) {
    console.warn('Failed to delete private voice file:', err);
  }
}

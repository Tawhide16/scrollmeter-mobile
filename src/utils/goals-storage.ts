import AsyncStorage from '@react-native-async-storage/async-storage';
import * as FileSystem from 'expo-file-system';
import { Platform } from 'react-native';
import { GoalTask } from '../types/goals';
export { computeGoalTriggerTime, formatTimeDisplay } from './goal-time';

const GOALS_STORAGE_KEY = 'scrollmeter_private_goal_tasks_v1';

function getVoicesDir(): string | null {
  if (Platform.OS === 'web') return null;
  const docDir = (FileSystem as any).documentDirectory as string | undefined;
  if (!docDir) return null;
  return `${docDir}goal_voices/`;
}

export async function ensurePrivateVoicesDir(): Promise<string | null> {
  const dir = getVoicesDir();
  if (!dir) return null;
  const info = await FileSystem.getInfoAsync(dir);
  if (!info.exists) {
    await FileSystem.makeDirectoryAsync(dir, { intermediates: true });
  }
  return dir;
}

export async function loadGoalTasks(): Promise<GoalTask[]> {
  try {
    const raw = await AsyncStorage.getItem(GOALS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch (err) {
    console.warn('Failed to load goal tasks:', err);
    return [];
  }
}

export async function saveGoalTasks(tasks: GoalTask[]): Promise<void> {
  try {
    await AsyncStorage.setItem(GOALS_STORAGE_KEY, JSON.stringify(tasks));
  } catch (err) {
    console.warn('Failed to save goal tasks:', err);
  }
}

/**
 * Copies a picked or recorded audio file into app-private storage
 * (FileSystem.documentDirectory/goal_voices/) so no external app can access it
 * and it is automatically deleted when the app is uninstalled.
 */
export async function copyAudioToAppPrivateStorage(
  sourceUri: string,
  taskId: string,
  extHint: string = 'm4a'
): Promise<string> {
  if (Platform.OS === 'web') return sourceUri;
  const dir = await ensurePrivateVoicesDir();
  if (!dir) return sourceUri;

  const cleanExt = extHint.replace(/[^a-zA-Z0-9]/g, '').toLowerCase() || 'm4a';
  const destUri = `${dir}voice_${taskId}_${Date.now()}.${cleanExt}`;
  await FileSystem.copyAsync({ from: sourceUri, to: destUri });
  return destUri;
}

export async function deletePrivateVoiceFile(voiceUri?: string): Promise<void> {
  if (!voiceUri || Platform.OS === 'web') return;
  try {
    const dir = getVoicesDir();
    if (dir && voiceUri.startsWith(dir)) {
      const info = await FileSystem.getInfoAsync(voiceUri);
      if (info.exists) {
        await FileSystem.deleteAsync(voiceUri, { idempotent: true });
      }
    }
  } catch (err) {
    console.warn('Failed to delete private voice file:', err);
  }
}

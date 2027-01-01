import { NativeModules, Platform } from 'react-native';
import * as Notifications from 'expo-notifications';
import { GoalAlarmPermissions, GoalTask } from '../types/goals';
import { computeGoalTriggerTime } from './goals-storage';
import { requestNotificationPermissions } from './notifications';

interface GoalAlarmNativeType {
  scheduleTaskAlarm(
    taskId: string,
    title: string,
    note: string,
    priority: string,
    dateStr: string,
    timeStr: string,
    triggerAtMs: number,
    voiceUri: string
  ): Promise<boolean>;
  cancelTaskAlarm(taskId: string): Promise<boolean>;
  testIncomingCallNow(title: string, note: string, voiceUri: string): Promise<boolean>;
  consumePendingTaskUpdates?(): Promise<PendingNativeTaskUpdate[]>;
  checkPermissions(): Promise<{
    notificationsGranted: boolean;
    exactAlarmGranted: boolean;
    fullScreenIntentGranted: boolean;
    batteryOptimizationIgnored: boolean;
  }>;
  openExactAlarmSettings(): void;
  openFullScreenIntentSettings(): void;
  openNotificationSettings(): void;
  openBatteryOptimizationSettings(): void;
}

const NativeGoalAlarm: GoalAlarmNativeType | undefined =
  Platform.OS === 'android' ? NativeModules.GoalAlarm : undefined;

export function isGoalCallNativeAvailable(): boolean {
  return Platform.OS === 'android' && !!NativeGoalAlarm;
}

export async function checkGoalAlarmPermissions(): Promise<GoalAlarmPermissions> {
  if (!NativeGoalAlarm) {
    return {
      available: false,
      notificationsGranted: false,
      exactAlarmGranted: false,
      fullScreenIntentGranted: false,
      batteryOptimizationIgnored: false,
    };
  }

  try {
    const res = await NativeGoalAlarm.checkPermissions();
    return { available: true, ...res };
  } catch {
    return {
      available: true,
      notificationsGranted: false,
      exactAlarmGranted: false,
      fullScreenIntentGranted: false,
      batteryOptimizationIgnored: false,
    };
  }
}

export async function requestGoalCallPermissions(): Promise<GoalAlarmPermissions> {
  await requestNotificationPermissions();
  return checkGoalAlarmPermissions();
}

export function openExactAlarmSettings(): void {
  NativeGoalAlarm?.openExactAlarmSettings();
}

export function openFullScreenIntentSettings(): void {
  NativeGoalAlarm?.openFullScreenIntentSettings();
}

export function openGoalNotificationSettings(): void {
  NativeGoalAlarm?.openNotificationSettings();
}

export function openBatteryOptimizationSettings(): void {
  NativeGoalAlarm?.openBatteryOptimizationSettings();
}

export interface PendingNativeTaskUpdate {
  taskId: string;
  action: 'done' | 'snooze' | string;
  snoozeUntilMs?: number;
}

export async function consumePendingNativeTaskUpdates(): Promise<PendingNativeTaskUpdate[]> {
  if (!NativeGoalAlarm?.consumePendingTaskUpdates) return [];
  try {
    const res = await NativeGoalAlarm.consumePendingTaskUpdates();
    return Array.isArray(res) ? res : [];
  } catch {
    return [];
  }
}

export async function testIncomingGoalCall(task: {
  title: string;
  note?: string;
  voiceUri?: string;
}): Promise<boolean> {
  if (!NativeGoalAlarm) return false;
  try {
    return await NativeGoalAlarm.testIncomingCallNow(
      task.title,
      task.note || '',
      task.voiceUri || ''
    );
  } catch {
    return false;
  }
}

/**
 * Schedules or cancels exact native alarms/notifications based on task priority & completion.
 * - Important: exact alarm -> incoming call screen + ringtone + voice
 * - Medium (if time set): normal notification
 * - Low or Completed: cancelled (never fires)
 */
export async function syncGoalTaskAlarm(task: GoalTask): Promise<void> {
  await cancelGoalTaskAlarm(task.id);

  if (task.completed || task.priority === 'low' || !task.timeStr) {
    return;
  }

  const triggerMs = computeGoalTriggerTime(task.dateStr, task.timeStr);
  if (!triggerMs || triggerMs <= Date.now()) {
    return;
  }

  if (NativeGoalAlarm) {
    await NativeGoalAlarm.scheduleTaskAlarm(
      task.id,
      task.title,
      task.note || '',
      task.priority,
      task.dateStr,
      task.timeStr,
      triggerMs,
      task.voiceUri || ''
    );
    return;
  }

  // Fallback for Expo Go / iOS (Medium/Important scheduled notification)
  if (Platform.OS !== 'web') {
    try {
      await Notifications.scheduleNotificationAsync({
        identifier: `goal_${task.id}`,
        content: {
          title:
            task.priority === 'important'
              ? `Goal Call Reminder: ${task.title}`
              : `Goal Reminder: ${task.title}`,
          body: task.note || 'Tap to open your Goals list',
          sound: true,
        },
        trigger: {
          type: Notifications.SchedulableTriggerInputTypes.DATE,
          date: new Date(triggerMs),
        },
      });
    } catch {}
  }
}

export async function cancelGoalTaskAlarm(taskId: string): Promise<void> {
  if (NativeGoalAlarm) {
    try {
      await NativeGoalAlarm.cancelTaskAlarm(taskId);
    } catch {}
  }
  if (Platform.OS !== 'web') {
    try {
      await Notifications.cancelScheduledNotificationAsync(`goal_${taskId}`);
    } catch {}
  }
}

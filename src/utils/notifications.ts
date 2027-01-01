import { Platform } from 'react-native';
import * as Notifications from 'expo-notifications';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { toDateKey } from './analytics';
import { UserGoalProfile } from '../types/scrollmeter';

if (Platform.OS !== 'web') {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowAlert: true,
      shouldPlaySound: true,
      shouldSetBadge: false,
      shouldShowBanner: true,
      shouldShowList: true,
    }),
  });
}

const DAILY_REPORT_ID = 'scrollmeter-daily-report';
const NIGHT_OWL_ID = 'scrollmeter-night-owl';
const LAST_GOAL_NUDGE_KEY = 'scrollmeter_last_goal_nudge_day_min';

export async function requestNotificationPermissions(): Promise<boolean> {
  if (Platform.OS === 'web') return false;
  try {
    const { status: existingStatus } = await Notifications.getPermissionsAsync();
    let finalStatus = existingStatus;
    if (existingStatus !== 'granted') {
      const { status } = await Notifications.requestPermissionsAsync();
      finalStatus = status;
    }

    if (Platform.OS === 'android') {
      await Notifications.setNotificationChannelAsync('wellbeing', {
        name: 'ScrollMeter Wellbeing',
        importance: Notifications.AndroidImportance.HIGH,
        vibrationPattern: [0, 200, 150, 200],
        lightColor: '#72f534',
      });
    }

    return finalStatus === 'granted';
  } catch (err) {
    console.warn('Notification permission check failed:', err);
    return false;
  }
}

export async function syncWellbeingNotifications(params: {
  dailyReportEnabled: boolean;
  dailyReportTime: string;
  nightOwlModeEnabled: boolean;
}): Promise<{ scheduledDaily: boolean; scheduledNightOwl: boolean }> {
  if (Platform.OS === 'web') {
    return { scheduledDaily: false, scheduledNightOwl: false };
  }

  try {
    await Notifications.cancelAllScheduledNotificationsAsync();

    let scheduledDaily = false;
    let scheduledNightOwl = false;

    const granted = await requestNotificationPermissions();
    if (!granted) {
      return { scheduledDaily: false, scheduledNightOwl: false };
    }

    if (params.dailyReportEnabled) {
      const [hStr, mStr] = (params.dailyReportTime || '21:00').split(':');
      const hour = Math.min(23, Math.max(0, parseInt(hStr, 10) || 21));
      const minute = Math.min(59, Math.max(0, parseInt(mStr, 10) || 0));

      await Notifications.scheduleNotificationAsync({
        identifier: DAILY_REPORT_ID,
        content: {
          title: 'ScrollMeter Daily Wellbeing Report',
          body: 'Tap to review your short-form watch time, burnout risk, and mindful streak today.',
          sound: true,
        },
        trigger: {
          type: Notifications.SchedulableTriggerInputTypes.DAILY,
          hour,
          minute,
        },
      });
      scheduledDaily = true;
    }

    if (params.nightOwlModeEnabled) {
      await Notifications.scheduleNotificationAsync({
        identifier: NIGHT_OWL_ID,
        content: {
          title: 'Night-Owl Guardrail Active',
          body: 'It is 11:00 PM. Late-night doomscrolling increases burnout risk—consider winding down.',
          sound: true,
        },
        trigger: {
          type: Notifications.SchedulableTriggerInputTypes.DAILY,
          hour: 23,
          minute: 0,
        },
      });
      scheduledNightOwl = true;
    }

    return { scheduledDaily, scheduledNightOwl };
  } catch (err) {
    console.warn('Failed to schedule notifications:', err);
    return { scheduledDaily: false, scheduledNightOwl: false };
  }
}

/**
 * Automatically sends a personalized goal nudge when scrolling crosses
 * the user's 30m / 40m threshold (e.g. "You lost 30 minutes. You can learn English right now!")
 */
export async function maybeSendGoalThresholdNotification(
  todayMinutes: number,
  goalProfile?: UserGoalProfile
): Promise<boolean> {
  if (Platform.OS === 'web') return false;
  const threshold = goalProfile?.alertThresholdMinutes || 30;
  if (todayMinutes < threshold) return false;

  const todayKey = toDateKey(new Date());
  const bucket = Math.floor(todayMinutes / threshold) * threshold;
  const stamp = `${todayKey}_${bucket}`;

  try {
    const last = await AsyncStorage.getItem(LAST_GOAL_NUDGE_KEY);
    if (last === stamp) return false;

    const granted = await requestNotificationPermissions();
    if (!granted) return false;

    const skill = goalProfile?.primarySkill?.trim() || 'work on your career goal';
    const career = goalProfile?.careerGoal?.trim();
    const habit = goalProfile?.microHabit?.trim();

    let body = `You lost ${bucket} minutes scrolling! Instead, you can ${skill} for ${bucket} minutes right now`;
    if (career) body += ` toward your goal: ${career}`;
    body += '.';
    if (habit) body += ` Next step: ${habit}`;

    await Notifications.scheduleNotificationAsync({
      content: {
        title: `${bucket}m Lost Scrolling — Reclaim Your Time!`,
        body,
        sound: true,
      },
      trigger: null,
    });

    await AsyncStorage.setItem(LAST_GOAL_NUDGE_KEY, stamp);
    return true;
  } catch {
    return false;
  }
}

export async function sendTestWellbeingNotification(
  todayCount: number,
  goalProfile?: UserGoalProfile
): Promise<boolean> {
  if (Platform.OS === 'web') return false;
  try {
    const granted = await requestNotificationPermissions();
    if (!granted) return false;

    const skill = goalProfile?.primarySkill?.trim();
    const threshold = goalProfile?.alertThresholdMinutes || 30;
    const body = skill
      ? `You have logged ${todayCount} short videos today. Remember: instead of ${threshold}m scrolling, you can ${skill}!`
      : `You have logged ${todayCount} short videos today. Keep your mindful streak alive!`;

    await Notifications.scheduleNotificationAsync({
      content: {
        title: 'ScrollMeter Goal & Wellbeing Alert',
        body,
        sound: true,
      },
      trigger: null,
    });
    return true;
  } catch (err) {
    console.warn('Test notification failed:', err);
    return false;
  }
}

import { Platform } from 'react-native';
import * as Notifications from 'expo-notifications';
import * as Device from 'expo-device';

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

export async function requestNotificationPermissions(): Promise<boolean> {
  if (Platform.OS === 'web') return false;
  if (!Device.isDevice) {
    // Allow local notifications to be tested on emulators too
  }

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
        importance: Notifications.AndroidImportance.DEFAULT,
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
          title: '📊 ScrollMeter Daily Wellbeing Report',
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
          title: '🦉 Night-Owl Guardrail Active',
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

export async function sendTestWellbeingNotification(todayCount: number): Promise<boolean> {
  if (Platform.OS === 'web') return false;
  try {
    const granted = await requestNotificationPermissions();
    if (!granted) return false;

    await Notifications.scheduleNotificationAsync({
      content: {
        title: '📱 ScrollMeter Alert Test',
        body: `You have logged ${todayCount} short videos today. Keep your mindful streak alive!`,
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

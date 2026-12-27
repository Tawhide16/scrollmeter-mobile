export type GoalPriority = 'important' | 'medium' | 'low';

export interface GoalTask {
  id: string;
  title: string;
  note?: string;
  dateStr: string; // YYYY-MM-DD
  timeStr?: string; // HH:mm (required for 'important')
  priority: GoalPriority;
  voiceUri?: string; // App-private URI inside documentDirectory/goal_voices/
  voiceLabel?: string;
  completed: boolean;
  createdAt: number;
  updatedAt: number;
}

export interface GoalAlarmPermissions {
  available: boolean;
  notificationsGranted: boolean;
  exactAlarmGranted: boolean;
  fullScreenIntentGranted: boolean;
  batteryOptimizationIgnored: boolean;
}

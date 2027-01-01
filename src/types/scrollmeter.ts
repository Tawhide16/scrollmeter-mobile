export type Platform = 'youtube' | 'instagram' | 'tiktok' | 'facebook';

export interface ViewingEvent {
  eventId: string;
  platform: Platform;
  contentType: 'short' | 'reel' | 'video';
  contentId: string;
  contentUrl?: string;
  title?: string;
  creatorId?: string;
  creatorName: string;
  creatorAvatar?: string;
  thumbnailUrl?: string;
  startedAt: number; // timestamp ms
  watchSeconds: number;
  detectionConfidence: 'high' | 'medium';
}

export interface UserGoalProfile {
  careerGoal: string;       // e.g. "Become a Senior Software Engineer"
  primarySkill: string;     // e.g. "Learn English"
  microHabit: string;       // e.g. "Practice 15 English words"
  alertThresholdMinutes: number; // 30 or 40 minutes
  onboardingCompleted: boolean;
  lastPopupAt?: number;     // timestamp ms of last completed or dismissed daily popup
}

export interface UserSettings {
  trackingPaused: boolean;
  enabledPlatforms: Record<Platform, boolean>;
  viewThresholdSeconds: number; // default: 2
  dailyLimitMinutes?: number; // default: 30
  dailyReportEnabled: boolean;
  dailyReportTime: string; // "21:00"
  nightOwlModeEnabled?: boolean; // default: true
  overlayTrackerEnabled?: boolean; // floating badge on IG/YT/FB
  deviceVaultUri?: string; // SAF directory URI surviving uninstall
  goalProfile?: UserGoalProfile;
  permissionSetupCompleted?: boolean;
  inPageIndicatorEnabled: boolean;
  inPageIndicatorPosition: 'top-right' | 'top-left' | 'bottom-right' | 'bottom-left';
  retentionDays: number; // 7, 30, 90, 0 (forever)
  storageBackend: 'async_storage';
  encryptionEnabled: boolean;
  cloudSyncEnabled: boolean; // default: false (strictly local-first)
  encryptionPassphraseSet?: boolean;
  lastExportDate?: string;
}

export interface DailySummary {
  dateStr: string; // YYYY-MM-DD
  total: number;
  estimatedSeconds: number;
  uniqueCreatorsCount: number;
  platformBreakdown: Record<Platform, number>;
  trendVsLastWeekPercent: number;
}

export interface CreatorSummary {
  creatorName: string;
  creatorAvatar?: string;
  totalViews: number;
  totalSeconds: number;
  platforms: Platform[];
  recentTitle?: string;
  latestWatchedAt: number;
}

export interface WeeklyTrendDay {
  dayName: string; // 'Mon', 'Tue', 'Wed', etc.
  dateStr: string;
  count: number;
  isToday?: boolean;
  isPeak?: boolean;
}

export interface PlatformTimeBreakdown {
  platform: Platform;
  label: string;
  count: number;
  seconds: number;
  hours: number;
  percentage: number;
}

export interface TimeframeAnalytics {
  timeframe: 'day' | 'week' | 'month';
  title: string;
  subtitle: string;
  totalSeconds: number;
  totalHours: number;
  totalReels: number;
  hoursLostText: string;
  watchTimeFormatted: string;
  wakingHoursLostPercent: number;
  avgDailySeconds: number;
  avgDailyHours: number;
  avgDailyFormatted: string;
  avgDailyReels: number;
  activeDaysCount: number;
  equivalentActivity: {
    podcasts: number;
    bookPages: number;
    workouts: number;
  };
  platformBreakdown: PlatformTimeBreakdown[];
  peakDay?: {
    dayName: string;
    dateStr: string;
    count: number;
    hours: number;
    formattedTime: string;
  };
  lowestDay?: {
    dayName: string;
    dateStr: string;
    count: number;
    hours: number;
    formattedTime: string;
  };
  weeklyDays?: {
    dayName: string;
    dateStr: string;
    count: number;
    seconds: number;
    hours: number;
    isToday: boolean;
    isPeak: boolean;
  }[];
  monthlyWeeks?: {
    weekLabel: string;
    count: number;
    seconds: number;
    hours: number;
  }[];
  trendVsPreviousPercent: number;
}

export interface WellbeingMilestone {
  id: string;
  title: string;
  description: string;
  icon: string;
  unlocked: boolean;
  progressPercent: number;
}

export interface WellbeingStreakSummary {
  currentStreakDays: number;
  longestStreakDays: number;
  totalDaysMonitored: number;
  mindfulDaysCount: number;
  milestones: WellbeingMilestone[];
}

export interface HourlyActivityPoint {
  hour: number;
  label: string;
  count: number;
  seconds: number;
  percentage: number;
}

export interface DiversityMetrics {
  score: number; // 0 - 100
  totalCreators: number;
  dominantCreator: string | null;
  dominantCreatorShare: number; // percentage
  assessment: 'High (Broad discovery)' | 'Moderate (Balanced mix)' | 'Low (Deep binge-watching)';
}

export interface SessionVelocityMetrics {
  totalSessions: number;
  avgSessionSeconds: number;
  longestSessionSeconds: number;
  reelsPerHourVelocity: number;
}

export interface BurnoutRiskMetrics {
  score: number; // 0 - 100
  level: 'Low' | 'Moderate' | 'High' | 'Severe';
  nightOwlMinutes: number;
  factors: string[];
}

export interface PlatformParityRatio {
  score: number; // 0 - 100
  dominantPlatform: Platform | null;
  dominantPlatformShare: number;
  status: 'Balanced' | 'Moderate Skew' | 'Monopolized';
}

import React from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  StyleSheet,
} from 'react-native';
import {
  Eye,
  TrendingUp,
  Bell,
  ChevronRight,
  Clock,
  Sparkles,
  Target,
} from 'lucide-react-native';
import { ViewingEvent, UserSettings, Platform } from '../types/scrollmeter';
import { GoalTask } from '../types/goals';
import { computeDailyTaskMetrics } from '../utils/daily-db';
import { formatTimeDisplay } from '../utils/goal-time';
import {
  buildDailySummary,
  getWeeklyTrend,
  getTopCreators,
  calculateWellbeingStreaks,
  formatDuration,
  toDateKey,
} from '../utils/analytics';
import { PlatformIcon, getPlatformLabel } from '../components/PlatformBadge';
import { AchievementCard } from '../components/AchievementCard';
import { COLORS } from '../theme/colors';

interface OverviewScreenProps {
  events: ViewingEvent[];
  goalTasks: GoalTask[];
  settings: UserSettings;
  onNavigateTab: (tab: 'overview' | 'goals' | 'history' | 'simulator' | 'creators' | 'settings') => void;
  onSelectPlatformFilter: (platform: Platform) => void;
  onToggleDailyReport: () => void;
}

export function OverviewScreen({
  events,
  goalTasks,
  settings,
  onNavigateTab,
  onSelectPlatformFilter,
  onToggleDailyReport,
}: OverviewScreenProps) {
  const summary = buildDailySummary(events);
  const todayStr = toDateKey(new Date());
  const taskMetrics = computeDailyTaskMetrics(goalTasks, todayStr);
  const weeklyTrend = getWeeklyTrend(events);
  const topCreators = getTopCreators(events, 3);
  const streakSummary = calculateWellbeingStreaks(events);
  const recentEvent = events.length > 0 ? events[0] : null;

  const platformsActiveCount = Object.values(settings.enabledPlatforms).filter(Boolean).length;
  const maxWeeklyCount = Math.max(1, ...weeklyTrend.map((d) => d.count));

  const getRelativeTime = (timestamp?: number) => {
    if (!timestamp) return 'Just now';
    const diffSec = Math.floor((Date.now() - timestamp) / 1000);
    if (diffSec < 60) return 'Just now';
    const diffMin = Math.floor(diffSec / 60);
    if (diffMin < 60) return `${diffMin}m ago`;
    const diffHr = Math.floor(diffMin / 60);
    if (diffHr < 24) return `${diffHr}h ago`;
    return `${Math.floor(diffHr / 24)}d ago`;
  };

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
      showsVerticalScrollIndicator={false}
    >
      <Text style={styles.sectionHeading}>Your attention, in numbers</Text>

      {/* Hero Card */}
      <View style={styles.heroCard}>
        <View style={styles.heroLeft}>
          <View style={styles.eyeCircle}>
            <Eye size={24} color={COLORS.accent} strokeWidth={2.2} />
          </View>
          <View>
            <View style={styles.heroCountRow}>
              <Text style={styles.heroCount}>{summary.total}</Text>
              <Text style={styles.heroCountLabel}>Shorts watched</Text>
            </View>
            <Text style={styles.heroSubtext}>
              across {platformsActiveCount} platforms · {formatDuration(summary.estimatedSeconds)}
            </Text>
          </View>
        </View>

        <View style={styles.trendBadge}>
          <TrendingUp size={13} color={COLORS.accent} />
          <Text style={styles.trendText}>+{summary.trendVsLastWeekPercent}%</Text>
        </View>
      </View>

      {/* Real-Time Today's Tasks Card */}
      <TouchableOpacity
        style={styles.goalCard}
        activeOpacity={0.8}
        onPress={() => onNavigateTab('goals')}
      >
        <View style={styles.goalHeader}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <Clock size={15} color={COLORS.accent} />
            <Text style={styles.goalTitle}>Today's Tasks (Live)</Text>
          </View>
          <Text style={styles.goalEditLink}>Manage →</Text>
        </View>
        {taskMetrics.total === 0 ? (
          <Text style={styles.goalBody}>
            No tasks for today yet — tap here to add a task in Goals.
          </Text>
        ) : (
          <View style={{ gap: 8, marginTop: 4 }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
              <View style={{ alignItems: 'center', flex: 1 }}>
                <Text style={{ color: COLORS.textPrimary, fontSize: 18, fontWeight: '800' }}>
                  {taskMetrics.total}
                </Text>
                <Text style={{ color: COLORS.textMuted, fontSize: 11 }}>Total</Text>
              </View>
              <View style={{ alignItems: 'center', flex: 1 }}>
                <Text style={{ color: COLORS.accent, fontSize: 18, fontWeight: '800' }}>
                  {taskMetrics.completed}
                </Text>
                <Text style={{ color: COLORS.textMuted, fontSize: 11 }}>Completed</Text>
              </View>
              <View style={{ alignItems: 'center', flex: 1 }}>
                <Text style={{ color: COLORS.amber, fontSize: 18, fontWeight: '800' }}>
                  {taskMetrics.pending}
                </Text>
                <Text style={{ color: COLORS.textMuted, fontSize: 11 }}>Pending</Text>
              </View>
              <View style={{ alignItems: 'center', flex: 1 }}>
                <Text style={{ color: '#60a5fa', fontSize: 18, fontWeight: '800' }}>
                  {taskMetrics.upcoming.length}
                </Text>
                <Text style={{ color: COLORS.textMuted, fontSize: 11 }}>Upcoming</Text>
              </View>
            </View>
            {taskMetrics.upcoming.length > 0 && (
              <Text style={styles.goalBody} numberOfLines={1}>
                Next:{' '}
                <Text style={{ color: COLORS.accent, fontWeight: '700' }}>
                  {taskMetrics.upcoming[0].title}
                </Text>
                {taskMetrics.upcoming[0].timeStr
                  ? ` at ${formatTimeDisplay(taskMetrics.upcoming[0].timeStr)}`
                  : ''}
              </Text>
            )}
          </View>
        )}
      </TouchableOpacity>

      {/* Career & Goal Focus Card */}
      {settings.goalProfile?.onboardingCompleted && (
        <TouchableOpacity
          style={styles.goalCard}
          activeOpacity={0.8}
          onPress={() => onNavigateTab('settings')}
        >
          <View style={styles.goalHeader}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <Target size={15} color={COLORS.accent} />
              <Text style={styles.goalTitle}>
                {settings.goalProfile.careerGoal || 'Your Focus Goal'}
              </Text>
            </View>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <Text style={styles.goalThreshold}>
                Alert at {settings.goalProfile.alertThresholdMinutes || 30}m
              </Text>
              <Text style={styles.goalEditLink}>Edit →</Text>
            </View>
          </View>
          {settings.goalProfile.primarySkill ? (
            <Text style={styles.goalBody}>
              Lost {Math.round(summary.estimatedSeconds / 60)}m today — you can{' '}
              <Text style={{ color: COLORS.accent, fontWeight: '700' }}>
                {settings.goalProfile.primarySkill}
              </Text>{' '}
              instead!
            </Text>
          ) : null}
        </TouchableOpacity>
      )}

      {/* Platform Breakdown Grid */}
      <View style={styles.platformGrid}>
        {(['youtube', 'instagram', 'tiktok', 'facebook'] as Platform[]).map((p) => {
          const count = summary.platformBreakdown[p] || 0;
          return (
            <TouchableOpacity
              key={p}
              style={styles.platformCard}
              activeOpacity={0.75}
              onPress={() => onSelectPlatformFilter(p)}
            >
              <View style={styles.platformCardTop}>
                <PlatformIcon platform={p} size={22} />
                <Text style={styles.platformCount}>{count}</Text>
              </View>
              <Text style={styles.platformName}>{getPlatformLabel(p)}</Text>
            </TouchableOpacity>
          );
        })}
      </View>

      {/* Weekly Trend Bar Chart */}
      <View style={styles.card}>
        <View style={styles.cardHeader}>
          <Text style={styles.cardTitle}>Your Weekly Trend</Text>
          <TouchableOpacity onPress={() => onNavigateTab('history')}>
            <Text style={styles.linkText}>Details →</Text>
          </TouchableOpacity>
        </View>

        <View style={styles.chartRow}>
          {weeklyTrend.map((day) => {
            const heightPct = Math.max(8, Math.round((day.count / maxWeeklyCount) * 100));
            return (
              <View key={day.dateStr} style={styles.barCol}>
                <Text style={styles.barValue}>{day.count}</Text>
                <View style={styles.barTrack}>
                  <View
                    style={[
                      styles.barFill,
                      {
                        height: `${heightPct}%`,
                        backgroundColor: day.isToday
                          ? COLORS.accent
                          : day.isPeak
                          ? '#4ade80'
                          : '#2c4731',
                      },
                    ]}
                  />
                </View>
                <Text style={[styles.barDay, day.isToday && { color: COLORS.accent, fontWeight: '700' }]}>
                  {day.dayName}
                </Text>
              </View>
            );
          })}
        </View>
      </View>

      {/* Top Creators Preview */}
      <View style={styles.card}>
        <View style={styles.cardHeader}>
          <Text style={styles.cardTitle}>Top Creators</Text>
          <TouchableOpacity onPress={() => onNavigateTab('creators')}>
            <Text style={styles.linkText}>View All →</Text>
          </TouchableOpacity>
        </View>

        {topCreators.length === 0 ? (
          <Text style={styles.emptyText}>No creator activity yet.</Text>
        ) : (
          <View style={styles.creatorList}>
            {topCreators.map((c, idx) => (
              <View key={c.creatorName} style={styles.creatorRow}>
                <View style={styles.creatorLeft}>
                  <View style={styles.rankBadge}>
                    <Text style={styles.rankText}>#{idx + 1}</Text>
                  </View>
                  <View>
                    <Text style={styles.creatorName}>{c.creatorName}</Text>
                    <Text style={styles.creatorSub}>
                      {c.totalViews} reels · {formatDuration(c.totalSeconds)}
                    </Text>
                  </View>
                </View>
                <View style={styles.creatorPlatforms}>
                  {c.platforms.slice(0, 2).map((pl) => (
                    <PlatformIcon key={pl} platform={pl} size={16} />
                  ))}
                </View>
              </View>
            ))}
          </View>
        )}
      </View>

      {/* Recent Activity */}
      {recentEvent && (
        <TouchableOpacity
          style={styles.recentCard}
          activeOpacity={0.8}
          onPress={() => onNavigateTab('history')}
        >
          <View style={styles.recentLeft}>
            <PlatformIcon platform={recentEvent.platform} size={26} />
            <View style={{ flex: 1 }}>
              <Text style={styles.recentTitle} numberOfLines={1}>
                {recentEvent.title || recentEvent.creatorName}
              </Text>
              <Text style={styles.recentMeta}>
                {recentEvent.creatorName} · {getRelativeTime(recentEvent.startedAt)}
              </Text>
            </View>
          </View>
          <ChevronRight size={18} color={COLORS.textMuted} />
        </TouchableOpacity>
      )}

      {/* Mindful Streaks & Milestones */}
      <AchievementCard streakSummary={streakSummary} />

      {/* Daily Wellbeing Report Toggle */}
      <TouchableOpacity
        style={styles.reportCard}
        activeOpacity={0.8}
        onPress={onToggleDailyReport}
      >
        <View style={styles.reportLeft}>
          <View style={styles.bellCircle}>
            <Bell size={16} color={settings.dailyReportEnabled ? COLORS.accent : COLORS.textMuted} />
          </View>
          <View>
            <Text style={styles.reportTitle}>Daily Wellbeing Report</Text>
            <Text style={styles.reportSub}>
              {settings.dailyReportEnabled
                ? `Scheduled daily at ${settings.dailyReportTime}`
                : 'Notifications paused'}
            </Text>
          </View>
        </View>
        <View
          style={[
            styles.togglePill,
            settings.dailyReportEnabled ? styles.toggleOn : styles.toggleOff,
          ]}
        >
          <Text
            style={[
              styles.toggleText,
              { color: settings.dailyReportEnabled ? '#000' : COLORS.textMuted },
            ]}
          >
            {settings.dailyReportEnabled ? 'ON' : 'OFF'}
          </Text>
        </View>
      </TouchableOpacity>

      {/* Quick Simulator CTA */}
      <TouchableOpacity
        style={styles.simCta}
        activeOpacity={0.85}
        onPress={() => onNavigateTab('simulator')}
      >
        <Sparkles size={16} color="#000" />
        <Text style={styles.simCtaText}>Open Interactive Feed Simulator</Text>
      </TouchableOpacity>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.bgPrimary },
  content: { padding: 16, gap: 14, paddingBottom: 32 },
  sectionHeading: {
    color: COLORS.textSecondary,
    fontSize: 16,
    fontWeight: '700',
    letterSpacing: -0.3,
  },
  heroCard: {
    backgroundColor: COLORS.bgCard,
    borderWidth: 1,
    borderColor: COLORS.borderCard,
    borderRadius: 20,
    padding: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  heroLeft: { flexDirection: 'row', alignItems: 'center', gap: 12, flex: 1 },
  eyeCircle: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: '#203122',
    borderWidth: 1,
    borderColor: '#2d4630',
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroCountRow: { flexDirection: 'row', alignItems: 'baseline', gap: 6 },
  heroCount: { color: COLORS.textPrimary, fontSize: 28, fontWeight: '800' },
  heroCountLabel: { color: COLORS.textSecondary, fontSize: 13, fontWeight: '600' },
  heroSubtext: { color: COLORS.textMuted, fontSize: 11, marginTop: 2 },
  trendBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: COLORS.accentSoft,
    borderWidth: 1,
    borderColor: COLORS.accentBorder,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 99,
  },
  trendText: { color: COLORS.accent, fontSize: 11, fontWeight: '700' },
  platformGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  platformCard: {
    width: '48.4%',
    backgroundColor: COLORS.bgCard,
    borderWidth: 1,
    borderColor: COLORS.borderCard,
    borderRadius: 16,
    padding: 12,
    gap: 6,
  },
  platformCardTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  platformCount: { color: COLORS.textPrimary, fontSize: 20, fontWeight: '800' },
  platformName: { color: COLORS.textMuted, fontSize: 12, fontWeight: '600' },
  card: {
    backgroundColor: COLORS.bgCard,
    borderWidth: 1,
    borderColor: COLORS.borderCard,
    borderRadius: 18,
    padding: 15,
    gap: 12,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  cardTitle: { color: COLORS.textPrimary, fontSize: 14, fontWeight: '700' },
  linkText: { color: COLORS.accent, fontSize: 12, fontWeight: '600' },
  chartRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    height: 110,
    paddingTop: 8,
  },
  barCol: { flex: 1, alignItems: 'center', gap: 4 },
  barValue: { color: COLORS.textMuted, fontSize: 9, fontWeight: '600' },
  barTrack: {
    width: 18,
    height: 68,
    backgroundColor: COLORS.bgCardDark,
    borderRadius: 6,
    justifyContent: 'flex-end',
    overflow: 'hidden',
  },
  barFill: { width: '100%', borderRadius: 6 },
  barDay: { color: COLORS.textMuted, fontSize: 10 },
  creatorList: { gap: 8 },
  creatorRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: COLORS.bgCardDark,
    padding: 10,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.05)',
  },
  creatorLeft: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  rankBadge: {
    width: 26,
    height: 26,
    borderRadius: 8,
    backgroundColor: COLORS.bgPill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rankText: { color: COLORS.accent, fontSize: 11, fontWeight: '800' },
  creatorName: { color: COLORS.textPrimary, fontSize: 13, fontWeight: '700' },
  creatorSub: { color: COLORS.textMuted, fontSize: 11 },
  creatorPlatforms: { flexDirection: 'row', gap: 4 },
  emptyText: { color: COLORS.textMuted, fontSize: 12 },
  recentCard: {
    backgroundColor: COLORS.bgCard,
    borderWidth: 1,
    borderColor: COLORS.borderCard,
    borderRadius: 16,
    padding: 13,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  recentLeft: { flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 },
  recentTitle: { color: COLORS.textPrimary, fontSize: 13, fontWeight: '600' },
  recentMeta: { color: COLORS.textMuted, fontSize: 11, marginTop: 1 },
  reportCard: {
    backgroundColor: COLORS.bgCard,
    borderWidth: 1,
    borderColor: COLORS.borderCard,
    borderRadius: 16,
    padding: 13,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  reportLeft: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  bellCircle: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: COLORS.bgPill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  reportTitle: { color: COLORS.textPrimary, fontSize: 13, fontWeight: '700' },
  reportSub: { color: COLORS.textMuted, fontSize: 11 },
  togglePill: {
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 99,
  },
  toggleOn: { backgroundColor: COLORS.accent },
  toggleOff: { backgroundColor: COLORS.bgCardDark, borderWidth: 1, borderColor: COLORS.borderPill },
  toggleText: { fontSize: 11, fontWeight: '800' },
  simCta: {
    backgroundColor: COLORS.accent,
    borderRadius: 16,
    paddingVertical: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  simCtaText: { color: '#000', fontSize: 14, fontWeight: '800' },
  goalCard: {
    backgroundColor: COLORS.bgPill,
    borderWidth: 1,
    borderColor: COLORS.accentBorder,
    borderRadius: 16,
    padding: 13,
    gap: 5,
  },
  goalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  goalTitle: { color: COLORS.textPrimary, fontSize: 13, fontWeight: '800' },
  goalThreshold: { color: COLORS.accent, fontSize: 11, fontWeight: '700' },
  goalEditLink: { color: COLORS.textMuted, fontSize: 11, fontWeight: '600' },
  goalBody: { color: COLORS.textSecondary, fontSize: 12, lineHeight: 17 },
});

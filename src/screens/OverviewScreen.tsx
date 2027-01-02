import React from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  StyleSheet,
} from 'react-native';
import {
  Bell,
  ArrowRight,
  ChevronRight,
  Clock,
  Target,
  Activity,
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
import { PlatformIcon, ScrollMeterLogo, getPlatformLabel } from '../components/PlatformBadge';
import { AchievementCard } from '../components/AchievementCard';
import { ProgressRing, HatchedBarChart, HatchedBarDatum } from '../components/DesignPrimitives';
import { CARD_SHADOW, COLORS } from '../theme/colors';

interface OverviewScreenProps {
  events: ViewingEvent[];
  goalTasks: GoalTask[];
  settings: UserSettings;
  onNavigateTab: (tab: 'overview' | 'goals' | 'history' | 'simulator' | 'creators' | 'settings') => void;
  onSelectPlatformFilter: (platform: Platform) => void;
  onToggleDailyReport: () => void;
  onToggleTracking?: () => void;
}

function getGreeting(): string {
  const hour = new Date().getHours();
  if (hour < 12) return 'Good morning';
  if (hour < 18) return 'Good afternoon';
  return 'Good evening';
}

export function OverviewScreen({
  events,
  goalTasks,
  settings,
  onNavigateTab,
  onSelectPlatformFilter,
  onToggleDailyReport,
  onToggleTracking,
}: OverviewScreenProps) {
  const summary = buildDailySummary(events);
  const todayStr = toDateKey(new Date());
  const taskMetrics = computeDailyTaskMetrics(goalTasks, todayStr);
  const weeklyTrend = getWeeklyTrend(events);
  const topCreators = getTopCreators(events, 3);
  const streakSummary = calculateWellbeingStreaks(events);
  const recentEvent = events.length > 0 ? events[0] : null;

  const limitMinutes = Math.max(15, settings.goalProfile?.alertThresholdMinutes || 30);
  const lostMinutes = Math.round(summary.estimatedSeconds / 60);
  const dailyLimitProgress = Math.min(1, lostMinutes / limitMinutes);
  const dailyLimitPct = Math.round((lostMinutes / limitMinutes) * 100);

  const maxWeeklyCount = Math.max(1, ...weeklyTrend.map((d) => d.count));

  const chartData: HatchedBarDatum[] = weeklyTrend.map((day) => {
    const pct = Math.round((day.count / maxWeeklyCount) * 100);
    return {
      key: day.dateStr,
      label: day.dayName,
      value: day.count,
      topLabel: `${pct}%`,
      isHighlighted: day.isToday || day.isPeak,
      highlightBadge: day.isToday ? `${day.count} ${day.count === 1 ? 'reel' : 'reels'}` : undefined,
    };
  });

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
      {/* Top Header */}
      <View style={styles.topHeader}>
        <View style={styles.headerLeft}>
          <ScrollMeterLogo size={42} />
          <View>
            <Text style={styles.greetingText}>{getGreeting()}</Text>
            <Text style={styles.brandTitle}>ScrollMeter</Text>
          </View>
        </View>

        <View style={styles.headerRight}>
          <TouchableOpacity
            style={styles.statusPill}
            activeOpacity={0.78}
            onPress={onToggleTracking}
          >
            <View
              style={[
                styles.statusDot,
                { backgroundColor: settings.trackingPaused ? COLORS.amber : '#84CC16' },
              ]}
            />
            <Text style={styles.statusText}>
              {settings.trackingPaused ? 'Paused' : 'Active'}
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[
              styles.iconCircleBtn,
              settings.dailyReportEnabled && styles.iconCircleActive,
            ]}
            activeOpacity={0.78}
            onPress={onToggleDailyReport}
            accessibilityLabel="Toggle daily wellbeing report"
          >
            <Bell
              size={18}
              color={settings.dailyReportEnabled ? COLORS.ink : COLORS.textMuted}
              strokeWidth={2}
            />
            {settings.dailyReportEnabled && <View style={styles.bellDot} />}
          </TouchableOpacity>
        </View>
      </View>

      {/* Hero Lime Card */}
      <View style={styles.heroCard}>
        <View style={styles.heroDecorCircleLg} />
        <View style={styles.heroDecorCircleSm} />

        <View style={styles.heroLeft}>
          <View style={styles.heroLabelRow}>
            <Clock size={14} color={COLORS.ink} strokeWidth={2.2} />
            <Text style={styles.heroEyebrow}>Today's ScrollMeter</Text>
          </View>
          <Text style={styles.heroCount}>
            {summary.total} {summary.total === 1 ? 'Short' : 'Shorts'}
          </Text>
          <Text style={styles.heroSubtext}>
            {formatDuration(summary.estimatedSeconds)} watched · +{summary.trendVsLastWeekPercent}% vs last wk
          </Text>
        </View>

        <ProgressRing
          size={88}
          strokeWidth={8}
          progress={dailyLimitProgress}
          trackColor="rgba(255,255,255,0.45)"
          progressColor="#FFFFFF"
        >
          <Text style={styles.ringValue}>{Math.min(999, dailyLimitPct)}%</Text>
          <Text style={styles.ringLabel}>Daily limit</Text>
        </ProgressRing>
      </View>

      {/* Today's Tasks (Live) Lavender Card */}
      <TouchableOpacity
        style={styles.tasksCard}
        activeOpacity={0.86}
        onPress={() => onNavigateTab('goals')}
      >
        <View style={styles.tasksHeader}>
          <View style={styles.tasksTitleRow}>
            <Text style={styles.tasksTitle}>Today's Tasks</Text>
            <View style={styles.liveBadge}>
              <Activity size={11} color={COLORS.ink} strokeWidth={2.4} />
              <Text style={styles.liveText}>LIVE</Text>
            </View>
          </View>

          <View style={styles.whiteArrowCircle}>
            <ArrowRight size={16} color={COLORS.ink} strokeWidth={2.3} />
          </View>
        </View>

        <View style={styles.taskPillsRow}>
          <View style={styles.taskStatPill}>
            <Text style={styles.taskStatText}>
              <Text style={styles.taskStatBold}>{taskMetrics.total}</Text> Total
            </Text>
          </View>
          <View style={styles.taskStatPill}>
            <Text style={styles.taskStatText}>
              <Text style={styles.taskStatBold}>{taskMetrics.completed}</Text> Done
            </Text>
          </View>
          <View style={styles.taskStatPill}>
            <Text style={styles.taskStatText}>
              <Text style={styles.taskStatBold}>{taskMetrics.pending}</Text> Left
            </Text>
          </View>
        </View>

        <Text style={styles.tasksNext} numberOfLines={1}>
          {taskMetrics.upcoming.length > 0
            ? `Next: ${taskMetrics.upcoming[0].title}${
                taskMetrics.upcoming[0].timeStr
                  ? ` · ${formatTimeDisplay(taskMetrics.upcoming[0].timeStr)}`
                  : ''
              }`
            : taskMetrics.total === 0
            ? 'No tasks scheduled yet — tap to add one'
            : 'All scheduled tasks are complete for today'}
        </Text>
      </TouchableOpacity>

      {/* Career Focus Goal Dark Charcoal Banner */}
      <TouchableOpacity
        style={styles.focusBanner}
        activeOpacity={0.86}
        onPress={() => onNavigateTab('settings')}
      >
        <View style={styles.focusLeft}>
          <View style={styles.focusIconWrap}>
            <Target size={16} color={COLORS.accent} strokeWidth={2.3} />
          </View>
          <Text style={styles.focusText} numberOfLines={2}>
            {settings.goalProfile?.primarySkill
              ? `Lost ${lostMinutes}m today — practice ${settings.goalProfile.primarySkill} instead!`
              : settings.goalProfile?.careerGoal
              ? `Goal: ${settings.goalProfile.careerGoal} · ${lostMinutes}m scrolled today`
              : `Lost ${lostMinutes}m today — set a focus goal to stay on track`}
          </Text>
        </View>
        <View style={styles.alertPill}>
          <Text style={styles.alertPillText}>Alert {limitMinutes}m</Text>
        </View>
      </TouchableOpacity>

      {/* Platform Breakdown 2x2 Grid */}
      <View style={styles.sectionBlock}>
        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>Platform Breakdown</Text>
          <TouchableOpacity onPress={() => onNavigateTab('history')}>
            <Text style={styles.sectionLink}>See All</Text>
          </TouchableOpacity>
        </View>

        <View style={styles.platformGrid}>
          {(['youtube', 'instagram', 'tiktok', 'facebook'] as Platform[]).map((p) => {
            const count = summary.platformBreakdown[p] || 0;
            return (
              <TouchableOpacity
                key={p}
                style={styles.platformCard}
                activeOpacity={0.78}
                onPress={() => onSelectPlatformFilter(p)}
              >
                <PlatformIcon platform={p} size={34} />
                <View style={{ flex: 1 }}>
                  <Text style={styles.platformCount}>{count}</Text>
                  <Text style={styles.platformName}>{getPlatformLabel(p)}</Text>
                </View>
              </TouchableOpacity>
            );
          })}
        </View>
      </View>

      {/* Weekly Trend Card */}
      <View style={styles.card}>
        <View style={styles.cardHeader}>
          <Text style={styles.cardTitle}>Weekly Trend</Text>
          <TouchableOpacity onPress={() => onNavigateTab('history')}>
            <Text style={styles.linkText}>Details →</Text>
          </TouchableOpacity>
        </View>

        <HatchedBarChart
          data={chartData}
          maxValue={maxWeeklyCount}
          height={102}
          barWidth={26}
          patternId="overviewTrend"
        />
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
          <Text style={styles.emptyText}>No creator activity recorded yet.</Text>
        ) : (
          <View style={styles.creatorList}>
            {topCreators.map((c, idx) => (
              <View key={c.creatorName} style={styles.creatorRow}>
                <View style={styles.creatorLeft}>
                  <View
                    style={[
                      styles.rankBadge,
                      idx === 0
                        ? { backgroundColor: COLORS.accent }
                        : idx === 1
                        ? { backgroundColor: COLORS.ink }
                        : { backgroundColor: COLORS.lavender },
                    ]}
                  >
                    <Text
                      style={[
                        styles.rankText,
                        { color: idx === 0 ? COLORS.ink : '#FFFFFF' },
                      ]}
                    >
                      #{idx + 1}
                    </Text>
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.creatorName} numberOfLines={1}>
                      {c.creatorName}
                    </Text>
                    <Text style={styles.creatorSub}>
                      {c.totalViews} {c.totalViews === 1 ? 'reel' : 'reels'} · {formatDuration(c.totalSeconds)}
                    </Text>
                  </View>
                </View>
                <View style={styles.creatorPlatforms}>
                  {c.platforms.slice(0, 2).map((pl) => (
                    <PlatformIcon key={pl} platform={pl} size={20} />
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
          activeOpacity={0.82}
          onPress={() => onNavigateTab('history')}
        >
          <View style={styles.recentLeft}>
            <PlatformIcon platform={recentEvent.platform} size={32} />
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
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.bgPrimary },
  content: { paddingHorizontal: 18, paddingTop: 10, gap: 15, paddingBottom: 108 },
  topHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 2,
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
  },
  greetingText: {
    color: COLORS.textMuted,
    fontSize: 12,
    fontWeight: '600',
  },
  brandTitle: {
    color: COLORS.textPrimary,
    fontSize: 20,
    fontWeight: '800',
    letterSpacing: -0.4,
  },
  headerRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  statusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: COLORS.bgCard,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 99,
    borderWidth: 1,
    borderColor: COLORS.borderSubtle,
    ...CARD_SHADOW,
  },
  statusDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
  },
  statusText: {
    color: COLORS.textPrimary,
    fontSize: 12,
    fontWeight: '700',
  },
  iconCircleBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: COLORS.bgCard,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: COLORS.borderSubtle,
    position: 'relative',
    ...CARD_SHADOW,
  },
  iconCircleActive: {
    borderColor: COLORS.accentBorder,
  },
  bellDot: {
    position: 'absolute',
    top: 8,
    right: 9,
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: COLORS.accentDark,
  },
  heroCard: {
    backgroundColor: COLORS.accent,
    borderRadius: 26,
    padding: 20,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    overflow: 'hidden',
    position: 'relative',
  },
  heroDecorCircleLg: {
    position: 'absolute',
    width: 140,
    height: 140,
    borderRadius: 70,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.35)',
    right: 52,
    top: -54,
  },
  heroDecorCircleSm: {
    position: 'absolute',
    width: 110,
    height: 110,
    borderRadius: 55,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.28)',
    right: -12,
    bottom: -48,
  },
  heroLeft: {
    flex: 1,
    paddingRight: 12,
    gap: 5,
  },
  heroLabelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  heroEyebrow: {
    color: COLORS.ink,
    fontSize: 13,
    fontWeight: '700',
  },
  heroCount: {
    color: COLORS.ink,
    fontSize: 30,
    fontWeight: '900',
    letterSpacing: -0.6,
    marginTop: 2,
  },
  heroSubtext: {
    color: 'rgba(25,27,30,0.72)',
    fontSize: 12,
    fontWeight: '600',
  },
  ringValue: {
    color: COLORS.ink,
    fontSize: 18,
    fontWeight: '900',
  },
  ringLabel: {
    color: 'rgba(25,27,30,0.7)',
    fontSize: 9,
    fontWeight: '700',
    marginTop: 1,
  },
  tasksCard: {
    backgroundColor: COLORS.lavender,
    borderRadius: 26,
    padding: 18,
    gap: 12,
  },
  tasksHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  tasksTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  tasksTitle: {
    color: COLORS.ink,
    fontSize: 17,
    fontWeight: '800',
    letterSpacing: -0.3,
  },
  liveBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 99,
  },
  liveText: {
    color: COLORS.ink,
    fontSize: 10,
    fontWeight: '800',
  },
  whiteArrowCircle: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  taskPillsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  taskStatPill: {
    backgroundColor: 'rgba(255,255,255,0.6)',
    paddingHorizontal: 13,
    paddingVertical: 7,
    borderRadius: 99,
  },
  taskStatText: {
    color: COLORS.ink,
    fontSize: 12,
    fontWeight: '600',
  },
  taskStatBold: {
    fontWeight: '900',
  },
  tasksNext: {
    color: 'rgba(25,27,30,0.82)',
    fontSize: 12,
    fontWeight: '600',
  },
  focusBanner: {
    backgroundColor: COLORS.ink,
    borderRadius: 20,
    paddingHorizontal: 14,
    paddingVertical: 13,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  focusLeft: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  focusIconWrap: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: 'rgba(195,232,107,0.16)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  focusText: {
    flex: 1,
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '600',
    lineHeight: 16,
  },
  alertPill: {
    backgroundColor: 'rgba(217,119,6,0.22)',
    borderWidth: 1,
    borderColor: 'rgba(251,191,36,0.4)',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 99,
  },
  alertPillText: {
    color: '#FBBF24',
    fontSize: 11,
    fontWeight: '800',
  },
  sectionBlock: {
    gap: 10,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 2,
  },
  sectionTitle: {
    color: COLORS.textPrimary,
    fontSize: 16,
    fontWeight: '800',
    letterSpacing: -0.2,
  },
  sectionLink: {
    color: COLORS.textMuted,
    fontSize: 13,
    fontWeight: '600',
  },
  platformGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  platformCard: {
    width: '48.4%',
    backgroundColor: COLORS.bgCard,
    borderRadius: 20,
    paddingVertical: 14,
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    ...CARD_SHADOW,
  },
  platformCount: {
    color: COLORS.textPrimary,
    fontSize: 18,
    fontWeight: '800',
  },
  platformName: {
    color: COLORS.textMuted,
    fontSize: 12,
    fontWeight: '600',
  },
  card: {
    backgroundColor: COLORS.bgCard,
    borderRadius: 24,
    padding: 16,
    gap: 12,
    ...CARD_SHADOW,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  cardTitle: {
    color: COLORS.textPrimary,
    fontSize: 16,
    fontWeight: '800',
  },
  linkText: {
    color: COLORS.textMuted,
    fontSize: 12,
    fontWeight: '700',
  },
  creatorList: {
    gap: 8,
  },
  creatorRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: COLORS.bgCardDark,
    padding: 10,
    borderRadius: 16,
    gap: 8,
  },
  creatorLeft: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  rankBadge: {
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rankText: {
    fontSize: 11,
    fontWeight: '800',
  },
  creatorName: {
    color: COLORS.textPrimary,
    fontSize: 13,
    fontWeight: '700',
  },
  creatorSub: {
    color: COLORS.textMuted,
    fontSize: 11,
    fontWeight: '500',
  },
  creatorPlatforms: {
    flexDirection: 'row',
    gap: 4,
  },
  emptyText: {
    color: COLORS.textMuted,
    fontSize: 12,
  },
  recentCard: {
    backgroundColor: COLORS.bgCard,
    borderRadius: 20,
    padding: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    ...CARD_SHADOW,
  },
  recentLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
    flex: 1,
  },
  recentTitle: {
    color: COLORS.textPrimary,
    fontSize: 13,
    fontWeight: '700',
  },
  recentMeta: {
    color: COLORS.textMuted,
    fontSize: 11,
    marginTop: 1,
  },
});

import React, { useState } from 'react';
import {
  View,
  Text,
  ScrollView,
  TextInput,
  TouchableOpacity,
  Alert,
  Share,
  StyleSheet,
} from 'react-native';
import {
  Clock,
  Search,
  Trash2,
  ShieldAlert,
  Zap,
  Scale,
  BookOpen,
  Headphones,
  Dumbbell,
  Sunrise,
  Sun,
  Sunset,
  Moon,
  Share2,
  MoreHorizontal,
} from 'lucide-react-native';
import { ViewingEvent, Platform } from '../types/scrollmeter';
import {
  filterEvents,
  formatDuration,
  toDateKey,
  getTimeframeAnalytics,
  getWeeklyTrend,
  getHourlyDistribution,
  calculateSessionVelocity,
  calculateBurnoutRisk,
  calculatePlatformParity,
} from '../utils/analytics';
import { PlatformIcon, getPlatformLabel } from '../components/PlatformBadge';
import { HatchedBarChart, HatchedBarDatum, MiniSparkline } from '../components/DesignPrimitives';
import { CARD_SHADOW, COLORS } from '../theme/colors';

type TimeOfDayFilter = 'all' | 'morning' | 'afternoon' | 'evening' | 'night';

interface HistoryScreenProps {
  events: ViewingEvent[];
  initialPlatformFilter?: Platform | 'all';
  onDeleteEvent: (eventId: string) => void;
  onClearAll: () => void;
}

export function HistoryScreen({
  events,
  initialPlatformFilter = 'all',
  onDeleteEvent,
  onClearAll,
}: HistoryScreenProps) {
  const [subTab, setSubTab] = useState<'analytics' | 'log'>('analytics');
  const [timeframe, setTimeframe] = useState<'day' | 'week' | 'month'>('week');
  const [platform, setPlatform] = useState<Platform | 'all'>(initialPlatformFilter);
  const [search, setSearch] = useState('');
  const [timeOfDay, setTimeOfDay] = useState<TimeOfDayFilter>('all');

  const analytics = getTimeframeAnalytics(events, timeframe);
  const weeklyTrend = getWeeklyTrend(events);
  const hourlyActivity = getHourlyDistribution(events);

  const baseFiltered = filterEvents(events, { platform, search });
  const filteredEvents = baseFiltered.filter((ev) => {
    if (timeOfDay === 'all') return true;
    const h = new Date(ev.startedAt).getHours();
    if (timeOfDay === 'morning') return h >= 6 && h < 12;
    if (timeOfDay === 'afternoon') return h >= 12 && h < 18;
    if (timeOfDay === 'evening') return h >= 18 && h < 23;
    if (timeOfDay === 'night') return h >= 23 || h < 6;
    return true;
  });

  const sessionVelocity = calculateSessionVelocity(filteredEvents);
  const burnoutRisk = calculateBurnoutRisk(filteredEvents);
  const platformParity = calculatePlatformParity(filteredEvents);

  const nightMinutes = Math.round(
    events
      .filter((e) => {
        const h = new Date(e.startedAt).getHours();
        return h >= 23 || h < 6;
      })
      .reduce((acc, e) => acc + (e.watchSeconds || 0), 0) / 60
  );

  const maxTrend = Math.max(1, ...weeklyTrend.map((d) => d.count));
  const stackedTrendData: HatchedBarDatum[] = weeklyTrend.map((day) => {
    const pct = Math.round((day.count / maxTrend) * 100);
    return {
      key: day.dateStr,
      label: day.dayName,
      value: day.count,
      topLabel: `${pct}%`,
      isHighlighted: day.isToday || day.isPeak,
      segments:
        day.count > 0
          ? [
              { fraction: 0.6, color: COLORS.accent },
              { fraction: 0.2, color: COLORS.ink },
              { fraction: 0.2, color: COLORS.lavender },
            ]
          : undefined,
    };
  });

  const groupedByDay: { [dateStr: string]: ViewingEvent[] } = {};
  for (const ev of filteredEvents) {
    const k = toDateKey(ev.startedAt);
    if (!groupedByDay[k]) groupedByDay[k] = [];
    groupedByDay[k].push(ev);
  }

  const todayKey = toDateKey(new Date());
  const formatDayHeader = (dateStr: string) => {
    if (dateStr === todayKey) return 'Today';
    const yesterday = new Date();
    yesterday.setDate(yesterday.getDate() - 1);
    if (dateStr === toDateKey(yesterday)) return 'Yesterday';
    return dateStr;
  };

  const confirmClearAll = () => {
    Alert.alert(
      'Clear All History?',
      'This will permanently remove all recorded viewing logs on this device.',
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Clear All', style: 'destructive', onPress: onClearAll },
      ]
    );
  };

  const handleShare = () =>
    Share.share({
      message: `ScrollMeter (${analytics.title}): ${analytics.totalReels} short videos (${analytics.watchTimeFormatted}) · Burnout Risk: ${burnoutRisk.level} (${burnoutRisk.score}/100)`,
    });

  const platformColors: Record<Platform, string> = {
    youtube: COLORS.accent,
    instagram: COLORS.lavender,
    tiktok: COLORS.ink,
    facebook: '#CBD5E1',
  };

  return (
    <View style={styles.container}>
      {/* Header */}
      <View style={styles.header}>
        <Text style={styles.screenTitle}>Statistics</Text>
        <View style={styles.headerActions}>
          <TouchableOpacity style={styles.circleIconBtn} onPress={handleShare} activeOpacity={0.8}>
            <Share2 size={17} color={COLORS.ink} />
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.circleIconBtn}
            onPress={() => {
              if (events.length > 0) confirmClearAll();
            }}
            activeOpacity={0.8}
          >
            <MoreHorizontal size={18} color={COLORS.ink} />
          </TouchableOpacity>
        </View>
      </View>

      {/* Segmented Switch */}
      <View style={styles.segmentWrap}>
        <View style={styles.segmentBg}>
          <TouchableOpacity
            style={[styles.segmentBtn, subTab === 'analytics' && styles.segmentBtnActive]}
            onPress={() => setSubTab('analytics')}
          >
            <Text style={[styles.segmentText, subTab === 'analytics' && styles.segmentTextActive]}>
              Analytics
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.segmentBtn, subTab === 'log' && styles.segmentBtnActive]}
            onPress={() => setSubTab('log')}
          >
            <Text style={[styles.segmentText, subTab === 'log' && styles.segmentTextActive]}>
              Video Log ({filteredEvents.length})
            </Text>
          </TouchableOpacity>
        </View>
      </View>

      {subTab === 'analytics' ? (
        <ScrollView
          style={{ flex: 1 }}
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
        >
          {/* Timeframe Chips */}
          <View style={styles.timeframeRow}>
            {(['day', 'week', 'month'] as const).map((tf) => {
              const active = timeframe === tf;
              return (
                <TouchableOpacity
                  key={tf}
                  style={[styles.tfChip, active && styles.tfChipActive]}
                  onPress={() => setTimeframe(tf)}
                  activeOpacity={0.8}
                >
                  <Text style={[styles.tfText, active && styles.tfTextActive]}>
                    {tf === 'day' ? 'Day' : tf === 'week' ? 'Week' : 'Month'}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>

          {/* Hours Lost Hero Card */}
          <View style={styles.card}>
            <Text style={styles.eyebrow}>{analytics.subtitle}</Text>
            <View style={styles.kpiRow}>
              <Text style={styles.hoursLostHero}>{analytics.hoursLostText}</Text>
              <View style={styles.targetPill}>
                <Text style={styles.targetPillText}>Target: &lt; 4h 00m</Text>
              </View>
            </View>
            <Text style={styles.hoursSub}>
              {analytics.totalReels} short videos · {analytics.wakingHoursLostPercent}% of waking hours
            </Text>

            <View style={styles.equivRow}>
              <View style={styles.equivBox}>
                <Headphones size={13} color={COLORS.ink} />
                <Text style={styles.equivVal}>
                  {analytics.equivalentActivity.podcasts} Podcasts
                </Text>
              </View>
              <View style={styles.equivBox}>
                <BookOpen size={13} color={COLORS.ink} />
                <Text style={styles.equivVal}>
                  {analytics.equivalentActivity.bookPages} Pages
                </Text>
              </View>
              <View style={styles.equivBox}>
                <Dumbbell size={13} color={COLORS.ink} />
                <Text style={styles.equivVal}>
                  {analytics.equivalentActivity.workouts} Workouts
                </Text>
              </View>
            </View>
          </View>

          {/* Screen Time Trends Stacked Hatched Bar Chart */}
          <View style={styles.card}>
            <View>
              <Text style={styles.cardTitle}>Screen Time Trends</Text>
              <Text style={styles.cardSub}>
                {analytics.watchTimeFormatted} total in selected period
              </Text>
            </View>

            <HatchedBarChart
              data={stackedTrendData}
              maxValue={maxTrend}
              height={122}
              barWidth={26}
              patternId="historyStack"
            />
          </View>

          {/* 2x2 Mini Bento Cards */}
          <View style={styles.bentoGrid}>
            <View style={styles.bentoCard}>
              <View style={styles.rowGap}>
                <ShieldAlert size={14} color={COLORS.amber} />
                <Text style={styles.bentoLabel}>Burnout Risk</Text>
              </View>
              <View style={styles.bentoValueRow}>
                <Text style={styles.bentoBig}>{burnoutRisk.score}/100</Text>
                <View
                  style={[
                    styles.riskPill,
                    {
                      backgroundColor:
                        burnoutRisk.level === 'Severe' || burnoutRisk.level === 'High'
                          ? COLORS.roseBg
                          : burnoutRisk.level === 'Moderate'
                          ? COLORS.amberBg
                          : COLORS.accentSoft,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.riskPillText,
                      {
                        color:
                          burnoutRisk.level === 'Severe' || burnoutRisk.level === 'High'
                            ? COLORS.rose
                            : burnoutRisk.level === 'Moderate'
                            ? COLORS.amber
                            : COLORS.accentDark,
                      },
                    ]}
                  >
                    {burnoutRisk.level}
                  </Text>
                </View>
              </View>
            </View>

            <View style={styles.bentoCard}>
              <View style={styles.rowGap}>
                <Zap size={14} color={COLORS.accentDark} />
                <Text style={styles.bentoLabel}>Session Pace</Text>
              </View>
              <View style={styles.bentoValueRow}>
                <Text style={styles.bentoBig}>{sessionVelocity.reelsPerHourVelocity}/h</Text>
                <MiniSparkline
                  values={weeklyTrend.map((d) => d.count)}
                  width={56}
                  height={24}
                />
              </View>
            </View>

            <View style={styles.bentoCard}>
              <View style={styles.rowGap}>
                <Scale size={14} color={COLORS.lavenderDark} />
                <Text style={styles.bentoLabel}>Platform Parity</Text>
              </View>
              <Text style={styles.bentoBig}>Social Split</Text>
              <View style={styles.parityTrack}>
                {analytics.platformBreakdown.map((p) => (
                  <View
                    key={p.platform}
                    style={{
                      flex: Math.max(4, p.percentage),
                      height: '100%',
                      backgroundColor: platformColors[p.platform],
                    }}
                  />
                ))}
              </View>
            </View>

            <View style={styles.bentoCard}>
              <View style={styles.rowGap}>
                <Moon size={14} color={COLORS.textMuted} />
                <Text style={styles.bentoLabel}>Night-Owl</Text>
              </View>
              <Text style={styles.bentoBig}>{nightMinutes}m</Text>
              <Text style={styles.cardSub}>after 11 PM</Text>
            </View>
          </View>

          {/* 24h Hourly Heatmap */}
          <View style={styles.card}>
            <View style={styles.cardHeader}>
              <Text style={styles.cardTitle}>24h Activity Heatmap</Text>
              <Text style={styles.cardSub}>Hourly intensity</Text>
            </View>
            <View style={styles.heatmapRows}>
              {[hourlyActivity.slice(0, 12), hourlyActivity.slice(12, 24)].map((row, rowIdx) => (
                <View key={rowIdx} style={styles.heatmapGrid}>
                  {row.map((h) => (
                    <View key={h.hour} style={styles.heatCellWrap}>
                      <View
                        style={[
                          styles.heatCell,
                          {
                            backgroundColor:
                              h.count === 0
                                ? COLORS.bgPrimary
                                : h.percentage > 15
                                ? COLORS.ink
                                : h.percentage > 7
                                ? COLORS.lavender
                                : COLORS.accent,
                          },
                        ]}
                      />
                      <Text style={styles.heatLabel}>
                        {h.hour % 6 === 0 ? `${h.hour}h` : ' '}
                      </Text>
                    </View>
                  ))}
                </View>
              ))}
            </View>
          </View>
        </ScrollView>
      ) : (
        <View style={{ flex: 1 }}>
          {/* Log Filters */}
          <View style={styles.logFilterBar}>
            <View style={styles.searchRow}>
              <View style={styles.searchBox}>
                <Search size={15} color={COLORS.textMuted} />
                <TextInput
                  style={styles.searchInput}
                  placeholder="Search title or creator..."
                  placeholderTextColor={COLORS.textDim}
                  value={search}
                  onChangeText={setSearch}
                />
              </View>
              {events.length > 0 && (
                <TouchableOpacity style={styles.clearBtn} onPress={confirmClearAll}>
                  <Trash2 size={15} color={COLORS.rose} />
                </TouchableOpacity>
              )}
            </View>

            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.chipRow}
            >
              {(['all', 'youtube', 'instagram', 'tiktok', 'facebook'] as const).map((p) => {
                const active = platform === p;
                return (
                  <TouchableOpacity
                    key={p}
                    style={[styles.chip, active && styles.chipActive]}
                    onPress={() => setPlatform(p)}
                  >
                    <Text style={[styles.chipText, active && styles.chipTextActive]}>
                      {p === 'all' ? 'All' : getPlatformLabel(p)}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>

            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.chipRow}
            >
              {[
                { id: 'all', label: 'All Day', icon: null },
                { id: 'morning', label: 'Morning', icon: Sunrise },
                { id: 'afternoon', label: 'Afternoon', icon: Sun },
                { id: 'evening', label: 'Evening', icon: Sunset },
                { id: 'night', label: 'Night', icon: Moon },
              ].map((chip) => {
                const active = timeOfDay === chip.id;
                const IconComp = chip.icon;
                return (
                  <TouchableOpacity
                    key={chip.id}
                    style={[styles.todChip, active && styles.todChipActive]}
                    onPress={() => setTimeOfDay(chip.id as TimeOfDayFilter)}
                  >
                    {IconComp && (
                      <IconComp size={12} color={active ? COLORS.ink : COLORS.textMuted} />
                    )}
                    <Text style={[styles.todText, active && styles.todTextActive]}>
                      {chip.label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
          </View>

          <ScrollView
            style={{ flex: 1 }}
            contentContainerStyle={styles.scrollContent}
            showsVerticalScrollIndicator={false}
          >
            {Object.keys(groupedByDay).length === 0 ? (
              <View style={styles.emptyWrap}>
                <Clock size={32} color={COLORS.textDim} />
                <Text style={styles.emptyText}>No watch events match your filters.</Text>
              </View>
            ) : (
              Object.entries(groupedByDay).map(([dayKey, dayEvents]) => (
                <View key={dayKey} style={{ gap: 8 }}>
                  <View style={styles.dayHeader}>
                    <Text style={styles.dayHeaderText}>{formatDayHeader(dayKey)}</Text>
                    <Text style={styles.dayHeaderMeta}>
                      {dayEvents.length} videos ·{' '}
                      {formatDuration(dayEvents.reduce((a, b) => a + (b.watchSeconds || 0), 0))}
                    </Text>
                  </View>

                  {dayEvents.slice(0, 60).map((ev) => (
                    <View key={ev.eventId} style={styles.eventCard}>
                      <PlatformIcon platform={ev.platform} size={32} />
                      <View style={{ flex: 1 }}>
                        <Text style={styles.eventTitle} numberOfLines={1}>
                          {ev.title || `${ev.platform.toUpperCase()} Video`}
                        </Text>
                        <Text style={styles.eventMeta}>
                          {ev.creatorName} · {ev.watchSeconds}s ·{' '}
                          {new Date(ev.startedAt).toLocaleTimeString([], {
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </Text>
                      </View>
                      <TouchableOpacity
                        onPress={() => onDeleteEvent(ev.eventId)}
                        style={{ padding: 6 }}
                      >
                        <Trash2 size={14} color={COLORS.textDim} />
                      </TouchableOpacity>
                    </View>
                  ))}
                </View>
              ))
            )}
          </ScrollView>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.bgPrimary },
  header: {
    paddingHorizontal: 18,
    paddingTop: 10,
    paddingBottom: 6,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  screenTitle: {
    color: COLORS.textPrimary,
    fontSize: 24,
    fontWeight: '800',
    letterSpacing: -0.5,
  },
  headerActions: {
    flexDirection: 'row',
    gap: 8,
  },
  circleIconBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: COLORS.bgCard,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: COLORS.borderSubtle,
    ...CARD_SHADOW,
  },
  segmentWrap: {
    paddingHorizontal: 18,
    paddingTop: 8,
    paddingBottom: 8,
  },
  segmentBg: {
    flexDirection: 'row',
    backgroundColor: COLORS.bgMuted,
    borderRadius: 99,
    padding: 4,
  },
  segmentBtn: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 9,
    borderRadius: 99,
  },
  segmentBtnActive: {
    backgroundColor: '#FFFFFF',
    ...CARD_SHADOW,
  },
  segmentText: { color: COLORS.textMuted, fontSize: 13, fontWeight: '700' },
  segmentTextActive: { color: COLORS.ink, fontWeight: '800' },
  scrollContent: { paddingHorizontal: 18, paddingTop: 6, gap: 13, paddingBottom: 108 },
  timeframeRow: { flexDirection: 'row', gap: 10 },
  tfChip: {
    flex: 1,
    paddingVertical: 9,
    borderRadius: 99,
    backgroundColor: COLORS.bgCard,
    borderWidth: 1,
    borderColor: COLORS.borderSubtle,
    alignItems: 'center',
  },
  tfChipActive: { backgroundColor: COLORS.accent, borderColor: COLORS.accent },
  tfText: { color: COLORS.textPrimary, fontSize: 13, fontWeight: '700' },
  tfTextActive: { color: COLORS.ink, fontWeight: '800' },
  card: {
    backgroundColor: COLORS.bgCard,
    borderRadius: 24,
    padding: 16,
    gap: 10,
    ...CARD_SHADOW,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  rowGap: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  eyebrow: { color: COLORS.textMuted, fontSize: 12, fontWeight: '600' },
  kpiRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flexWrap: 'wrap',
  },
  hoursLostHero: {
    color: COLORS.ink,
    fontSize: 30,
    fontWeight: '900',
    letterSpacing: -0.6,
  },
  targetPill: {
    backgroundColor: COLORS.bgCardDark,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 99,
  },
  targetPillText: {
    color: COLORS.textMuted,
    fontSize: 11,
    fontWeight: '700',
  },
  hoursSub: { color: COLORS.textMuted, fontSize: 12, fontWeight: '500' },
  equivRow: { flexDirection: 'row', gap: 7, marginTop: 4 },
  equivBox: {
    flex: 1,
    backgroundColor: COLORS.bgPrimary,
    borderRadius: 12,
    paddingVertical: 9,
    paddingHorizontal: 6,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    borderWidth: 1,
    borderColor: COLORS.borderSubtle,
  },
  equivVal: { color: COLORS.ink, fontSize: 11, fontWeight: '700' },
  cardTitle: { color: COLORS.textPrimary, fontSize: 16, fontWeight: '800' },
  cardSub: { color: COLORS.textMuted, fontSize: 12, fontWeight: '500' },
  bentoGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  bentoCard: {
    width: '48.4%',
    backgroundColor: COLORS.bgCard,
    borderRadius: 20,
    padding: 14,
    gap: 8,
    ...CARD_SHADOW,
  },
  bentoLabel: {
    color: COLORS.textMuted,
    fontSize: 12,
    fontWeight: '600',
  },
  bentoValueRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 4,
  },
  bentoBig: {
    color: COLORS.ink,
    fontSize: 18,
    fontWeight: '900',
    letterSpacing: -0.3,
  },
  riskPill: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 99,
  },
  riskPillText: {
    fontSize: 10,
    fontWeight: '800',
  },
  parityTrack: {
    height: 8,
    borderRadius: 99,
    overflow: 'hidden',
    flexDirection: 'row',
    gap: 2,
    marginTop: 2,
  },
  heatmapRows: { gap: 6 },
  heatmapGrid: { flexDirection: 'row', gap: 5 },
  heatCellWrap: { flex: 1, alignItems: 'center', gap: 3 },
  heatCell: { width: '100%', height: 22, borderRadius: 6 },
  heatLabel: { color: COLORS.textDim, fontSize: 9, fontWeight: '600' },
  logFilterBar: {
    paddingHorizontal: 18,
    paddingTop: 4,
    paddingBottom: 8,
    gap: 9,
  },
  searchRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  searchBox: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.bgCard,
    borderRadius: 99,
    paddingHorizontal: 14,
    paddingVertical: 10,
    gap: 8,
    borderWidth: 1,
    borderColor: COLORS.borderSubtle,
    ...CARD_SHADOW,
  },
  searchInput: { flex: 1, color: COLORS.textPrimary, fontSize: 13 },
  clearBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: COLORS.roseBg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chipRow: { gap: 8 },
  chip: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 99,
    backgroundColor: COLORS.bgCard,
    borderWidth: 1,
    borderColor: COLORS.borderSubtle,
  },
  chipActive: { backgroundColor: COLORS.ink, borderColor: COLORS.ink },
  chipText: { color: COLORS.textPrimary, fontSize: 12, fontWeight: '600' },
  chipTextActive: { color: '#FFFFFF', fontWeight: '700' },
  todChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 99,
    backgroundColor: COLORS.bgCardDark,
  },
  todChipActive: { backgroundColor: COLORS.accent },
  todText: { color: COLORS.textMuted, fontSize: 11, fontWeight: '600' },
  todTextActive: { color: COLORS.ink, fontWeight: '700' },
  dayHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingTop: 4,
  },
  dayHeaderText: { color: COLORS.textPrimary, fontSize: 14, fontWeight: '800' },
  dayHeaderMeta: { color: COLORS.textMuted, fontSize: 11, fontWeight: '600' },
  eventCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
    backgroundColor: COLORS.bgCard,
    borderRadius: 18,
    padding: 12,
    ...CARD_SHADOW,
  },
  eventTitle: { color: COLORS.textPrimary, fontSize: 13, fontWeight: '700' },
  eventMeta: { color: COLORS.textMuted, fontSize: 11, marginTop: 2 },
  emptyWrap: { paddingVertical: 48, alignItems: 'center', gap: 8 },
  emptyText: { color: COLORS.textMuted, fontSize: 13, fontWeight: '600' },
});

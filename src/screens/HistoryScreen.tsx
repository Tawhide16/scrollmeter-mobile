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
  BarChart3,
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
} from 'lucide-react-native';
import { ViewingEvent, Platform } from '../types/scrollmeter';
import {
  filterEvents,
  formatDuration,
  toDateKey,
  getTimeframeAnalytics,
  getHourlyDistribution,
  calculateSessionVelocity,
  calculateBurnoutRisk,
  calculatePlatformParity,
} from '../utils/analytics';
import { PlatformIcon, getPlatformLabel } from '../components/PlatformBadge';
import { COLORS } from '../theme/colors';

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
  const [timeframe, setTimeframe] = useState<'day' | 'week' | 'month'>('day');
  const [platform, setPlatform] = useState<Platform | 'all'>(initialPlatformFilter);
  const [search, setSearch] = useState('');
  const [timeOfDay, setTimeOfDay] = useState<TimeOfDayFilter>('all');

  const analytics = getTimeframeAnalytics(events, timeframe);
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

  return (
    <View style={styles.container}>
      {/* Top Segmented Switch */}
      <View style={styles.segmentWrap}>
        <View style={styles.segmentBg}>
          <TouchableOpacity
            style={[styles.segmentBtn, subTab === 'analytics' && styles.segmentBtnActive]}
            onPress={() => setSubTab('analytics')}
          >
            <BarChart3 size={14} color={subTab === 'analytics' ? '#000' : COLORS.textMuted} />
            <Text style={[styles.segmentText, subTab === 'analytics' && styles.segmentTextActive]}>
              Attention & Hours Lost
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.segmentBtn, subTab === 'log' && styles.segmentBtnActive]}
            onPress={() => setSubTab('log')}
          >
            <Clock size={14} color={subTab === 'log' ? '#000' : COLORS.textMuted} />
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
          {/* Timeframe Selector */}
          <View style={styles.timeframeRow}>
            {(['day', 'week', 'month'] as const).map((tf) => {
              const active = timeframe === tf;
              return (
                <TouchableOpacity
                  key={tf}
                  style={[styles.tfChip, active && styles.tfChipActive]}
                  onPress={() => setTimeframe(tf)}
                >
                  <Text style={[styles.tfText, active && styles.tfTextActive]}>
                    {tf === 'day' ? 'Today' : tf === 'week' ? '7 Days' : '30 Days'}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>

          {/* Hours Lost Hero */}
          <View style={styles.card}>
            <View style={styles.cardHeader}>
              <Text style={styles.cardSub}>{analytics.subtitle}</Text>
              <TouchableOpacity
                onPress={() =>
                  Share.share({
                    message: `ScrollMeter (${analytics.title}): ${analytics.totalReels} short videos (${analytics.watchTimeFormatted}) · Burnout Risk: ${burnoutRisk.level} (${burnoutRisk.score}/100)`,
                  })
                }
              >
                <Share2 size={15} color={COLORS.accent} />
              </TouchableOpacity>
            </View>
            <Text style={styles.hoursLostHero}>{analytics.hoursLostText}</Text>
            <Text style={styles.hoursSub}>
              {analytics.totalReels} short videos · {analytics.watchTimeFormatted} ·{' '}
              {analytics.wakingHoursLostPercent}% of waking hours
            </Text>

            <View style={styles.equivRow}>
              <View style={styles.equivBox}>
                <Headphones size={15} color={COLORS.accent} />
                <Text style={styles.equivVal}>{analytics.equivalentActivity.podcasts}</Text>
                <Text style={styles.equivLbl}>Podcasts</Text>
              </View>
              <View style={styles.equivBox}>
                <BookOpen size={15} color={COLORS.accent} />
                <Text style={styles.equivVal}>{analytics.equivalentActivity.bookPages}</Text>
                <Text style={styles.equivLbl}>Book Pages</Text>
              </View>
              <View style={styles.equivBox}>
                <Dumbbell size={15} color={COLORS.accent} />
                <Text style={styles.equivVal}>{analytics.equivalentActivity.workouts}</Text>
                <Text style={styles.equivLbl}>Workouts</Text>
              </View>
            </View>
          </View>

          {/* Burnout Risk Assessment */}
          <View style={styles.card}>
            <View style={styles.cardHeader}>
              <View style={styles.rowGap}>
                <ShieldAlert size={15} color={COLORS.amber} />
                <Text style={styles.cardTitle}>Burnout Risk Assessment</Text>
              </View>
              <View
                style={[
                  styles.badgePill,
                  {
                    backgroundColor:
                      burnoutRisk.level === 'Severe' || burnoutRisk.level === 'High'
                        ? COLORS.roseBg
                        : burnoutRisk.level === 'Moderate'
                        ? COLORS.amberBg
                        : COLORS.accentSoft,
                    borderColor:
                      burnoutRisk.level === 'Severe' || burnoutRisk.level === 'High'
                        ? COLORS.roseBorder
                        : burnoutRisk.level === 'Moderate'
                        ? COLORS.amberBorder
                        : COLORS.accentBorder,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.badgeText,
                    {
                      color:
                        burnoutRisk.level === 'Severe' || burnoutRisk.level === 'High'
                          ? COLORS.rose
                          : burnoutRisk.level === 'Moderate'
                          ? COLORS.amber
                          : COLORS.accent,
                    },
                  ]}
                >
                  {burnoutRisk.level} ({burnoutRisk.score}/100)
                </Text>
              </View>
            </View>
            <View style={{ gap: 6 }}>
              {burnoutRisk.factors.map((f, idx) => (
                <View key={idx} style={styles.factorRow}>
                  <View style={styles.dot} />
                  <Text style={styles.factorText}>{f}</Text>
                </View>
              ))}
            </View>
          </View>

          {/* Session Velocity & Platform Parity */}
          <View style={styles.twoCol}>
            <View style={[styles.card, { flex: 1 }]}>
              <View style={styles.rowGap}>
                <Zap size={14} color={COLORS.accent} />
                <Text style={styles.cardTitle}>Session Pace</Text>
              </View>
              <Text style={styles.bigStat}>{sessionVelocity.reelsPerHourVelocity}/hr</Text>
              <Text style={styles.cardSub}>
                {sessionVelocity.totalSessions} sessions · avg{' '}
                {formatDuration(sessionVelocity.avgSessionSeconds)}
              </Text>
            </View>

            <View style={[styles.card, { flex: 1 }]}>
              <View style={styles.rowGap}>
                <Scale size={14} color={COLORS.accent} />
                <Text style={styles.cardTitle}>Platform Parity</Text>
              </View>
              <Text style={styles.bigStat}>{platformParity.score}/100</Text>
              <Text style={styles.cardSub}>
                {platformParity.status}
                {platformParity.dominantPlatform
                  ? ` (${getPlatformLabel(platformParity.dominantPlatform)} ${platformParity.dominantPlatformShare}%)`
                  : ''}
              </Text>
            </View>
          </View>

          {/* Platform Breakdown */}
          <View style={styles.card}>
            <Text style={styles.cardTitle}>Reels Watched by Platform</Text>
            <View style={{ gap: 10 }}>
              {analytics.platformBreakdown.map((p) => (
                <View key={p.platform} style={{ gap: 4 }}>
                  <View style={styles.cardHeader}>
                    <View style={styles.rowGap}>
                      <PlatformIcon platform={p.platform} size={18} />
                      <Text style={styles.platLabel}>{p.label}</Text>
                    </View>
                    <Text style={styles.platStat}>
                      {p.count} reels · {p.hours}h ({p.percentage}%)
                    </Text>
                  </View>
                  <View style={styles.progressTrack}>
                    <View
                      style={[
                        styles.progressFill,
                        { width: `${Math.max(4, p.percentage)}%` },
                      ]}
                    />
                  </View>
                </View>
              ))}
            </View>
          </View>

          {/* 24h Hourly Heatmap */}
          <View style={styles.card}>
            <View style={styles.cardHeader}>
              <Text style={styles.cardTitle}>24h Doomscrolling Heatmap</Text>
              <Text style={styles.cardSub}>Hourly distribution</Text>
            </View>
            <View style={styles.heatmapGrid}>
              {hourlyActivity.map((h) => (
                <View key={h.hour} style={styles.heatCellWrap}>
                  <View
                    style={[
                      styles.heatCell,
                      {
                        backgroundColor:
                          h.count === 0
                            ? COLORS.bgCardDark
                            : h.percentage > 15
                            ? COLORS.accent
                            : h.percentage > 7
                            ? '#10b981'
                            : '#064e3b',
                      },
                    ]}
                  />
                  {h.hour % 6 === 0 && <Text style={styles.heatLabel}>{h.hour}h</Text>}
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

            {/* Platform Filter Chips */}
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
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

            {/* Time-of-Day Filter Chips */}
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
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
                      <IconComp size={12} color={active ? COLORS.accent : COLORS.textMuted} />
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
                      <PlatformIcon platform={ev.platform} size={24} />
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
  segmentWrap: {
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 10,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255,255,255,0.06)',
  },
  segmentBg: {
    flexDirection: 'row',
    backgroundColor: COLORS.bgCard,
    borderRadius: 12,
    padding: 4,
    borderWidth: 1,
    borderColor: COLORS.borderCard,
  },
  segmentBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 8,
    borderRadius: 9,
  },
  segmentBtnActive: { backgroundColor: COLORS.accent },
  segmentText: { color: COLORS.textMuted, fontSize: 12, fontWeight: '700' },
  segmentTextActive: { color: '#000' },
  scrollContent: { padding: 16, gap: 12, paddingBottom: 32 },
  timeframeRow: { flexDirection: 'row', gap: 8 },
  tfChip: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: 10,
    backgroundColor: COLORS.bgCard,
    borderWidth: 1,
    borderColor: COLORS.borderCard,
    alignItems: 'center',
  },
  tfChipActive: { backgroundColor: COLORS.bgPill, borderColor: COLORS.accent },
  tfText: { color: COLORS.textMuted, fontSize: 12, fontWeight: '600' },
  tfTextActive: { color: COLORS.accent, fontWeight: '700' },
  card: {
    backgroundColor: COLORS.bgCard,
    borderWidth: 1,
    borderColor: COLORS.borderCard,
    borderRadius: 18,
    padding: 14,
    gap: 10,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  rowGap: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  cardTitle: { color: COLORS.textPrimary, fontSize: 13, fontWeight: '700' },
  cardSub: { color: COLORS.textMuted, fontSize: 11 },
  hoursLostHero: { color: COLORS.accent, fontSize: 28, fontWeight: '800' },
  hoursSub: { color: COLORS.textSecondary, fontSize: 12 },
  equivRow: { flexDirection: 'row', gap: 8, marginTop: 4 },
  equivBox: {
    flex: 1,
    backgroundColor: COLORS.bgCardDark,
    borderRadius: 12,
    paddingVertical: 10,
    alignItems: 'center',
    gap: 3,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.05)',
  },
  equivVal: { color: COLORS.textPrimary, fontSize: 15, fontWeight: '800' },
  equivLbl: { color: COLORS.textMuted, fontSize: 10 },
  badgePill: {
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: 99,
    borderWidth: 1,
  },
  badgeText: { fontSize: 11, fontWeight: '700' },
  factorRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: COLORS.bgCardDark,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 10,
  },
  dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: COLORS.accent },
  factorText: { color: COLORS.textSecondary, fontSize: 12, flex: 1 },
  twoCol: { flexDirection: 'row', gap: 10 },
  bigStat: { color: COLORS.textPrimary, fontSize: 22, fontWeight: '800' },
  platLabel: { color: COLORS.textSecondary, fontSize: 12, fontWeight: '600' },
  platStat: { color: COLORS.textMuted, fontSize: 11 },
  progressTrack: {
    height: 6,
    backgroundColor: COLORS.bgCardDark,
    borderRadius: 99,
    overflow: 'hidden',
  },
  progressFill: { height: '100%', backgroundColor: COLORS.accent, borderRadius: 99 },
  heatmapGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 4 },
  heatCellWrap: { width: '7.5%', alignItems: 'center', gap: 3 },
  heatCell: {
    width: '100%',
    height: 22,
    borderRadius: 5,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.05)',
  },
  heatLabel: { color: COLORS.textDim, fontSize: 9 },
  logFilterBar: {
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 10,
    gap: 8,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255,255,255,0.06)',
  },
  searchRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  searchBox: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.bgCard,
    borderWidth: 1,
    borderColor: COLORS.borderCard,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 8,
    gap: 8,
  },
  searchInput: { flex: 1, color: COLORS.textPrimary, fontSize: 13 },
  clearBtn: {
    padding: 10,
    borderRadius: 12,
    backgroundColor: COLORS.roseBg,
    borderWidth: 1,
    borderColor: COLORS.roseBorder,
  },
  chipRow: { gap: 8 },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 99,
    backgroundColor: COLORS.bgCard,
    borderWidth: 1,
    borderColor: COLORS.borderCard,
  },
  chipActive: { backgroundColor: COLORS.accent, borderColor: COLORS.accent },
  chipText: { color: COLORS.textMuted, fontSize: 12, fontWeight: '600' },
  chipTextActive: { color: '#000', fontWeight: '700' },
  todChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 9,
    backgroundColor: COLORS.bgCardDark,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.06)',
  },
  todChipActive: { backgroundColor: COLORS.bgPill, borderColor: COLORS.accentBorder },
  todText: { color: COLORS.textMuted, fontSize: 11, fontWeight: '600' },
  todTextActive: { color: COLORS.accent },
  dayHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingTop: 4,
  },
  dayHeaderText: { color: COLORS.textSecondary, fontSize: 13, fontWeight: '700' },
  dayHeaderMeta: { color: COLORS.textMuted, fontSize: 11 },
  eventCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: COLORS.bgCard,
    borderWidth: 1,
    borderColor: COLORS.borderCard,
    borderRadius: 14,
    padding: 11,
  },
  eventTitle: { color: COLORS.textPrimary, fontSize: 13, fontWeight: '600' },
  eventMeta: { color: COLORS.textMuted, fontSize: 11, marginTop: 2 },
  emptyWrap: { paddingVertical: 48, alignItems: 'center', gap: 8 },
  emptyText: { color: COLORS.textMuted, fontSize: 13 },
});

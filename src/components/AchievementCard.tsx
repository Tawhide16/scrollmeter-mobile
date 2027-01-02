import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { Flame, Trophy } from 'lucide-react-native';
import { WellbeingStreakSummary } from '../types/scrollmeter';
import { CARD_SHADOW, COLORS } from '../theme/colors';

interface AchievementCardProps {
  streakSummary: WellbeingStreakSummary;
}

export function AchievementCard({ streakSummary }: AchievementCardProps) {
  return (
    <View style={styles.card}>
      <View style={styles.header}>
        <View style={styles.titleRow}>
          <View style={styles.flameCircle}>
            <Flame size={15} color="#EA580C" />
          </View>
          <Text style={styles.title}>Mindful Streaks</Text>
        </View>
        <View style={styles.streakBadge}>
          <Text style={styles.streakText}>{streakSummary.currentStreakDays}d streak</Text>
        </View>
      </View>

      <View style={styles.statsRow}>
        <View style={styles.statBox}>
          <Text style={styles.statValue}>{streakSummary.mindfulDaysCount}</Text>
          <Text style={styles.statLabel}>Mindful Days</Text>
        </View>
        <View style={styles.statBox}>
          <Text style={styles.statValue}>{streakSummary.longestStreakDays}d</Text>
          <Text style={styles.statLabel}>Best Streak</Text>
        </View>
        <View style={styles.statBox}>
          <Text style={styles.statValue}>{streakSummary.totalDaysMonitored}</Text>
          <Text style={styles.statLabel}>Tracked</Text>
        </View>
      </View>

      <View style={styles.milestonesWrap}>
        {streakSummary.milestones.map((m) => (
          <View
            key={m.id}
            style={[
              styles.milestonePill,
              m.unlocked ? styles.milestoneUnlocked : styles.milestoneLocked,
            ]}
          >
            <Trophy size={12} color={m.unlocked ? COLORS.ink : COLORS.textDim} />
            <Text
              style={[
                styles.milestoneTitle,
                { color: m.unlocked ? COLORS.ink : COLORS.textMuted },
              ]}
              numberOfLines={1}
            >
              {m.title}
            </Text>
          </View>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: COLORS.bgCard,
    borderRadius: 24,
    padding: 16,
    gap: 14,
    ...CARD_SHADOW,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  flameCircle: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: '#FFEDD5',
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    color: COLORS.textPrimary,
    fontSize: 15,
    fontWeight: '800',
  },
  streakBadge: {
    backgroundColor: '#FFEDD5',
    paddingHorizontal: 11,
    paddingVertical: 4,
    borderRadius: 99,
  },
  streakText: {
    color: '#C2410C',
    fontSize: 11,
    fontWeight: '800',
  },
  statsRow: {
    flexDirection: 'row',
    gap: 8,
  },
  statBox: {
    flex: 1,
    backgroundColor: COLORS.bgCardDark,
    borderRadius: 16,
    paddingVertical: 11,
    alignItems: 'center',
  },
  statValue: {
    color: COLORS.ink,
    fontSize: 19,
    fontWeight: '800',
  },
  statLabel: {
    color: COLORS.textMuted,
    fontSize: 11,
    fontWeight: '600',
    marginTop: 2,
  },
  milestonesWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  milestonePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 99,
  },
  milestoneUnlocked: {
    backgroundColor: COLORS.accent,
  },
  milestoneLocked: {
    backgroundColor: COLORS.bgCardDark,
    opacity: 0.72,
  },
  milestoneTitle: {
    fontSize: 11,
    fontWeight: '700',
  },
});

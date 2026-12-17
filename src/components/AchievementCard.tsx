import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { Flame, Trophy } from 'lucide-react-native';
import { WellbeingStreakSummary } from '../types/scrollmeter';
import { COLORS } from '../theme/colors';

interface AchievementCardProps {
  streakSummary: WellbeingStreakSummary;
}

export function AchievementCard({ streakSummary }: AchievementCardProps) {
  return (
    <View style={styles.card}>
      <View style={styles.header}>
        <View style={styles.titleRow}>
          <Flame size={16} color="#fb923c" />
          <Text style={styles.title}>Mindful Streaks & Milestones</Text>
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
          <Text style={styles.statLabel}>Days Tracked</Text>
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
            <Trophy size={12} color={m.unlocked ? COLORS.accent : COLORS.textDim} />
            <Text
              style={[
                styles.milestoneTitle,
                { color: m.unlocked ? COLORS.textPrimary : COLORS.textMuted },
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
    borderWidth: 1,
    borderColor: COLORS.borderCard,
    borderRadius: 18,
    padding: 16,
    gap: 12,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  title: {
    color: COLORS.textSecondary,
    fontSize: 13,
    fontWeight: '700',
  },
  streakBadge: {
    backgroundColor: 'rgba(251, 146, 60, 0.14)',
    borderWidth: 1,
    borderColor: 'rgba(251, 146, 60, 0.35)',
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: 99,
  },
  streakText: {
    color: '#fdba74',
    fontSize: 11,
    fontWeight: '700',
  },
  statsRow: {
    flexDirection: 'row',
    gap: 8,
  },
  statBox: {
    flex: 1,
    backgroundColor: COLORS.bgCardDark,
    borderRadius: 12,
    paddingVertical: 10,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.05)',
  },
  statValue: {
    color: COLORS.accent,
    fontSize: 18,
    fontWeight: '800',
  },
  statLabel: {
    color: COLORS.textMuted,
    fontSize: 10,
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
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 10,
    borderWidth: 1,
  },
  milestoneUnlocked: {
    backgroundColor: COLORS.bgPill,
    borderColor: COLORS.accentBorder,
  },
  milestoneLocked: {
    backgroundColor: COLORS.bgCardDark,
    borderColor: 'rgba(255,255,255,0.06)',
    opacity: 0.65,
  },
  milestoneTitle: {
    fontSize: 11,
    fontWeight: '600',
  },
});

import React, { useState } from 'react';
import {
  View,
  Text,
  ScrollView,
  TextInput,
  TouchableOpacity,
  StyleSheet,
} from 'react-native';
import { Search, Users, Award } from 'lucide-react-native';
import { ViewingEvent, Platform } from '../types/scrollmeter';
import {
  getTopCreators,
  calculateCreatorDiversityIndex,
  formatDuration,
} from '../utils/analytics';
import { PlatformIcon } from '../components/PlatformBadge';
import { COLORS } from '../theme/colors';

interface CreatorsScreenProps {
  events: ViewingEvent[];
}

export function CreatorsScreen({ events }: CreatorsScreenProps) {
  const [search, setSearch] = useState('');
  const [platform, setPlatform] = useState<Platform | 'all'>('all');

  const filteredEvents =
    platform === 'all' ? events : events.filter((e) => e.platform === platform);

  const allCreators = getTopCreators(filteredEvents, 100);
  const creators = search.trim()
    ? allCreators.filter((c) =>
        c.creatorName.toLowerCase().includes(search.trim().toLowerCase())
      )
    : allCreators;

  const diversity = calculateCreatorDiversityIndex(filteredEvents);

  return (
    <View style={styles.container}>
      <View style={styles.topBar}>
        <View style={styles.searchBox}>
          <Search size={16} color={COLORS.textMuted} />
          <TextInput
            style={styles.searchInput}
            placeholder="Search creators..."
            placeholderTextColor={COLORS.textDim}
            value={search}
            onChangeText={setSearch}
          />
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
                  {p === 'all' ? 'All Platforms' : p.charAt(0).toUpperCase() + p.slice(1)}
                </Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>
      </View>

      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={styles.listContent}
        showsVerticalScrollIndicator={false}
      >
        {/* Diversity Index Card */}
        <View style={styles.diversityCard}>
          <View style={styles.divHeader}>
            <View style={styles.divTitleRow}>
              <Users size={15} color={COLORS.accent} />
              <Text style={styles.divTitle}>Creator Diversity Index</Text>
            </View>
            <View style={styles.divScoreBadge}>
              <Text style={styles.divScoreText}>{diversity.score}/100</Text>
            </View>
          </View>
          <Text style={styles.divAssessment}>{diversity.assessment}</Text>
          {diversity.dominantCreator && (
            <Text style={styles.divSub}>
              Top share: {diversity.dominantCreator} ({diversity.dominantCreatorShare}% of views) ·{' '}
              {diversity.totalCreators} unique creators
            </Text>
          )}
        </View>

        {creators.length === 0 ? (
          <View style={styles.emptyWrap}>
            <Award size={32} color={COLORS.textDim} />
            <Text style={styles.emptyText}>No matching creators found.</Text>
          </View>
        ) : (
          creators.map((c, idx) => (
            <View key={c.creatorName} style={styles.creatorCard}>
              <View style={styles.creatorLeft}>
                <View style={styles.rankCircle}>
                  <Text style={styles.rankText}>{idx + 1}</Text>
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.creatorName}>{c.creatorName}</Text>
                  {c.recentTitle && (
                    <Text style={styles.recentTitle} numberOfLines={1}>
                      {c.recentTitle}
                    </Text>
                  )}
                  <View style={styles.platformRow}>
                    {c.platforms.map((pl) => (
                      <PlatformIcon key={pl} platform={pl} size={15} />
                    ))}
                  </View>
                </View>
              </View>

              <View style={styles.creatorRight}>
                <Text style={styles.viewsCount}>{c.totalViews} reels</Text>
                <Text style={styles.timeText}>{formatDuration(c.totalSeconds)}</Text>
              </View>
            </View>
          ))
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.bgPrimary },
  topBar: {
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 10,
    gap: 10,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255,255,255,0.06)',
  },
  searchBox: {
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
  listContent: { padding: 16, gap: 10, paddingBottom: 32 },
  diversityCard: {
    backgroundColor: COLORS.bgCard,
    borderWidth: 1,
    borderColor: COLORS.borderCard,
    borderRadius: 16,
    padding: 14,
    gap: 6,
    marginBottom: 4,
  },
  divHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  divTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  divTitle: { color: COLORS.textPrimary, fontSize: 13, fontWeight: '700' },
  divScoreBadge: {
    backgroundColor: COLORS.accentSoft,
    borderWidth: 1,
    borderColor: COLORS.accentBorder,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 99,
  },
  divScoreText: { color: COLORS.accent, fontSize: 11, fontWeight: '800' },
  divAssessment: { color: COLORS.textSecondary, fontSize: 12, fontWeight: '600' },
  divSub: { color: COLORS.textMuted, fontSize: 11 },
  creatorCard: {
    backgroundColor: COLORS.bgCard,
    borderWidth: 1,
    borderColor: COLORS.borderCard,
    borderRadius: 16,
    padding: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  creatorLeft: { flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 },
  rankCircle: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: COLORS.bgPill,
    borderWidth: 1,
    borderColor: COLORS.borderPill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rankText: { color: COLORS.accent, fontSize: 12, fontWeight: '800' },
  creatorName: { color: COLORS.textPrimary, fontSize: 14, fontWeight: '700' },
  recentTitle: { color: COLORS.textMuted, fontSize: 11, marginTop: 1 },
  platformRow: { flexDirection: 'row', gap: 4, marginTop: 5 },
  creatorRight: { alignItems: 'flex-end' },
  viewsCount: { color: COLORS.textPrimary, fontSize: 13, fontWeight: '800' },
  timeText: { color: COLORS.accent, fontSize: 11, fontWeight: '600', marginTop: 2 },
  emptyWrap: { paddingVertical: 48, alignItems: 'center', gap: 8 },
  emptyText: { color: COLORS.textMuted, fontSize: 13 },
});

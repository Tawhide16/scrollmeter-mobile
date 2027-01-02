import React, { useState } from 'react';
import {
  View,
  Text,
  ScrollView,
  TextInput,
  TouchableOpacity,
  StyleSheet,
} from 'react-native';
import { Search, Award, ChevronLeft, ChevronRight } from 'lucide-react-native';
import { ViewingEvent, Platform } from '../types/scrollmeter';
import {
  getTopCreators,
  calculateCreatorDiversityIndex,
  formatDuration,
} from '../utils/analytics';
import { PlatformIcon, getPlatformLabel } from '../components/PlatformBadge';
import { ProgressRing } from '../components/DesignPrimitives';
import { CARD_SHADOW, COLORS } from '../theme/colors';

interface CreatorsScreenProps {
  events: ViewingEvent[];
  onBack?: () => void;
}

export function CreatorsScreen({ events, onBack }: CreatorsScreenProps) {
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
      {/* Header */}
      <View style={styles.header}>
        <View style={styles.headerLeft}>
          {onBack && (
            <TouchableOpacity
              style={styles.circleBtn}
              onPress={onBack}
              activeOpacity={0.78}
              accessibilityLabel="Back to Overview"
            >
              <ChevronLeft size={20} color={COLORS.ink} strokeWidth={2.2} />
            </TouchableOpacity>
          )}
          <Text style={styles.screenTitle}>Top Creators</Text>
        </View>
      </View>

      {/* Search Bar */}
      <View style={styles.controlsWrap}>
        <View style={styles.searchBox}>
          <Search size={17} color={COLORS.textMuted} />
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
                activeOpacity={0.8}
              >
                {p !== 'all' && <PlatformIcon platform={p} size={18} />}
                <Text style={[styles.chipText, active && styles.chipTextActive]}>
                  {p === 'all' ? 'All' : getPlatformLabel(p)}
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
        {/* Diversity Index Lavender Hero Card */}
        <View style={styles.diversityCard}>
          <View style={styles.divLeft}>
            <Text style={styles.divTitle}>Creator Diversity Index</Text>
            <Text style={styles.divAssessment}>
              {diversity.assessment} across {diversity.totalCreators} unique creators
            </Text>
            {diversity.dominantCreator && (
              <View style={styles.divSharePill}>
                <Text style={styles.divShareText}>
                  Top share: {diversity.dominantCreator} · {diversity.dominantCreatorShare}%
                </Text>
              </View>
            )}
          </View>

          <ProgressRing
            size={84}
            strokeWidth={7}
            progress={Math.min(1, diversity.score / 100)}
            trackColor="rgba(255,255,255,0.35)"
            progressColor="#FFFFFF"
          >
            <Text style={styles.ringText}>
              {diversity.score}
              <Text style={styles.ringDenom}>/100</Text>
            </Text>
          </ProgressRing>
        </View>

        {creators.length === 0 ? (
          <View style={styles.emptyWrap}>
            <Award size={36} color={COLORS.textDim} />
            <Text style={styles.emptyText}>No matching creators found.</Text>
          </View>
        ) : (
          creators.map((c, idx) => {
            const rankBg =
              idx === 0
                ? COLORS.accent
                : idx === 1
                ? COLORS.ink
                : idx === 2
                ? COLORS.lavender
                : COLORS.bgCardDark;
            const rankColor = idx === 1 || idx === 2 ? '#FFFFFF' : COLORS.ink;

            return (
              <View key={c.creatorName} style={styles.creatorCard}>
                <View style={styles.creatorLeft}>
                  <View style={[styles.rankCircle, { backgroundColor: rankBg }]}>
                    <Text style={[styles.rankText, { color: rankColor }]}>#{idx + 1}</Text>
                  </View>

                  <View style={styles.avatarPlaceholder}>
                    <Text style={styles.avatarLetter}>
                      {c.creatorName.charAt(0).toUpperCase()}
                    </Text>
                    <View style={styles.avatarBadge}>
                      <PlatformIcon platform={c.platforms[0] || 'youtube'} size={16} />
                    </View>
                  </View>

                  <View style={{ flex: 1 }}>
                    <Text style={styles.creatorName} numberOfLines={1}>
                      {c.creatorName}
                    </Text>
                    <Text style={styles.creatorMeta}>
                      {c.totalViews} {c.totalViews === 1 ? 'reel' : 'reels'} · {formatDuration(c.totalSeconds)}
                    </Text>
                    {c.recentTitle && (
                      <Text style={styles.recentTitle} numberOfLines={1}>
                        {c.recentTitle}
                      </Text>
                    )}
                  </View>
                </View>

                <ChevronRight size={17} color={COLORS.textDim} />
              </View>
            );
          })
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.bgPrimary },
  header: {
    paddingHorizontal: 18,
    paddingTop: 10,
    paddingBottom: 8,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  circleBtn: {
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
  screenTitle: {
    color: COLORS.textPrimary,
    fontSize: 22,
    fontWeight: '800',
    letterSpacing: -0.4,
  },
  controlsWrap: {
    paddingHorizontal: 18,
    paddingBottom: 10,
    gap: 12,
  },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.bgCard,
    borderRadius: 99,
    paddingHorizontal: 16,
    paddingVertical: 11,
    gap: 10,
    borderWidth: 1,
    borderColor: COLORS.borderSubtle,
    ...CARD_SHADOW,
  },
  searchInput: {
    flex: 1,
    color: COLORS.textPrimary,
    fontSize: 14,
    fontWeight: '500',
  },
  chipRow: {
    gap: 8,
    paddingRight: 18,
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 99,
    backgroundColor: COLORS.bgCard,
    borderWidth: 1,
    borderColor: COLORS.borderSubtle,
  },
  chipActive: {
    backgroundColor: COLORS.ink,
    borderColor: COLORS.ink,
  },
  chipText: {
    color: COLORS.textPrimary,
    fontSize: 13,
    fontWeight: '600',
  },
  chipTextActive: {
    color: '#FFFFFF',
    fontWeight: '700',
  },
  listContent: {
    paddingHorizontal: 18,
    paddingTop: 4,
    gap: 11,
    paddingBottom: 108,
  },
  diversityCard: {
    backgroundColor: COLORS.lavender,
    borderRadius: 26,
    padding: 18,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    marginBottom: 4,
  },
  divLeft: {
    flex: 1,
    gap: 6,
  },
  divTitle: {
    color: COLORS.ink,
    fontSize: 17,
    fontWeight: '800',
    letterSpacing: -0.2,
  },
  divAssessment: {
    color: 'rgba(25,27,30,0.78)',
    fontSize: 12,
    fontWeight: '600',
    lineHeight: 16,
  },
  divSharePill: {
    alignSelf: 'flex-start',
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 11,
    paddingVertical: 5,
    borderRadius: 99,
    marginTop: 2,
  },
  divShareText: {
    color: COLORS.ink,
    fontSize: 11,
    fontWeight: '700',
  },
  ringText: {
    color: '#FFFFFF',
    fontSize: 18,
    fontWeight: '900',
  },
  ringDenom: {
    fontSize: 11,
    fontWeight: '700',
    opacity: 0.88,
  },
  creatorCard: {
    backgroundColor: COLORS.bgCard,
    borderRadius: 20,
    padding: 13,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    ...CARD_SHADOW,
  },
  creatorLeft: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  rankCircle: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rankText: {
    fontSize: 12,
    fontWeight: '800',
  },
  avatarPlaceholder: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: COLORS.bgCardDark,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  avatarLetter: {
    color: COLORS.ink,
    fontSize: 16,
    fontWeight: '800',
  },
  avatarBadge: {
    position: 'absolute',
    right: -3,
    bottom: -2,
    borderRadius: 99,
    borderWidth: 1.5,
    borderColor: '#FFFFFF',
  },
  creatorName: {
    color: COLORS.textPrimary,
    fontSize: 15,
    fontWeight: '800',
  },
  creatorMeta: {
    color: COLORS.textMuted,
    fontSize: 12,
    fontWeight: '600',
    marginTop: 1,
  },
  recentTitle: {
    color: COLORS.textDim,
    fontSize: 11,
    marginTop: 2,
  },
  emptyWrap: {
    paddingVertical: 48,
    alignItems: 'center',
    gap: 8,
  },
  emptyText: {
    color: COLORS.textMuted,
    fontSize: 13,
    fontWeight: '600',
  },
});

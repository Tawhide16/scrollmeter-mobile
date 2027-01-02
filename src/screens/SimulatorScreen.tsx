import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  ScrollView,
  Image,
  Modal,
  TextInput,
  Switch,
  StyleSheet,
} from 'react-native';
import {
  Play,
  Pause,
  ChevronUp,
  ChevronDown,
  Plus,
  Check,
  X,
} from 'lucide-react-native';
import { Platform, UserSettings } from '../types/scrollmeter';
import { PlatformIcon, getPlatformLabel } from '../components/PlatformBadge';
import { CARD_SHADOW, COLORS } from '../theme/colors';

interface SimulatorScreenProps {
  settings: UserSettings;
  todayCount: number;
  onRecordViewEvent: (params: {
    platform: Platform;
    contentId: string;
    creatorName: string;
    title: string;
    watchSeconds: number;
    avatar?: string;
  }) => void;
}

interface SimulatedShort {
  id: string;
  title: string;
  creator: string;
  creatorHandle: string;
  avatar: string;
  views: string;
  durationSeconds: number;
  previewImage: string;
}

const SIMULATED_VIDEOS: Record<Platform, SimulatedShort[]> = {
  youtube: [
    {
      id: 'yt_desert_1',
      title: 'Surviving 24 Hours in a Desert With No Water!',
      creator: 'MrBeast',
      creatorHandle: '@MrBeast',
      avatar: 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=100&h=100&fit=crop&crop=face',
      views: '14.2M',
      durationSeconds: 38,
      previewImage: 'https://images.unsplash.com/photo-1509316975850-ff9c5deb0cd9?w=600&h=900&fit=crop',
    },
    {
      id: 'yt_trickshot_2',
      title: 'Impossible Ping Pong Trick Shot 100ft Drop!',
      creator: 'Dude Perfect',
      creatorHandle: '@DudePerfect',
      avatar: 'https://images.unsplash.com/photo-1570295999919-56ceb5ecca61?w=100&h=100&fit=crop&crop=face',
      views: '8.4M',
      durationSeconds: 32,
      previewImage: 'https://images.unsplash.com/photo-1517649763962-0c623266ddc0?w=600&h=900&fit=crop',
    },
  ],
  instagram: [
    {
      id: 'ig_tech_1',
      title: 'Future transparent smartphone concept in real life',
      creator: 'Tech Burner',
      creatorHandle: '@techburner',
      avatar: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=100&h=100&fit=crop&crop=face',
      views: '2.9M',
      durationSeconds: 26,
      previewImage: 'https://images.unsplash.com/photo-1511707171634-5f897ff02aa9?w=600&h=900&fit=crop',
    },
  ],
  tiktok: [
    {
      id: 'tt_khaby_1',
      title: 'Why complicate peeling a banana when it is easy?',
      creator: 'Khaby Lame',
      creatorHandle: '@khaby.lame',
      avatar: 'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?w=100&h=100&fit=crop&crop=face',
      views: '22.4M',
      durationSeconds: 18,
      previewImage: 'https://images.unsplash.com/photo-1526374965328-7f61d4dc18c5?w=600&h=900&fit=crop',
    },
  ],
  facebook: [
    {
      id: 'fb_science_1',
      title: 'Amazing home science experiment with water refraction',
      creator: 'Veritasium',
      creatorHandle: '@Veritasium',
      avatar: 'https://images.unsplash.com/photo-1522075469751-3a6694fb2f61?w=100&h=100&fit=crop&crop=face',
      views: '3.8M',
      durationSeconds: 40,
      previewImage: 'https://images.unsplash.com/photo-1507668077129-56e32842fceb?w=600&h=900&fit=crop',
    },
  ],
};

function formatClock(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const mm = String(Math.floor(s / 60)).padStart(2, '0');
  const ss = String(s % 60).padStart(2, '0');
  return `${mm}:${ss}`;
}

export function SimulatorScreen({
  settings,
  todayCount,
  onRecordViewEvent,
}: SimulatorScreenProps) {
  const [platform, setPlatform] = useState<Platform>('youtube');
  const [videoIndex, setVideoIndex] = useState(0);
  const [isPlaying, setIsPlaying] = useState(true);
  const [playbackSeconds, setPlaybackSeconds] = useState(0);
  const [playbackSpeed, setPlaybackSpeed] = useState<1 | 2 | 4>(1);
  const [autoScroll, setAutoScroll] = useState(false);
  const [hasRecordedCurrent, setHasRecordedCurrent] = useState(false);

  const [showAddModal, setShowAddModal] = useState(false);
  const [customTitle, setCustomTitle] = useState('');
  const [customCreator, setCustomCreator] = useState('');
  const [customDuration, setCustomDuration] = useState('30');
  const [customVideos, setCustomVideos] = useState<Record<Platform, SimulatedShort[]>>({
    youtube: [],
    instagram: [],
    tiktok: [],
    facebook: [],
  });

  const basePlaylist = SIMULATED_VIDEOS[platform] || SIMULATED_VIDEOS.youtube;
  const playlist = [...basePlaylist, ...(customVideos[platform] || [])];
  const currentShort = playlist[videoIndex % playlist.length] || basePlaylist[0];

  useEffect(() => {
    if (!isPlaying) return;
    const interval = setInterval(() => {
      setPlaybackSeconds((prev) => {
        const next = prev + 0.5 * playbackSpeed;
        return next >= currentShort.durationSeconds ? 0 : next;
      });
    }, 500);
    return () => clearInterval(interval);
  }, [isPlaying, currentShort.durationSeconds, playbackSpeed]);

  useEffect(() => {
    if (
      autoScroll &&
      hasRecordedCurrent &&
      playbackSeconds >= settings.viewThresholdSeconds + 1.5
    ) {
      const timer = setTimeout(() => {
        handleNextVideo();
      }, 400);
      return () => clearTimeout(timer);
    }
  }, [autoScroll, hasRecordedCurrent, playbackSeconds, settings.viewThresholdSeconds]);

  useEffect(() => {
    if (
      !hasRecordedCurrent &&
      !settings.trackingPaused &&
      settings.enabledPlatforms[platform] &&
      playbackSeconds >= settings.viewThresholdSeconds
    ) {
      setHasRecordedCurrent(true);
      onRecordViewEvent({
        platform,
        contentId: `${currentShort.id}_${Date.now()}`,
        creatorName: currentShort.creator,
        title: currentShort.title,
        watchSeconds: Math.round(playbackSeconds),
        avatar: currentShort.avatar,
      });
    }
  }, [
    playbackSeconds,
    hasRecordedCurrent,
    settings.trackingPaused,
    settings.enabledPlatforms,
    settings.viewThresholdSeconds,
    platform,
    currentShort,
    onRecordViewEvent,
  ]);

  const handleNextVideo = () => {
    setVideoIndex((prev) => (prev + 1) % playlist.length);
    setPlaybackSeconds(0);
    setHasRecordedCurrent(false);
  };

  const handlePrevVideo = () => {
    setVideoIndex((prev) => (prev - 1 + playlist.length) % playlist.length);
    setPlaybackSeconds(0);
    setHasRecordedCurrent(false);
  };

  const handlePlatformSwitch = (p: Platform) => {
    setPlatform(p);
    setVideoIndex(0);
    setPlaybackSeconds(0);
    setHasRecordedCurrent(false);
  };

  const handleAddCustomReel = () => {
    if (!customTitle.trim() || !customCreator.trim()) return;
    const newReel: SimulatedShort = {
      id: `custom_${Date.now()}`,
      title: customTitle.trim(),
      creator: customCreator.trim(),
      creatorHandle: `@${customCreator.trim().toLowerCase().replace(/\s+/g, '')}`,
      avatar: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=100&h=100&fit=crop&crop=face',
      views: '1.2K',
      durationSeconds: Math.max(5, parseInt(customDuration, 10) || 30),
      previewImage: 'https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?w=600&h=900&fit=crop',
    };
    setCustomVideos((prev) => ({
      ...prev,
      [platform]: [...(prev[platform] || []), newReel],
    }));
    setVideoIndex(playlist.length);
    setPlaybackSeconds(0);
    setHasRecordedCurrent(false);
    setShowAddModal(false);
    setCustomTitle('');
    setCustomCreator('');
    setCustomDuration('30');
  };

  const progressPct = Math.min(100, (playbackSeconds / currentShort.durationSeconds) * 100);

  return (
    <View style={styles.container}>
      {/* Header */}
      <View style={styles.header}>
        <View>
          <Text style={styles.screenTitle}>Feed Simulator</Text>
          <Text style={styles.screenSub}>Test scroll detection</Text>
        </View>
        <View style={styles.headerRight}>
          <View style={styles.todayPill}>
            <View style={styles.todayDot} />
            <Text style={styles.todayText}>Today: {todayCount}</Text>
          </View>
          <TouchableOpacity
            style={styles.addCircleBtn}
            onPress={() => setShowAddModal(true)}
            activeOpacity={0.85}
            accessibilityLabel="Add custom reel"
          >
            <Plus size={19} color="#FFFFFF" strokeWidth={2.5} />
          </TouchableOpacity>
        </View>
      </View>

      {/* Platform Switcher */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={styles.platformScroll}
        contentContainerStyle={styles.platformRow}
      >
        {(['youtube', 'instagram', 'tiktok', 'facebook'] as Platform[]).map((p) => {
          const active = platform === p;
          return (
            <TouchableOpacity
              key={p}
              style={[styles.platBtn, active && styles.platBtnActive]}
              onPress={() => handlePlatformSwitch(p)}
              activeOpacity={0.82}
            >
              <PlatformIcon platform={p} size={18} />
              <Text style={[styles.platBtnText, active && styles.platBtnTextActive]}>
                {getPlatformLabel(p)}
              </Text>
            </TouchableOpacity>
          );
        })}
      </ScrollView>

      {/* Video Preview Card */}
      <View style={styles.videoCard}>
        <Image source={{ uri: currentShort.previewImage }} style={styles.bgImage} />
        <View style={styles.overlayDark} />

        {/* Top Floating Pills */}
        <View style={styles.topOverlay}>
          <View style={styles.frostedPill}>
            <Text style={styles.frostedText}>
              Simulated · {formatClock(playbackSeconds)} / {formatClock(currentShort.durationSeconds)}
            </Text>
          </View>

          <View
            style={[
              styles.recordPill,
              {
                backgroundColor: hasRecordedCurrent
                  ? COLORS.accent
                  : 'rgba(25,27,30,0.62)',
              },
            ]}
          >
            {hasRecordedCurrent && <Check size={12} color={COLORS.ink} strokeWidth={3} />}
            <Text
              style={[
                styles.recordPillText,
                { color: hasRecordedCurrent ? COLORS.ink : '#FFFFFF' },
              ]}
            >
              {hasRecordedCurrent
                ? 'View Recorded'
                : `${playbackSeconds.toFixed(0)}s / ${settings.viewThresholdSeconds}s`}
            </Text>
          </View>
        </View>

        {/* Center Tap */}
        <TouchableOpacity
          style={styles.centerTap}
          activeOpacity={0.9}
          onPress={() => setIsPlaying(!isPlaying)}
        >
          {!isPlaying && (
            <View style={styles.pauseOverlay}>
              <Play size={28} color="#fff" fill="#fff" />
            </View>
          )}
        </TouchableOpacity>

        {/* Bottom Metadata & Up/Down Nav */}
        <View style={styles.bottomOverlay}>
          <View style={styles.bottomRow}>
            <View style={styles.metaCol}>
              <View style={styles.creatorRow}>
                <Image source={{ uri: currentShort.avatar }} style={styles.avatar} />
                <View style={{ flex: 1 }}>
                  <Text style={styles.creatorName}>{currentShort.creator}</Text>
                  <Text style={styles.creatorHandle}>
                    {currentShort.creatorHandle} · {currentShort.views} views
                  </Text>
                </View>
              </View>

              <Text style={styles.videoTitle} numberOfLines={2}>
                {currentShort.title}
              </Text>
            </View>

            <View style={styles.navArrowsCol}>
              <TouchableOpacity
                style={styles.navCircleBtn}
                onPress={handlePrevVideo}
                accessibilityLabel="Previous short"
              >
                <ChevronUp size={20} color="#FFFFFF" />
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.navCircleBtn}
                onPress={handleNextVideo}
                accessibilityLabel="Next short"
              >
                <ChevronDown size={20} color="#FFFFFF" />
              </TouchableOpacity>
            </View>
          </View>

          <View style={styles.progressTrack}>
            <View style={[styles.progressFill, { width: `${progressPct}%` }]} />
          </View>
        </View>
      </View>

      {/* Controls Card */}
      <View style={styles.controlsBar}>
        <TouchableOpacity
          style={styles.playCluster}
          onPress={() => setIsPlaying(!isPlaying)}
          activeOpacity={0.8}
        >
          <View style={styles.playCircleBtn}>
            {isPlaying ? (
              <Pause size={15} color="#FFFFFF" fill="#FFFFFF" />
            ) : (
              <Play size={15} color="#FFFFFF" fill="#FFFFFF" />
            )}
          </View>
          <Text style={styles.playLabel}>{isPlaying ? 'Playing' : 'Paused'}</Text>
        </TouchableOpacity>

        <View style={styles.speedRow}>
          {([1, 2, 4] as const).map((spd) => (
            <TouchableOpacity
              key={spd}
              style={[styles.speedBtn, playbackSpeed === spd && styles.speedBtnActive]}
              onPress={() => setPlaybackSpeed(spd)}
            >
              <Text style={[styles.speedText, playbackSpeed === spd && styles.speedTextActive]}>
                {spd}x
              </Text>
            </TouchableOpacity>
          ))}
        </View>

        <View style={styles.autoCluster}>
          <Text style={styles.autoLabel}>Auto</Text>
          <Switch
            value={autoScroll}
            onValueChange={setAutoScroll}
            trackColor={{ false: '#DFE2D9', true: COLORS.lavender }}
            thumbColor="#FFFFFF"
          />
        </View>
      </View>

      {/* Custom Reel Modal */}
      <Modal visible={showAddModal} transparent animationType="fade">
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Add Simulated Video</Text>
              <TouchableOpacity onPress={() => setShowAddModal(false)} style={styles.modalCloseBtn}>
                <X size={18} color={COLORS.ink} />
              </TouchableOpacity>
            </View>

            <TextInput
              style={styles.input}
              placeholder="Creator Name (e.g. Marques Brownlee)"
              placeholderTextColor={COLORS.textDim}
              value={customCreator}
              onChangeText={setCustomCreator}
            />
            <TextInput
              style={styles.input}
              placeholder="Video Title"
              placeholderTextColor={COLORS.textDim}
              value={customTitle}
              onChangeText={setCustomTitle}
            />
            <TextInput
              style={styles.input}
              placeholder="Duration seconds (default 30)"
              placeholderTextColor={COLORS.textDim}
              keyboardType="numeric"
              value={customDuration}
              onChangeText={setCustomDuration}
            />

            <TouchableOpacity style={styles.submitBtn} onPress={handleAddCustomReel}>
              <Text style={styles.submitBtnText}>Add to Feed</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.bgPrimary,
    paddingHorizontal: 18,
    paddingTop: 10,
    paddingBottom: 92,
    gap: 12,
  },
  header: {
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
  screenSub: {
    color: COLORS.textMuted,
    fontSize: 12,
    fontWeight: '600',
    marginTop: 1,
  },
  headerRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  todayPill: {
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
  todayDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: '#84CC16',
  },
  todayText: {
    color: COLORS.ink,
    fontSize: 12,
    fontWeight: '700',
  },
  addCircleBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: COLORS.ink,
    alignItems: 'center',
    justifyContent: 'center',
  },
  platformScroll: {
    flexGrow: 0,
  },
  platformRow: {
    gap: 8,
    paddingRight: 10,
  },
  platBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    paddingHorizontal: 13,
    paddingVertical: 8,
    borderRadius: 99,
    backgroundColor: COLORS.bgCard,
    borderWidth: 1,
    borderColor: COLORS.borderSubtle,
  },
  platBtnActive: {
    backgroundColor: COLORS.ink,
    borderColor: COLORS.ink,
  },
  platBtnText: {
    color: COLORS.textPrimary,
    fontSize: 12,
    fontWeight: '700',
  },
  platBtnTextActive: {
    color: '#FFFFFF',
  },
  videoCard: {
    flex: 1,
    borderRadius: 28,
    overflow: 'hidden',
    backgroundColor: COLORS.ink,
    ...CARD_SHADOW,
  },
  bgImage: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    width: '100%',
    height: '100%',
  },
  overlayDark: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(0,0,0,0.28)',
  },
  topOverlay: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 14,
    gap: 8,
  },
  frostedPill: {
    backgroundColor: 'rgba(255,255,255,0.26)',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 99,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.35)',
  },
  frostedText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '700',
  },
  recordPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 99,
  },
  recordPillText: {
    fontSize: 11,
    fontWeight: '800',
  },
  centerTap: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pauseOverlay: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: 'rgba(25,27,30,0.65)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  bottomOverlay: {
    padding: 16,
    gap: 12,
    backgroundColor: 'rgba(0,0,0,0.34)',
  },
  bottomRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 10,
  },
  metaCol: {
    flex: 1,
    gap: 8,
  },
  creatorRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  avatar: {
    width: 38,
    height: 38,
    borderRadius: 19,
    borderWidth: 1.5,
    borderColor: '#FFFFFF',
  },
  creatorName: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '800',
  },
  creatorHandle: {
    color: 'rgba(255,255,255,0.82)',
    fontSize: 11,
    fontWeight: '600',
  },
  videoTitle: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '700',
    lineHeight: 19,
  },
  navArrowsCol: {
    gap: 8,
  },
  navCircleBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: 'rgba(255,255,255,0.24)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.45)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  progressTrack: {
    height: 5,
    backgroundColor: 'rgba(255,255,255,0.26)',
    borderRadius: 99,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    backgroundColor: COLORS.accent,
    borderRadius: 99,
  },
  controlsBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    backgroundColor: COLORS.bgCard,
    borderRadius: 22,
    paddingHorizontal: 12,
    paddingVertical: 10,
    ...CARD_SHADOW,
  },
  playCluster: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  playCircleBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: COLORS.ink,
    alignItems: 'center',
    justifyContent: 'center',
  },
  playLabel: {
    color: COLORS.ink,
    fontSize: 13,
    fontWeight: '700',
  },
  speedRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    backgroundColor: COLORS.bgPrimary,
    padding: 3,
    borderRadius: 99,
  },
  speedBtn: {
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 99,
  },
  speedBtnActive: {
    backgroundColor: COLORS.accent,
  },
  speedText: {
    color: COLORS.textMuted,
    fontSize: 11,
    fontWeight: '700',
  },
  speedTextActive: {
    color: COLORS.ink,
    fontWeight: '800',
  },
  autoCluster: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
  },
  autoLabel: {
    color: COLORS.ink,
    fontSize: 12,
    fontWeight: '700',
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(25,27,30,0.45)',
    justifyContent: 'center',
    padding: 20,
  },
  modalCard: {
    backgroundColor: COLORS.bgCard,
    borderRadius: 26,
    padding: 20,
    gap: 12,
    ...CARD_SHADOW,
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  modalTitle: { color: COLORS.textPrimary, fontSize: 17, fontWeight: '800' },
  modalCloseBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: COLORS.bgCardDark,
    alignItems: 'center',
    justifyContent: 'center',
  },
  input: {
    backgroundColor: COLORS.bgPrimary,
    borderWidth: 1,
    borderColor: COLORS.borderCard,
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 11,
    color: COLORS.textPrimary,
    fontSize: 13,
  },
  submitBtn: {
    backgroundColor: COLORS.accent,
    borderRadius: 16,
    paddingVertical: 13,
    alignItems: 'center',
    marginTop: 4,
  },
  submitBtnText: { color: COLORS.ink, fontSize: 14, fontWeight: '800' },
});

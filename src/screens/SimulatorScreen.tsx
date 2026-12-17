import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  Image,
  Modal,
  TextInput,
  StyleSheet,
} from 'react-native';
import {
  Play,
  Pause,
  ChevronUp,
  ChevronDown,
  PlusCircle,
  CheckCircle2,
  X,
} from 'lucide-react-native';
import { Platform, UserSettings } from '../types/scrollmeter';
import { PlatformIcon, getPlatformLabel } from '../components/PlatformBadge';
import { COLORS } from '../theme/colors';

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
      {/* Platform Switcher */}
      <View style={styles.platformRow}>
        {(['youtube', 'instagram', 'tiktok', 'facebook'] as Platform[]).map((p) => {
          const active = platform === p;
          return (
            <TouchableOpacity
              key={p}
              style={[styles.platBtn, active && styles.platBtnActive]}
              onPress={() => handlePlatformSwitch(p)}
            >
              <PlatformIcon platform={p} size={15} />
              <Text style={[styles.platBtnText, active && styles.platBtnTextActive]}>
                {getPlatformLabel(p)}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>

      {/* Reel Card */}
      <View style={styles.videoCard}>
        <Image source={{ uri: currentShort.previewImage }} style={styles.bgImage} />
        <View style={styles.overlayDark} />

        {/* Top Badges */}
        <View style={styles.topOverlay}>
          <View style={styles.counterPill}>
            <Play size={11} color={COLORS.accent} fill={COLORS.accent} />
            <Text style={styles.counterText}>
              <Text style={{ color: COLORS.accent, fontWeight: '800' }}>{todayCount}</Text> Reels Today
            </Text>
          </View>
          <View style={styles.badgeRight}>
            <PlatformIcon platform={platform} size={14} />
            <Text style={styles.badgeRightText}>
              {getPlatformLabel(platform)} ({(videoIndex % playlist.length) + 1}/{playlist.length})
            </Text>
          </View>
        </View>

        {/* Center Play/Pause Tap */}
        <TouchableOpacity
          style={styles.centerTap}
          activeOpacity={0.9}
          onPress={() => setIsPlaying(!isPlaying)}
        >
          {!isPlaying && (
            <View style={styles.pauseOverlay}>
              <Play size={30} color="#fff" fill="#fff" />
            </View>
          )}
        </TouchableOpacity>

        {/* Bottom Metadata */}
        <View style={styles.bottomOverlay}>
          <View style={styles.thresholdPill}>
            <View
              style={[
                styles.dot,
                { backgroundColor: hasRecordedCurrent ? COLORS.accent : COLORS.amber },
              ]}
            />
            <Text style={styles.thresholdText}>
              {hasRecordedCurrent
                ? '✓ View logged'
                : `Counting (${playbackSeconds.toFixed(1)}s / ${settings.viewThresholdSeconds}s)`}
            </Text>
          </View>

          <View style={styles.creatorRow}>
            <Image source={{ uri: currentShort.avatar }} style={styles.avatar} />
            <View>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                <Text style={styles.creatorName}>{currentShort.creator}</Text>
                <CheckCircle2 size={13} color={COLORS.accent} />
              </View>
              <Text style={styles.creatorHandle}>{currentShort.creatorHandle}</Text>
            </View>
          </View>

          <Text style={styles.videoTitle} numberOfLines={2}>
            {currentShort.title}
          </Text>

          <View style={styles.progressTrack}>
            <View style={[styles.progressFill, { width: `${progressPct}%` }]} />
          </View>
        </View>
      </View>

      {/* Controls Bar */}
      <View style={styles.controlsBar}>
        <TouchableOpacity style={styles.iconBtn} onPress={handlePrevVideo}>
          <ChevronUp size={18} color="#fff" />
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.playBtn}
          onPress={() => setIsPlaying(!isPlaying)}
        >
          {isPlaying ? <Pause size={14} color="#fff" /> : <Play size={14} color="#fff" />}
          <Text style={styles.playBtnText}>{isPlaying ? 'Pause' : 'Play'}</Text>
        </TouchableOpacity>

        <TouchableOpacity style={styles.nextBtn} onPress={handleNextVideo}>
          <Text style={styles.nextBtnText}>Next</Text>
          <ChevronDown size={15} color="#000" />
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

        <TouchableOpacity
          style={[styles.autoBtn, autoScroll && styles.autoBtnActive]}
          onPress={() => setAutoScroll(!autoScroll)}
        >
          <Text style={[styles.autoText, autoScroll && { color: COLORS.accent }]}>
            Auto
          </Text>
        </TouchableOpacity>

        <TouchableOpacity style={styles.addBtn} onPress={() => setShowAddModal(true)}>
          <PlusCircle size={15} color={COLORS.accent} />
        </TouchableOpacity>
      </View>

      {/* Custom Reel Modal */}
      <Modal visible={showAddModal} transparent animationType="fade">
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Add Simulated Video</Text>
              <TouchableOpacity onPress={() => setShowAddModal(false)}>
                <X size={18} color={COLORS.textMuted} />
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
  container: { flex: 1, backgroundColor: COLORS.bgPrimary, padding: 12, gap: 10 },
  platformRow: { flexDirection: 'row', gap: 6 },
  platBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    paddingVertical: 7,
    borderRadius: 10,
    backgroundColor: COLORS.bgCard,
    borderWidth: 1,
    borderColor: COLORS.borderCard,
  },
  platBtnActive: { borderColor: COLORS.accent, backgroundColor: COLORS.bgPill },
  platBtnText: { color: COLORS.textMuted, fontSize: 11, fontWeight: '600' },
  platBtnTextActive: { color: '#fff', fontWeight: '700' },
  videoCard: {
    flex: 1,
    borderRadius: 24,
    overflow: 'hidden',
    backgroundColor: '#000',
    borderWidth: 1,
    borderColor: COLORS.borderCard,
  },
  bgImage: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, width: '100%', height: '100%' },
  overlayDark: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(0,0,0,0.42)',
  },
  topOverlay: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    padding: 14,
  },
  counterPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(16,22,18,0.9)',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 99,
    borderWidth: 1,
    borderColor: COLORS.borderPill,
  },
  counterText: { color: '#fff', fontSize: 12, fontWeight: '600' },
  badgeRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: 'rgba(0,0,0,0.6)',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 99,
  },
  badgeRightText: { color: '#fff', fontSize: 11, fontWeight: '700' },
  centerTap: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  pauseOverlay: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: 'rgba(0,0,0,0.65)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  bottomOverlay: { padding: 16, gap: 8 },
  thresholdPill: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 6,
    backgroundColor: 'rgba(0,0,0,0.72)',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 99,
  },
  dot: { width: 7, height: 7, borderRadius: 4 },
  thresholdText: { color: '#fff', fontSize: 11, fontWeight: '600' },
  creatorRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  avatar: { width: 36, height: 36, borderRadius: 18, borderWidth: 1, borderColor: '#fff' },
  creatorName: { color: '#fff', fontSize: 13, fontWeight: '800' },
  creatorHandle: { color: '#cbd5e1', fontSize: 11 },
  videoTitle: { color: '#f8fafc', fontSize: 13, fontWeight: '600' },
  progressTrack: {
    height: 3,
    backgroundColor: 'rgba(255,255,255,0.2)',
    borderRadius: 99,
    overflow: 'hidden',
  },
  progressFill: { height: '100%', backgroundColor: COLORS.accent },
  controlsBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: COLORS.bgCard,
    borderWidth: 1,
    borderColor: COLORS.borderCard,
    borderRadius: 16,
    padding: 8,
  },
  iconBtn: {
    padding: 8,
    backgroundColor: 'rgba(255,255,255,0.08)',
    borderRadius: 10,
  },
  playBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 8,
    backgroundColor: 'rgba(255,255,255,0.12)',
    borderRadius: 10,
  },
  playBtnText: { color: '#fff', fontSize: 12, fontWeight: '700' },
  nextBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 12,
    paddingVertical: 8,
    backgroundColor: COLORS.accent,
    borderRadius: 10,
  },
  nextBtnText: { color: '#000', fontSize: 12, fontWeight: '800' },
  speedRow: { flexDirection: 'row', gap: 2, marginLeft: 'auto' },
  speedBtn: { paddingHorizontal: 7, paddingVertical: 6, borderRadius: 7 },
  speedBtnActive: { backgroundColor: COLORS.accent },
  speedText: { color: COLORS.textMuted, fontSize: 11, fontWeight: '700' },
  speedTextActive: { color: '#000' },
  autoBtn: {
    paddingHorizontal: 8,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: 'rgba(255,255,255,0.06)',
  },
  autoBtnActive: { backgroundColor: COLORS.bgPill, borderWidth: 1, borderColor: COLORS.accentBorder },
  autoText: { color: COLORS.textMuted, fontSize: 11, fontWeight: '700' },
  addBtn: {
    padding: 7,
    borderRadius: 8,
    backgroundColor: COLORS.bgPill,
    borderWidth: 1,
    borderColor: COLORS.accentBorder,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.75)',
    justifyContent: 'center',
    padding: 20,
  },
  modalCard: {
    backgroundColor: COLORS.bgCard,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: COLORS.borderCard,
    padding: 18,
    gap: 12,
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  modalTitle: { color: COLORS.textPrimary, fontSize: 16, fontWeight: '800' },
  input: {
    backgroundColor: COLORS.bgCardDark,
    borderWidth: 1,
    borderColor: COLORS.borderCard,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    color: COLORS.textPrimary,
    fontSize: 13,
  },
  submitBtn: {
    backgroundColor: COLORS.accent,
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: 'center',
    marginTop: 4,
  },
  submitBtnText: { color: '#000', fontSize: 14, fontWeight: '800' },
});

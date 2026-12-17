import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import {
  Home,
  BarChart3,
  PlaySquare,
  Users,
  Settings as SettingsIcon,
} from 'lucide-react-native';
import { ViewingEvent, UserSettings, Platform } from './src/types/scrollmeter';
import {
  loadStoredEvents,
  saveStoredEvents,
  loadStoredSettings,
  saveStoredSettings,
  permanentlyDeleteAllLocalData,
} from './src/utils/storage';
import { DEFAULT_USER_SETTINGS, generateSeedEvents } from './src/utils/mock-data';
import { createViewingEvent, isDuplicateEvent } from './src/utils/event-normaliser';
import { toDateKey } from './src/utils/analytics';
import { syncWellbeingNotifications } from './src/utils/notifications';
import { ScrollMeterLogo } from './src/components/PlatformBadge';
import { OverviewScreen } from './src/screens/OverviewScreen';
import { HistoryScreen } from './src/screens/HistoryScreen';
import { SimulatorScreen } from './src/screens/SimulatorScreen';
import { CreatorsScreen } from './src/screens/CreatorsScreen';
import { SettingsScreen } from './src/screens/SettingsScreen';
import { COLORS } from './src/theme/colors';

type MobileTab = 'overview' | 'history' | 'simulator' | 'creators' | 'settings';

export default function App() {
  const [events, setEvents] = useState<ViewingEvent[]>([]);
  const [settings, setSettings] = useState<UserSettings>(DEFAULT_USER_SETTINGS);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<MobileTab>('overview');
  const [historyPlatformFilter, setHistoryPlatformFilter] = useState<Platform | 'all'>('all');

  useEffect(() => {
    Promise.all([loadStoredEvents(), loadStoredSettings()]).then(([ev, st]) => {
      setEvents(ev);
      setSettings(st);
      setLoading(false);
    });
  }, []);

  useEffect(() => {
    if (!loading) {
      saveStoredEvents(events, settings.retentionDays);
    }
  }, [events, settings.retentionDays, loading]);

  useEffect(() => {
    if (!loading) {
      saveStoredSettings(settings);
      syncWellbeingNotifications({
        dailyReportEnabled: settings.dailyReportEnabled,
        dailyReportTime: settings.dailyReportTime,
        nightOwlModeEnabled: settings.nightOwlModeEnabled ?? true,
      });
    }
  }, [
    settings,
    settings.dailyReportEnabled,
    settings.dailyReportTime,
    settings.nightOwlModeEnabled,
    loading,
  ]);

  const todayKey = toDateKey(new Date());
  const todayCount = events.filter((e) => toDateKey(e.startedAt) === todayKey).length;

  const handleToggleTracking = () => {
    setSettings((prev) => ({ ...prev, trackingPaused: !prev.trackingPaused }));
  };

  const handleRecordViewEvent = (params: {
    platform: Platform;
    contentId: string;
    creatorName: string;
    title: string;
    watchSeconds: number;
    avatar?: string;
  }) => {
    if (settings.trackingPaused) return;
    if (!settings.enabledPlatforms[params.platform]) return;
    if (isDuplicateEvent(events, params.platform, params.contentId)) return;

    const newEvent = createViewingEvent({
      platform: params.platform,
      contentId: params.contentId,
      creatorName: params.creatorName,
      title: params.title,
      watchSeconds: params.watchSeconds,
      creatorAvatar: params.avatar,
      startedAt: Date.now(),
      detectionConfidence: 'high',
    });

    setEvents((prev) => [newEvent, ...prev]);
  };

  const handleImportEvents = (imported: ViewingEvent[]) => {
    setEvents((prev) => {
      const existingIds = new Set(prev.map((e) => e.eventId));
      const uniqueNew = imported.filter((e) => !existingIds.has(e.eventId));
      return [...uniqueNew, ...prev].sort((a, b) => b.startedAt - a.startedAt);
    });
  };

  const handleResetSeed = () => {
    setEvents(generateSeedEvents());
  };

  const handleClearAll = async () => {
    setEvents([]);
    await permanentlyDeleteAllLocalData();
  };

  if (loading) {
    return (
      <SafeAreaProvider>
        <View style={styles.loadingWrap}>
          <StatusBar style="light" />
          <ScrollMeterLogo size={44} />
          <ActivityIndicator color={COLORS.accent} style={{ marginTop: 14 }} />
          <Text style={styles.loadingText}>Loading ScrollMeter...</Text>
        </View>
      </SafeAreaProvider>
    );
  }

  return (
    <SafeAreaProvider>
      <SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
        <StatusBar style="light" />

        {/* App Header */}
        <View style={styles.header}>
          <View style={styles.brandRow}>
            <ScrollMeterLogo size={28} />
            <Text style={styles.brandName}>ScrollMeter</Text>
          </View>

          <TouchableOpacity
            style={styles.statusPill}
            onPress={handleToggleTracking}
            activeOpacity={0.75}
          >
            <View
              style={[
                styles.statusDot,
                { backgroundColor: settings.trackingPaused ? COLORS.amber : COLORS.accent },
              ]}
            />
            <Text
              style={[
                styles.statusText,
                { color: settings.trackingPaused ? COLORS.amber : COLORS.accent },
              ]}
            >
              {settings.trackingPaused ? 'Paused' : 'Tracking active'}
            </Text>
          </TouchableOpacity>
        </View>

        {/* Active Screen */}
        <View style={styles.body}>
          {activeTab === 'overview' && (
            <OverviewScreen
              events={events}
              settings={settings}
              onNavigateTab={setActiveTab}
              onSelectPlatformFilter={(p) => {
                setHistoryPlatformFilter(p);
                setActiveTab('history');
              }}
              onToggleDailyReport={() =>
                setSettings((prev) => ({
                  ...prev,
                  dailyReportEnabled: !prev.dailyReportEnabled,
                }))
              }
            />
          )}

          {activeTab === 'history' && (
            <HistoryScreen
              events={events}
              initialPlatformFilter={historyPlatformFilter}
              onDeleteEvent={(id) =>
                setEvents((prev) => prev.filter((e) => e.eventId !== id))
              }
              onClearAll={() => setEvents([])}
            />
          )}

          {activeTab === 'simulator' && (
            <SimulatorScreen
              settings={settings}
              todayCount={todayCount}
              onRecordViewEvent={handleRecordViewEvent}
            />
          )}

          {activeTab === 'creators' && <CreatorsScreen events={events} />}

          {activeTab === 'settings' && (
            <SettingsScreen
              events={events}
              settings={settings}
              onUpdateSettings={setSettings}
              onImportEvents={handleImportEvents}
              onResetSeed={handleResetSeed}
              onClearAll={handleClearAll}
            />
          )}
        </View>

        {/* Bottom Navigation Bar */}
        <View style={styles.tabBar}>
          {[
            { id: 'overview', label: 'Overview', icon: Home },
            { id: 'history', label: 'History', icon: BarChart3 },
            { id: 'simulator', label: 'Simulator', icon: PlaySquare },
            { id: 'creators', label: 'Creators', icon: Users },
            { id: 'settings', label: 'Settings', icon: SettingsIcon },
          ].map((tab) => {
            const active = activeTab === tab.id;
            const IconComp = tab.icon;
            return (
              <TouchableOpacity
                key={tab.id}
                style={styles.tabItem}
                onPress={() => {
                  if (tab.id === 'history') setHistoryPlatformFilter('all');
                  setActiveTab(tab.id as MobileTab);
                }}
              >
                <IconComp
                  size={20}
                  color={active ? COLORS.accent : COLORS.textMuted}
                  strokeWidth={active ? 2.4 : 1.8}
                />
                <Text style={[styles.tabLabel, active && styles.tabLabelActive]}>
                  {tab.label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>
      </SafeAreaView>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: COLORS.bgPrimary,
  },
  loadingWrap: {
    flex: 1,
    backgroundColor: COLORS.bgPrimary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  loadingText: {
    color: COLORS.textMuted,
    fontSize: 13,
    marginTop: 10,
    fontWeight: '600',
  },
  header: {
    paddingHorizontal: 16,
    paddingVertical: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255,255,255,0.06)',
    backgroundColor: COLORS.bgPrimary,
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  brandName: {
    color: COLORS.textPrimary,
    fontSize: 18,
    fontWeight: '800',
    letterSpacing: -0.4,
  },
  statusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 99,
    backgroundColor: COLORS.bgPill,
    borderWidth: 1,
    borderColor: COLORS.borderPill,
  },
  statusDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
  },
  statusText: {
    fontSize: 12,
    fontWeight: '700',
  },
  body: {
    flex: 1,
  },
  tabBar: {
    flexDirection: 'row',
    backgroundColor: '#0d120e',
    borderTopWidth: 1,
    borderTopColor: 'rgba(255,255,255,0.07)',
    paddingVertical: 8,
    paddingHorizontal: 6,
  },
  tabItem: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
    paddingVertical: 4,
  },
  tabLabel: {
    color: COLORS.textMuted,
    fontSize: 10,
    fontWeight: '600',
  },
  tabLabelActive: {
    color: COLORS.accent,
    fontWeight: '700',
  },
});

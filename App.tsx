import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
  Linking,
  AppState,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import {
  Home,
  BarChart3,
  PlaySquare,
  Target,
  Settings as SettingsIcon,
  ArrowDownCircle,
} from 'lucide-react-native';
import { ViewingEvent, UserSettings, Platform, UserGoalProfile } from './src/types/scrollmeter';
import { GoalTask } from './src/types/goals';
import {
  loadStoredEvents,
  saveStoredEvents,
  loadStoredSettings,
  saveStoredSettings,
  permanentlyDeleteAllLocalData,
} from './src/utils/storage';
import { loadGoalTasks, saveGoalTasks } from './src/utils/goals-storage';
import {
  consumePendingNativeTaskUpdates,
  cancelGoalTaskAlarm,
} from './src/utils/goal-alarms';
import {
  shouldShowDailyPopup,
  loadLastDailyPopupTimestamp,
  saveLastDailyPopupTimestamp,
  saveDailyEntryForDate,
} from './src/utils/daily-db';
import { PermissionSetupModal } from './src/components/PermissionSetupModal';
import { DEFAULT_USER_SETTINGS } from './src/utils/mock-data';
import { createViewingEvent, isDuplicateEvent } from './src/utils/event-normaliser';
import { toDateKey } from './src/utils/analytics';
import { syncAndroidUsageEvents } from './src/utils/android-usage-tracker';
import {
  syncWellbeingNotifications,
  maybeSendGoalThresholdNotification,
} from './src/utils/notifications';
import { syncToDeviceVault } from './src/utils/device-vault';
import { checkForAppUpdates, applyOtaUpdate, AppUpdateStatus } from './src/utils/app-updater';
import { ScrollMeterLogo } from './src/components/PlatformBadge';
import { OverviewScreen } from './src/screens/OverviewScreen';
import { HistoryScreen } from './src/screens/HistoryScreen';
import { SimulatorScreen } from './src/screens/SimulatorScreen';
import { CreatorsScreen } from './src/screens/CreatorsScreen';
import { GoalsScreen } from './src/screens/GoalsScreen';
import { SettingsScreen } from './src/screens/SettingsScreen';
import { OnboardingGoalScreen } from './src/screens/OnboardingGoalScreen';
import { COLORS } from './src/theme/colors';

type MobileTab = 'overview' | 'history' | 'goals' | 'simulator' | 'creators' | 'settings';

export default function App() {
  const [events, setEvents] = useState<ViewingEvent[]>([]);
  const [settings, setSettings] = useState<UserSettings>(DEFAULT_USER_SETTINGS);
  const [goalTasks, setGoalTasks] = useState<GoalTask[]>([]);
  const [lastPopupAt, setLastPopupAt] = useState<number>(0);
  const [showPermissionModal, setShowPermissionModal] = useState(false);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<MobileTab>('overview');
  const [historyPlatformFilter, setHistoryPlatformFilter] = useState<Platform | 'all'>('all');
  const [updateInfo, setUpdateInfo] = useState<AppUpdateStatus | null>(null);

  const applyPendingNativeUpdates = async (currentTasks: GoalTask[]): Promise<GoalTask[]> => {
    const updates = await consumePendingNativeTaskUpdates();
    if (!updates.length) return currentTasks;

    let changed = false;
    const next = currentTasks.map((task) => {
      const upd = updates.find((u) => u.taskId === task.id);
      if (!upd) return task;
      if (upd.action === 'done') {
        changed = true;
        cancelGoalTaskAlarm(task.id).catch(() => {});
        return { ...task, completed: true, updatedAt: Date.now() };
      }
      if (upd.action === 'snooze' && upd.snoozeUntilMs) {
        changed = true;
        const d = new Date(upd.snoozeUntilMs);
        const dateStr = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
          d.getDate()
        ).padStart(2, '0')}`;
        const timeStr = `${String(d.getHours()).padStart(2, '0')}:${String(
          d.getMinutes()
        ).padStart(2, '0')}`;
        return { ...task, dateStr, timeStr, updatedAt: Date.now() };
      }
      return task;
    });

    if (changed) {
      await saveGoalTasks(next);
    }
    return next;
  };

  useEffect(() => {
    Promise.all([
      loadStoredEvents(),
      loadStoredSettings(),
      loadGoalTasks(),
      loadLastDailyPopupTimestamp(),
    ]).then(async ([ev, st, tasks, popupTs]) => {
      const syncedTasks = await applyPendingNativeUpdates(tasks);
      setEvents(ev);
      setSettings(st);
      setGoalTasks(syncedTasks);
      setLastPopupAt(Math.max(popupTs || 0, st.goalProfile?.lastPopupAt || 0));
      if (!st.permissionSetupCompleted) {
        setShowPermissionModal(true);
      }
      setLoading(false);
    });

    checkForAppUpdates().then((status) => {
      if (status.hasUpdate) setUpdateInfo(status);
    });
  }, []);

  useEffect(() => {
    if (loading) return;
    const sub = AppState.addEventListener('change', async (state) => {
      if (state === 'active') {
        const latest = await loadGoalTasks();
        const synced = await applyPendingNativeUpdates(latest);
        setGoalTasks(synced);
      }
    });
    return () => sub.remove();
  }, [loading]);

  // Auto-sync live Android Accessibility reel counts & watch duration into Dashboard
  const mergeSyncedEvents = (syncedEvents: ViewingEvent[]) => {
    const syncedDayPrefix = `_${toDateKey(new Date())}`;
    const enabledSynced = syncedEvents.filter(
      (e) => settings.enabledPlatforms[e.platform] !== false
    );
    setEvents((prev) => {
      const filtered = prev.filter(
        (e) =>
          !(
            (e.contentId.startsWith('live_scroll_') ||
              e.contentId.startsWith('live_watch_') ||
              e.contentId.startsWith('android_est_')) &&
            e.contentId.includes(syncedDayPrefix)
          )
      );
      const existingIds = new Set(filtered.map((e) => e.eventId));
      const fresh = enabledSynced.filter((e) => !existingIds.has(e.eventId));
      return [...fresh, ...filtered].sort((a, b) => b.startedAt - a.startedAt);
    });
  };

  useEffect(() => {
    if (loading || settings.trackingPaused) return;
    let cancelled = false;

    const runSync = async () => {
      try {
        const res = await syncAndroidUsageEvents();
        if (cancelled || !res.available) return;
        mergeSyncedEvents(res.events);
      } catch {
        // Keep existing local events if native sync fails
      }
    };

    runSync();
    const intervalId = setInterval(() => {
      if (AppState.currentState === 'active') {
        runSync();
      }
    }, 5000);

    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') runSync();
    });
    return () => {
      cancelled = true;
      clearInterval(intervalId);
      sub.remove();
    };
  }, [loading, settings.trackingPaused, settings.enabledPlatforms]);

  useEffect(() => {
    if (!loading) {
      saveStoredEvents(events, settings.retentionDays);

      // Check 30/40m lost-time career goal notification
      const todayKey = toDateKey(new Date());
      const todaySeconds = events
        .filter((e) => toDateKey(e.startedAt) === todayKey)
        .reduce((acc, e) => acc + (e.watchSeconds || 0), 0);
      maybeSendGoalThresholdNotification(Math.round(todaySeconds / 60), settings.goalProfile);

      // Auto-sync to persistent Device Vault if user granted folder access
      if (settings.deviceVaultUri) {
        syncToDeviceVault(settings.deviceVaultUri, events, settings);
      }
    }
  }, [events, settings.retentionDays, settings.deviceVaultUri, settings.goalProfile, loading]);

  useEffect(() => {
    if (!loading) {
      saveStoredSettings(settings);
      syncWellbeingNotifications({
        dailyReportEnabled: settings.dailyReportEnabled,
        dailyReportTime: settings.dailyReportTime,
        nightOwlModeEnabled: settings.nightOwlModeEnabled ?? true,
      });
      if (settings.deviceVaultUri) {
        syncToDeviceVault(settings.deviceVaultUri, events, settings);
      }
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

  // Show Career & Goal Onboarding on first install OR once 24 hours have passed since last popup
  const effectiveLastPopupAt = Math.max(lastPopupAt, settings.goalProfile?.lastPopupAt || 0);
  const isFirstInstallOnboarding = !settings.goalProfile?.onboardingCompleted;
  const isDailyResetPopup =
    !isFirstInstallOnboarding && shouldShowDailyPopup(effectiveLastPopupAt, Date.now());

  if (isFirstInstallOnboarding || isDailyResetPopup) {
    return (
      <SafeAreaProvider>
        <StatusBar style="light" />
        <OnboardingGoalScreen
          initialGoal={settings.goalProfile}
          isDailyReset={isDailyResetPopup}
          onComplete={(goal: UserGoalProfile) => {
            const nowMs = Date.now();
            const updatedGoal: UserGoalProfile = {
              ...goal,
              onboardingCompleted: true,
              lastPopupAt: nowMs,
            };
            saveLastDailyPopupTimestamp(nowMs);
            setLastPopupAt(nowMs);
            saveDailyEntryForDate({
              dateStr: toDateKey(new Date()),
              careerGoal: updatedGoal.careerGoal,
              primarySkill: updatedGoal.primarySkill,
              microHabit: updatedGoal.microHabit,
              alertThresholdMinutes: updatedGoal.alertThresholdMinutes,
              dismissed: false,
              updatedAt: nowMs,
            });
            setSettings((prev) => ({ ...prev, goalProfile: updatedGoal }));
          }}
          onDismiss={
            isDailyResetPopup
              ? () => {
                  const nowMs = Date.now();
                  saveLastDailyPopupTimestamp(nowMs);
                  setLastPopupAt(nowMs);
                  saveDailyEntryForDate({
                    dateStr: toDateKey(new Date()),
                    careerGoal: settings.goalProfile?.careerGoal || '',
                    primarySkill: settings.goalProfile?.primarySkill || '',
                    microHabit: settings.goalProfile?.microHabit || '',
                    alertThresholdMinutes: settings.goalProfile?.alertThresholdMinutes || 30,
                    dismissed: true,
                    updatedAt: nowMs,
                  });
                  setSettings((prev) => ({
                    ...prev,
                    goalProfile: {
                      ...(prev.goalProfile || {
                        careerGoal: '',
                        primarySkill: '',
                        microHabit: '',
                        alertThresholdMinutes: 30,
                        onboardingCompleted: true,
                      }),
                      onboardingCompleted: true,
                      lastPopupAt: nowMs,
                    },
                  }));
                }
              : undefined
          }
          onRestoreVault={(uri, restoredEvents, restoredSettings) => {
            const nowMs = Date.now();
            saveLastDailyPopupTimestamp(nowMs);
            setLastPopupAt(nowMs);
            setEvents(restoredEvents);
            setSettings((prev) => ({
              ...(restoredSettings || prev),
              deviceVaultUri: uri,
              goalProfile: {
                ...(restoredSettings?.goalProfile || prev.goalProfile || {
                  careerGoal: '',
                  primarySkill: '',
                  microHabit: '',
                  alertThresholdMinutes: 30,
                }),
                onboardingCompleted: true,
                lastPopupAt: nowMs,
              },
            }));
          }}
        />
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

        {/* In-App Update Available Banner */}
        {updateInfo?.hasUpdate && (
          <TouchableOpacity
            style={styles.updateBanner}
            onPress={() => {
              if (updateInfo.updateType === 'ota') {
                applyOtaUpdate();
              } else if (updateInfo.downloadUrl) {
                Linking.openURL(updateInfo.downloadUrl);
              }
            }}
          >
            <ArrowDownCircle size={16} color="#000" />
            <Text style={styles.updateBannerText}>
              Update available ({updateInfo.latestVersion}) — Tap to update ScrollMeter
            </Text>
          </TouchableOpacity>
        )}

        {/* Active Screen */}
        <View style={styles.body}>
          {activeTab === 'overview' && (
            <OverviewScreen
              events={events}
              settings={settings}
              goalTasks={goalTasks}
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

          {activeTab === 'goals' && (
            <GoalsScreen externalTasks={goalTasks} onTasksChange={setGoalTasks} />
          )}

          {activeTab === 'creators' && <CreatorsScreen events={events} />}

          {activeTab === 'settings' && (
            <SettingsScreen
              events={events}
              settings={settings}
              onUpdateSettings={setSettings}
              onImportEvents={handleImportEvents}
              onSyncLiveEvents={mergeSyncedEvents}
              onClearAll={handleClearAll}
              onOpenPermissionSetup={() => setShowPermissionModal(true)}
            />
          )}
        </View>

        {/* Bottom Navigation Bar */}
        <View style={styles.tabBar}>
          {[
            { id: 'overview', label: 'Overview', icon: Home },
            { id: 'goals', label: 'Goals', icon: Target },
            { id: 'history', label: 'History', icon: BarChart3 },
            { id: 'simulator', label: 'Simulator', icon: PlaySquare },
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
        {/* First-Launch Step-by-Step Permission Setup */}
        <PermissionSetupModal
          visible={showPermissionModal}
          onComplete={() => {
            setShowPermissionModal(false);
            setSettings((prev) => ({ ...prev, permissionSetupCompleted: true }));
          }}
        />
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
  updateBanner: {
    backgroundColor: COLORS.accent,
    paddingHorizontal: 14,
    paddingVertical: 8,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  updateBannerText: {
    color: '#000',
    fontSize: 12,
    fontWeight: '800',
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

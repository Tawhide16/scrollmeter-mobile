import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  Switch,
  Alert,
  Share,
  Platform as RNPlatform,
  TextInput,
  Linking,
  AppState,
  StyleSheet,
} from 'react-native';
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import * as DocumentPicker from 'expo-document-picker';
import {
  ShieldCheck,
  Moon,
  PauseCircle,
  Bell,
  Download,
  Upload,
  Trash2,
  RefreshCw,
  FileText,
  BellRing,
  Target,
  FolderSync,
  ArrowDownCircle,
  ArrowRight,
  Check,
} from 'lucide-react-native';
import { ViewingEvent, UserSettings, Platform } from '../types/scrollmeter';
import {
  eventsToCsv,
  exportEventsAsJson,
  generateMarkdownReport,
  validateImportPayload,
} from '../utils/export-helpers';
import { buildDailySummary, toDateKey } from '../utils/analytics';
import { sendTestWellbeingNotification } from '../utils/notifications';
import {
  isAndroidUsageTrackerAvailable,
  checkAndroidPermissionsStatus,
  openAndroidUsageSettings,
  openAndroidOverlaySettings,
  openAndroidAccessibilitySettings,
  getFloatingOverlayEnabled,
  setFloatingOverlayEnabled,
  syncAndroidUsageEvents,
} from '../utils/android-usage-tracker';
import {
  requestDeviceVaultFolder,
  syncToDeviceVault,
  restoreFromDeviceVault,
} from '../utils/device-vault';
import {
  CURRENT_APP_VERSION,
  checkForAppUpdates,
  applyOtaUpdate,
} from '../utils/app-updater';
import { PlatformIcon, getPlatformLabel } from '../components/PlatformBadge';
import { CARD_SHADOW, COLORS } from '../theme/colors';

interface SettingsScreenProps {
  events: ViewingEvent[];
  settings: UserSettings;
  onUpdateSettings: (next: UserSettings) => void;
  onImportEvents: (imported: ViewingEvent[]) => void;
  onSyncLiveEvents?: (events: ViewingEvent[]) => void;
  onClearAll: () => void;
  onOpenPermissionSetup?: () => void;
}

export function SettingsScreen({
  events,
  settings,
  onUpdateSettings,
  onImportEvents,
  onSyncLiveEvents,
  onClearAll,
  onOpenPermissionSetup,
}: SettingsScreenProps) {
  const [feedback, setFeedback] = useState<string | null>(null);
  const [floatingOverlayEnabled, setFloatingOverlayEnabledState] = useState(true);
  const [permStatus, setPermStatus] = useState({
    overlayGranted: false,
    accessibilityGranted: false,
    usageGranted: false,
  });

  const refreshPermissions = () => {
    checkAndroidPermissionsStatus().then((st) => {
      setPermStatus({
        overlayGranted: st.overlayGranted,
        accessibilityGranted: st.accessibilityGranted,
        usageGranted: st.usageGranted,
      });
    });
    getFloatingOverlayEnabled().then((enabled) => {
      setFloatingOverlayEnabledState(enabled);
    });
  };

  useEffect(() => {
    refreshPermissions();
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') refreshPermissions();
    });
    return () => sub.remove();
  }, []);

  const notify = (msg: string) => {
    setFeedback(msg);
    setTimeout(() => setFeedback(null), 3500);
  };

  const togglePlatform = (p: Platform) => {
    onUpdateSettings({
      ...settings,
      enabledPlatforms: {
        ...settings.enabledPlatforms,
        [p]: !settings.enabledPlatforms[p],
      },
    });
  };

  const shareTextFile = async (filename: string, content: string, mimeType: string) => {
    try {
      if (RNPlatform.OS === 'web') {
        await Share.share({ message: content, title: filename });
        notify(`Prepared ${filename}`);
        return;
      }
      const outFile = new File(Paths.cache, filename);
      await outFile.write(content);
      if (await Sharing.isAvailableAsync()) {
        await Sharing.shareAsync(outFile.uri, { mimeType });
      } else {
        await Share.share({ message: content, title: filename });
      }
      notify(`Exported ${filename}`);
    } catch {
      Alert.alert('Export Error', 'Could not export file on this device.');
    }
  };

  const handleImportJson = async () => {
    try {
      const result = await DocumentPicker.getDocumentAsync({
        type: 'application/json',
        copyToCacheDirectory: true,
      });
      if (result.canceled || !result.assets?.[0]) return;
      const fileUri = result.assets[0].uri;
      const rawText = await new File(fileUri).text();
      const parsed = JSON.parse(rawText);
      const validation = validateImportPayload(parsed);
      if (!validation.isValid || !validation.data) {
        Alert.alert('Invalid Backup', validation.error || 'Schema validation failed.');
        return;
      }
      onImportEvents(validation.data);
      notify(`Verified & imported ${validation.count} events!`);
    } catch {
      Alert.alert('Import Failed', 'Could not read or parse the selected JSON file.');
    }
  };

  const handleSyncLiveStats = async () => {
    const res = await syncAndroidUsageEvents();
    if (!res.available) {
      Alert.alert(
        'APK Build Required',
        'Real Android tracking works in the built APK. Grant Top Overlay, Accessibility, and Usage Access.'
      );
      return;
    }
    if (res.events.length > 0) {
      if (onSyncLiveEvents) {
        onSyncLiveEvents(res.events);
      } else {
        onImportEvents(res.events);
      }
    }
    if (!res.granted) {
      Alert.alert(
        'Usage Access Required',
        res.events.length > 0
          ? `Synced ${res.events.length} live reel events, but please grant Usage Access for full app-time fallback.`
          : 'Please grant Usage Access to ScrollMeter in Android Settings.',
        [
          { text: 'Cancel', style: 'cancel' },
          { text: 'Open Settings', onPress: openAndroidUsageSettings },
        ]
      );
      return;
    }
    if (res.events.length > 0) {
      notify(`Synced ${res.events.length} Android reel/usage events!`);
    } else {
      notify('No new short-form app usage recorded today.');
    }
  };

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
      showsVerticalScrollIndicator={false}
    >
      {/* Header */}
      <View style={styles.header}>
        <View>
          <Text style={styles.screenTitle}>Settings</Text>
          <Text style={styles.screenSub}>Privacy & guardrails</Text>
        </View>
        <TouchableOpacity
          style={styles.circleIconBtn}
          onPress={handleSyncLiveStats}
          activeOpacity={0.82}
          accessibilityLabel="Sync live stats"
        >
          <RefreshCw size={17} color={COLORS.ink} />
        </TouchableOpacity>
      </View>

      {feedback && (
        <View style={styles.banner}>
          <ShieldCheck size={15} color={COLORS.accentDark} />
          <Text style={styles.bannerText}>{feedback}</Text>
        </View>
      )}

      {/* Privacy Hero Banner (Lime) */}
      <View style={styles.privacyCard}>
        <View style={styles.privacyIconCircle}>
          <ShieldCheck size={22} color={COLORS.ink} strokeWidth={2.2} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.privacyTitle}>100% Local-First Storage</Text>
          <Text style={styles.privacySub}>
            Zero cloud sync · {events.length} events saved on device
          </Text>
        </View>
      </View>

      {/* Digital Wellbeing Guardrails Card */}
      <View style={styles.card}>
        <Text style={styles.sectionTitle}>Wellbeing Guardrails</Text>

        <View style={styles.settingRow}>
          <View style={styles.rowGap}>
            <PauseCircle size={19} color={COLORS.ink} strokeWidth={2} />
            <View style={{ flex: 1 }}>
              <Text style={styles.settingLabel}>Pause Tracking</Text>
              <Text style={styles.settingDesc}>Stop logging reels temporarily</Text>
            </View>
          </View>
          <Switch
            value={settings.trackingPaused}
            onValueChange={(v) => onUpdateSettings({ ...settings, trackingPaused: v })}
            trackColor={{ false: '#DFE2D9', true: COLORS.amber }}
            thumbColor="#FFFFFF"
          />
        </View>

        <View style={styles.divider} />

        <View style={styles.settingRow}>
          <View style={styles.rowGap}>
            <Moon size={19} color={COLORS.ink} strokeWidth={2} />
            <View style={{ flex: 1 }}>
              <Text style={styles.settingLabel}>Night-Owl Mode</Text>
              <Text style={styles.settingDesc}>Flag 11 PM – 5 AM scrolling</Text>
            </View>
          </View>
          <Switch
            value={settings.nightOwlModeEnabled ?? true}
            onValueChange={(v) => onUpdateSettings({ ...settings, nightOwlModeEnabled: v })}
            trackColor={{ false: '#DFE2D9', true: COLORS.accent }}
            thumbColor="#FFFFFF"
          />
        </View>

        <View style={styles.divider} />

        <View style={styles.settingRow}>
          <View style={styles.rowGap}>
            <Bell size={19} color={COLORS.ink} strokeWidth={2} />
            <View style={{ flex: 1 }}>
              <Text style={styles.settingLabel}>Daily Wellbeing Report</Text>
              <Text style={styles.settingDesc}>Scheduled daily at {settings.dailyReportTime}</Text>
            </View>
          </View>
          <Switch
            value={settings.dailyReportEnabled}
            onValueChange={(v) => onUpdateSettings({ ...settings, dailyReportEnabled: v })}
            trackColor={{ false: '#DFE2D9', true: COLORS.accent }}
            thumbColor="#FFFFFF"
          />
        </View>

        <TouchableOpacity
          style={styles.pillBtnOutline}
          onPress={async () => {
            const todayKey = toDateKey(new Date());
            const todayCount = events.filter((e) => toDateKey(e.startedAt) === todayKey).length;
            const sent = await sendTestWellbeingNotification(todayCount, settings.goalProfile);
            if (sent) {
              notify('Sent local wellbeing notification!');
            } else {
              Alert.alert(
                'Notifications Unavailable',
                'Local push notifications require a physical iOS/Android device with notification permissions granted.'
              );
            }
          }}
        >
          <BellRing size={14} color={COLORS.ink} />
          <Text style={styles.pillBtnText}>Test Wellbeing Notification</Text>
        </TouchableOpacity>
      </View>

      {/* Tracked Platforms 2x2 Pill Grid */}
      <View style={styles.card}>
        <Text style={styles.sectionTitle}>Tracked Platforms</Text>
        <View style={styles.platGrid}>
          {(['youtube', 'instagram', 'tiktok', 'facebook'] as Platform[]).map((p) => {
            const enabled = settings.enabledPlatforms[p];
            return (
              <TouchableOpacity
                key={p}
                style={[styles.platTogglePill, enabled && styles.platToggleOn]}
                onPress={() => togglePlatform(p)}
                activeOpacity={0.8}
              >
                <View style={styles.platToggleLeft}>
                  <PlatformIcon platform={p} size={22} />
                  <Text style={styles.platToggleLabel}>{getPlatformLabel(p)}</Text>
                </View>
                <View
                  style={[
                    styles.miniToggle,
                    { backgroundColor: enabled ? COLORS.accent : '#DFE2D9' },
                  ]}
                >
                  <View
                    style={[
                      styles.miniThumb,
                      enabled ? { alignSelf: 'flex-end' } : { alignSelf: 'flex-start' },
                    ]}
                  >
                    {enabled && <Check size={9} color={COLORS.accentDark} strokeWidth={3} />}
                  </View>
                </View>
              </TouchableOpacity>
            );
          })}
        </View>
      </View>

      {/* Android Permissions Lavender Card */}
      <View style={styles.permCard}>
        <View style={styles.permCardHeader}>
          <Text style={styles.permCardTitle}>Android Permissions</Text>
          {onOpenPermissionSetup && (
            <TouchableOpacity
              style={styles.whiteArrowCircle}
              onPress={onOpenPermissionSetup}
              accessibilityLabel="Open permission guide"
            >
              <ArrowRight size={15} color={COLORS.ink} strokeWidth={2.3} />
            </TouchableOpacity>
          )}
        </View>

        <View style={styles.permPillsRow}>
          <TouchableOpacity style={styles.permStatusPill} onPress={openAndroidUsageSettings}>
            <Text style={styles.permStatusText}>
              {permStatus.usageGranted ? '✓ ' : ''}Usage
            </Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.permStatusPill} onPress={openAndroidOverlaySettings}>
            <Text style={styles.permStatusText}>
              {permStatus.overlayGranted ? '✓ ' : ''}Overlay
            </Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.permStatusPill} onPress={openAndroidAccessibilitySettings}>
            <Text style={styles.permStatusText}>
              {permStatus.accessibilityGranted ? '✓ ' : ''}Accessibility
            </Text>
          </TouchableOpacity>
        </View>

        <View style={styles.overlayToggleRow}>
          <Text style={styles.overlayToggleText}>
            {isAndroidUsageTrackerAvailable()
              ? 'Floating Counter Overlay'
              : 'Floating Overlay (APK build)'}
          </Text>
          <Switch
            value={floatingOverlayEnabled}
            onValueChange={async (val) => {
              setFloatingOverlayEnabledState(val);
              await setFloatingOverlayEnabled(val);
              notify(val ? 'Floating counter enabled' : 'Floating counter hidden');
            }}
            trackColor={{ false: 'rgba(255,255,255,0.45)', true: COLORS.ink }}
            thumbColor="#FFFFFF"
          />
        </View>
      </View>

      {/* Data & Backup */}
      <View style={styles.card}>
        <Text style={styles.sectionTitle}>Data & Backup</Text>

        <View style={styles.pillRow}>
          <TouchableOpacity
            style={styles.exportPill}
            onPress={() =>
              shareTextFile(
                `scrollmeter-backup-${new Date().toISOString().slice(0, 10)}.json`,
                exportEventsAsJson(events, settings),
                'application/json'
              )
            }
          >
            <Download size={13} color={COLORS.ink} />
            <Text style={styles.exportPillText}>Export JSON</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.exportPill}
            onPress={() =>
              shareTextFile(
                `scrollmeter-events-${new Date().toISOString().slice(0, 10)}.csv`,
                eventsToCsv(events),
                'text/csv'
              )
            }
          >
            <Download size={13} color={COLORS.ink} />
            <Text style={styles.exportPillText}>Export CSV</Text>
          </TouchableOpacity>
        </View>

        <TouchableOpacity
          style={styles.vaultPillDark}
          onPress={async () => {
            const uri = await requestDeviceVaultFolder();
            if (!uri) return;
            const nextSettings = { ...settings, deviceVaultUri: uri };
            onUpdateSettings(nextSettings);
            const ok = await syncToDeviceVault(uri, events, nextSettings);
            if (ok) notify('Device Vault folder linked & synced!');
          }}
        >
          <FolderSync size={14} color="#FFFFFF" />
          <Text style={styles.vaultPillDarkText}>
            {settings.deviceVaultUri ? 'Device Vault Linked' : 'Link Device Vault Folder'}
          </Text>
        </TouchableOpacity>

        <View style={styles.pillRow}>
          <TouchableOpacity
            style={styles.exportPill}
            onPress={() => {
              const summary = buildDailySummary(events);
              shareTextFile(
                `scrollmeter-report-${new Date().toISOString().slice(0, 10)}.md`,
                generateMarkdownReport(events, summary),
                'text/markdown'
              );
            }}
          >
            <FileText size={13} color={COLORS.ink} />
            <Text style={styles.exportPillText}>Markdown Report</Text>
          </TouchableOpacity>

          <TouchableOpacity style={styles.exportPill} onPress={handleImportJson}>
            <Upload size={13} color={COLORS.ink} />
            <Text style={styles.exportPillText}>Import JSON</Text>
          </TouchableOpacity>
        </View>

        <TouchableOpacity
          style={styles.exportPill}
          onPress={async () => {
            const uri = settings.deviceVaultUri || (await requestDeviceVaultFolder());
            if (!uri) return;
            const res = await restoreFromDeviceVault(uri);
            if (res.success && res.events) {
              onImportEvents(res.events);
              if (res.settings) onUpdateSettings({ ...res.settings, deviceVaultUri: uri });
              notify(`Restored ${res.events.length} events from Device Vault!`);
            } else {
              Alert.alert('Restore Notice', res.error || 'No vault found in folder.');
            }
          }}
        >
          <Upload size={13} color={COLORS.ink} />
          <Text style={styles.exportPillText}>Restore from Device Vault</Text>
        </TouchableOpacity>

        <View style={styles.versionRow}>
          <Text style={styles.versionText}>ScrollMeter v{CURRENT_APP_VERSION}</Text>
          <TouchableOpacity
            style={styles.updateCheckBtn}
            onPress={async () => {
              const status = await checkForAppUpdates();
              if (!status.hasUpdate) {
                Alert.alert('Up to Date', `You are running the latest version (v${CURRENT_APP_VERSION}).`);
                return;
              }
              Alert.alert(
                'Update Available',
                status.releaseNotes || `New version ${status.latestVersion} is ready!`,
                [
                  { text: 'Later', style: 'cancel' },
                  {
                    text: 'Update Now',
                    onPress: () => {
                      if (status.updateType === 'ota') {
                        applyOtaUpdate();
                      } else if (status.downloadUrl) {
                        Linking.openURL(status.downloadUrl);
                      }
                    },
                  },
                ]
              );
            }}
          >
            <ArrowDownCircle size={13} color={COLORS.accentDark} />
            <Text style={styles.updateCheckText}>Check Updates</Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* Career Goal & Micro-Habit */}
      <View style={styles.card}>
        <View style={styles.rowGap}>
          <Target size={16} color={COLORS.ink} />
          <Text style={styles.sectionTitle}>Career Goal & Micro-Habit</Text>
        </View>
        <Text style={styles.settingDesc}>
          When you lose 30–60 mins scrolling, ScrollMeter reminds you what to do instead:
        </Text>

        <TextInput
          style={styles.input}
          placeholder="Career Goal (e.g. Software Engineer)"
          placeholderTextColor={COLORS.textDim}
          value={settings.goalProfile?.careerGoal || ''}
          onChangeText={(txt) =>
            onUpdateSettings({
              ...settings,
              goalProfile: {
                ...(settings.goalProfile || {
                  careerGoal: '',
                  primarySkill: '',
                  microHabit: '',
                  alertThresholdMinutes: 30,
                  onboardingCompleted: true,
                }),
                careerGoal: txt,
              },
            })
          }
        />

        <TextInput
          style={styles.input}
          placeholder="Skill to do instead (e.g. UI Design)"
          placeholderTextColor={COLORS.textDim}
          value={settings.goalProfile?.primarySkill || ''}
          onChangeText={(txt) =>
            onUpdateSettings({
              ...settings,
              goalProfile: {
                ...(settings.goalProfile || {
                  careerGoal: '',
                  primarySkill: '',
                  microHabit: '',
                  alertThresholdMinutes: 30,
                  onboardingCompleted: true,
                }),
                primarySkill: txt,
              },
            })
          }
        />

        <TextInput
          style={styles.input}
          placeholder="Micro-habit (e.g. Practice 15 English words)"
          placeholderTextColor={COLORS.textDim}
          value={settings.goalProfile?.microHabit || ''}
          onChangeText={(txt) =>
            onUpdateSettings({
              ...settings,
              goalProfile: {
                ...(settings.goalProfile || {
                  careerGoal: '',
                  primarySkill: '',
                  microHabit: '',
                  alertThresholdMinutes: 30,
                  onboardingCompleted: true,
                }),
                microHabit: txt,
              },
            })
          }
        />

        <View style={styles.retentionRow}>
          {[30, 40, 60].map((mins) => {
            const active = (settings.goalProfile?.alertThresholdMinutes || 30) === mins;
            return (
              <TouchableOpacity
                key={mins}
                style={[styles.retChip, active && styles.retChipActive]}
                onPress={() =>
                  onUpdateSettings({
                    ...settings,
                    goalProfile: {
                      ...(settings.goalProfile || {
                        careerGoal: '',
                        primarySkill: '',
                        microHabit: '',
                        alertThresholdMinutes: 30,
                        onboardingCompleted: true,
                      }),
                      alertThresholdMinutes: mins,
                    },
                  })
                }
              >
                <Text style={[styles.retText, active && styles.retTextActive]}>
                  Notify @ {mins}m
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>
      </View>

      {/* Retention Policy */}
      <View style={styles.card}>
        <Text style={styles.sectionTitle}>Local Data Retention</Text>
        <View style={styles.retentionRow}>
          {[
            { days: 7, label: '7 Days' },
            { days: 30, label: '30 Days' },
            { days: 90, label: '90 Days' },
            { days: 0, label: 'Forever' },
          ].map((opt) => {
            const active = settings.retentionDays === opt.days;
            return (
              <TouchableOpacity
                key={opt.days}
                style={[styles.retChip, active && styles.retChipActive]}
                onPress={() => onUpdateSettings({ ...settings, retentionDays: opt.days })}
              >
                <Text style={[styles.retText, active && styles.retTextActive]}>
                  {opt.label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>

        <TouchableOpacity
          style={styles.dangerBtn}
          onPress={() =>
            Alert.alert('Delete All Data?', 'All local history will be erased.', [
              { text: 'Cancel', style: 'cancel' },
              { text: 'Delete', style: 'destructive', onPress: onClearAll },
            ])
          }
        >
          <Trash2 size={14} color={COLORS.rose} />
          <Text style={styles.dangerBtnText}>Delete All Local Data</Text>
        </TouchableOpacity>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.bgPrimary },
  content: { paddingHorizontal: 18, paddingTop: 10, gap: 14, paddingBottom: 108 },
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
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: COLORS.accentSoft,
    borderRadius: 14,
    padding: 11,
  },
  bannerText: { color: COLORS.accentDark, fontSize: 12, fontWeight: '700' },
  privacyCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 13,
    backgroundColor: COLORS.accent,
    borderRadius: 24,
    padding: 16,
  },
  privacyIconCircle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: 'rgba(255,255,255,0.72)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  privacyTitle: { color: COLORS.ink, fontSize: 15, fontWeight: '800' },
  privacySub: { color: 'rgba(25,27,30,0.72)', fontSize: 12, fontWeight: '600', marginTop: 2 },
  card: {
    backgroundColor: COLORS.bgCard,
    borderRadius: 24,
    padding: 16,
    gap: 12,
    ...CARD_SHADOW,
  },
  sectionTitle: { color: COLORS.textPrimary, fontSize: 16, fontWeight: '800' },
  settingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  rowGap: { flexDirection: 'row', alignItems: 'center', gap: 11, flex: 1 },
  settingLabel: { color: COLORS.textPrimary, fontSize: 14, fontWeight: '700' },
  settingDesc: { color: COLORS.textMuted, fontSize: 12, fontWeight: '500' },
  divider: {
    height: 1,
    backgroundColor: COLORS.borderSubtle,
  },
  pillBtnOutline: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    backgroundColor: COLORS.bgPrimary,
    borderRadius: 99,
    paddingVertical: 10,
    marginTop: 2,
  },
  pillBtnText: { color: COLORS.ink, fontSize: 12, fontWeight: '700' },
  platGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  platTogglePill: {
    width: '48.6%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: COLORS.bgPrimary,
    borderRadius: 99,
    paddingLeft: 9,
    paddingRight: 7,
    paddingVertical: 7,
    borderWidth: 1,
    borderColor: COLORS.borderSubtle,
  },
  platToggleOn: {
    backgroundColor: COLORS.bgCard,
    borderColor: COLORS.accentBorder,
  },
  platToggleLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  platToggleLabel: {
    color: COLORS.ink,
    fontSize: 12,
    fontWeight: '700',
  },
  miniToggle: {
    width: 34,
    height: 20,
    borderRadius: 10,
    padding: 2,
    justifyContent: 'center',
  },
  miniThumb: {
    width: 16,
    height: 16,
    borderRadius: 8,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  permCard: {
    backgroundColor: COLORS.lavender,
    borderRadius: 24,
    padding: 16,
    gap: 12,
  },
  permCardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  permCardTitle: {
    color: COLORS.ink,
    fontSize: 16,
    fontWeight: '800',
  },
  whiteArrowCircle: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  permPillsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  permStatusPill: {
    backgroundColor: 'rgba(255,255,255,0.88)',
    paddingHorizontal: 13,
    paddingVertical: 6,
    borderRadius: 99,
  },
  permStatusText: {
    color: COLORS.ink,
    fontSize: 12,
    fontWeight: '700',
  },
  overlayToggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 2,
  },
  overlayToggleText: {
    color: COLORS.ink,
    fontSize: 12,
    fontWeight: '700',
  },
  pillRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  exportPill: {
    flex: 1,
    minWidth: '30%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    backgroundColor: COLORS.bgPrimary,
    borderRadius: 99,
    paddingVertical: 10,
    paddingHorizontal: 10,
    borderWidth: 1,
    borderColor: COLORS.borderSubtle,
  },
  exportPillText: { color: COLORS.ink, fontSize: 11, fontWeight: '700' },
  vaultPillDark: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    backgroundColor: COLORS.ink,
    borderRadius: 99,
    paddingVertical: 11,
    paddingHorizontal: 14,
  },
  vaultPillDarkText: { color: '#FFFFFF', fontSize: 11, fontWeight: '700' },
  versionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 4,
    borderTopWidth: 1,
    borderTopColor: COLORS.borderSubtle,
  },
  versionText: { color: COLORS.textMuted, fontSize: 12, fontWeight: '600' },
  updateCheckBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: COLORS.accentSoft,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 99,
  },
  updateCheckText: { color: COLORS.accentDark, fontSize: 11, fontWeight: '800' },
  retentionRow: { flexDirection: 'row', gap: 7 },
  retChip: {
    flex: 1,
    paddingVertical: 9,
    borderRadius: 99,
    backgroundColor: COLORS.bgPrimary,
    alignItems: 'center',
  },
  retChipActive: { backgroundColor: COLORS.accent },
  retText: { color: COLORS.textMuted, fontSize: 11, fontWeight: '700' },
  retTextActive: { color: COLORS.ink, fontWeight: '800' },
  input: {
    backgroundColor: COLORS.bgPrimary,
    borderWidth: 1,
    borderColor: COLORS.borderCard,
    borderRadius: 14,
    paddingHorizontal: 13,
    paddingVertical: 10,
    color: COLORS.textPrimary,
    fontSize: 13,
  },
  dangerBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: COLORS.roseBg,
    borderRadius: 99,
    paddingVertical: 11,
    marginTop: 2,
  },
  dangerBtnText: { color: COLORS.rose, fontSize: 12, fontWeight: '800' },
});

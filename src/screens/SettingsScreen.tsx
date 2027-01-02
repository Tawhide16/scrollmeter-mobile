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
  Download,
  Upload,
  Trash2,
  RefreshCw,
  FileText,
  BellRing,
  Smartphone,
  Target,
  FolderSync,
  ArrowDownCircle,
  Layers,
} from 'lucide-react-native';
import { ViewingEvent, UserSettings, Platform, UserGoalProfile } from '../types/scrollmeter';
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
import { COLORS } from '../theme/colors';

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

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
      showsVerticalScrollIndicator={false}
    >
      {feedback && (
        <View style={styles.banner}>
          <ShieldCheck size={15} color={COLORS.accent} />
          <Text style={styles.bannerText}>{feedback}</Text>
        </View>
      )}

      {/* Privacy Status */}
      <View style={styles.privacyCard}>
        <ShieldCheck size={20} color={COLORS.accent} />
        <View style={{ flex: 1 }}>
          <Text style={styles.privacyTitle}>100% Local-First Mobile Storage</Text>
          <Text style={styles.privacySub}>
            Zero cloud sync. All {events.length} viewing events stay privately on your phone.
          </Text>
        </View>
      </View>

      {/* Guardrails */}
      <View style={styles.card}>
        <Text style={styles.sectionTitle}>Digital Wellbeing Guardrails</Text>

        <View style={styles.settingRow}>
          <View style={{ flex: 1 }}>
            <Text style={styles.settingLabel}>Pause Tracking</Text>
            <Text style={styles.settingDesc}>Temporarily stop logging simulated views</Text>
          </View>
          <Switch
            value={settings.trackingPaused}
            onValueChange={(v) => onUpdateSettings({ ...settings, trackingPaused: v })}
            trackColor={{ false: '#263728', true: COLORS.amber }}
            thumbColor="#fff"
          />
        </View>

        <View style={styles.settingRow}>
          <View style={styles.rowGap}>
            <Moon size={16} color={COLORS.amber} />
            <View>
              <Text style={styles.settingLabel}>Night-Owl Mode (11PM–5AM)</Text>
              <Text style={styles.settingDesc}>Flag late-night doomscrolling in Burnout Risk</Text>
            </View>
          </View>
          <Switch
            value={settings.nightOwlModeEnabled ?? true}
            onValueChange={(v) => onUpdateSettings({ ...settings, nightOwlModeEnabled: v })}
            trackColor={{ false: '#263728', true: COLORS.accent }}
            thumbColor="#fff"
          />
        </View>

        <View style={styles.settingRow}>
          <View style={{ flex: 1 }}>
            <Text style={styles.settingLabel}>Daily Wellbeing Report</Text>
            <Text style={styles.settingDesc}>Summary scheduled at {settings.dailyReportTime}</Text>
          </View>
          <Switch
            value={settings.dailyReportEnabled}
            onValueChange={(v) => onUpdateSettings({ ...settings, dailyReportEnabled: v })}
            trackColor={{ false: '#263728', true: COLORS.accent }}
            thumbColor="#fff"
          />
        </View>

        <TouchableOpacity
          style={styles.actionBtnFull}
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
          <BellRing size={15} color={COLORS.accent} />
          <Text style={styles.actionBtnText}>Test Wellbeing & Goal Push Notification</Text>
        </TouchableOpacity>
      </View>

      {/* Career & Life Goal Profile */}
      <View style={styles.card}>
        <View style={styles.rowGap}>
          <Target size={16} color={COLORS.accent} />
          <Text style={styles.sectionTitle}>Career Goal & Micro-Habit</Text>
        </View>
        <Text style={styles.settingDesc}>
          When you lose 30–40 mins scrolling, ScrollMeter reminds you what to do instead:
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
          placeholder="Skill / Goal to do instead (e.g. Learn English)"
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

      {/* Live Overlay & Real Android Usage Tracking */}
      <View style={styles.card}>
        <View style={styles.rowGap}>
          <Layers size={16} color={COLORS.accent} />
          <Text style={styles.sectionTitle}>Live Overlay & App Tracking (IG/YT/FB)</Text>
        </View>
        <Text style={styles.settingDesc}>
          {isAndroidUsageTrackerAvailable()
            ? 'Enable Overlay + Accessibility to show a draggable counter badge inside Reels, Shorts & TikTok.'
            : 'Native Android Overlay & Accessibility module included. Build an Android APK to activate live in-app reel counting.'}
        </Text>

        <View style={styles.settingRow}>
          <View style={{ flex: 1 }}>
            <Text style={styles.settingLabel}>Floating Counter Overlay</Text>
            <Text style={styles.settingDesc}>
              Show draggable counter while watching Reels/Shorts (auto-hides on Home, Lock, or Comments)
            </Text>
          </View>
          <Switch
            value={floatingOverlayEnabled}
            onValueChange={async (val) => {
              setFloatingOverlayEnabledState(val);
              await setFloatingOverlayEnabled(val);
              notify(val ? 'Floating counter enabled' : 'Floating counter hidden');
            }}
            trackColor={{ false: '#263728', true: COLORS.accent }}
            thumbColor={floatingOverlayEnabled ? '#ffffff' : COLORS.textMuted}
          />
        </View>

        <View style={styles.btnGrid}>
          <TouchableOpacity style={styles.actionBtn} onPress={openAndroidOverlaySettings}>
            <Text style={styles.actionBtnText}>
              1. Top Overlay {permStatus.overlayGranted ? '✓' : ''}
            </Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.actionBtn} onPress={openAndroidAccessibilitySettings}>
            <Text style={styles.actionBtnText}>
              2. Reel Counter {permStatus.accessibilityGranted ? '✓' : ''}
            </Text>
          </TouchableOpacity>
        </View>

        {onOpenPermissionSetup && (
          <TouchableOpacity
            style={[styles.actionBtnFull, { marginTop: 8 }]}
            onPress={onOpenPermissionSetup}
          >
            <ShieldCheck size={15} color={COLORS.accent} />
            <Text style={styles.actionBtnText}>Review Setup Permissions (Guided)</Text>
          </TouchableOpacity>
        )}

        <View style={styles.btnGrid}>
          <TouchableOpacity
            style={styles.actionBtn}
            onPress={async () => {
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
            }}
          >
            <RefreshCw size={14} color={COLORS.accent} />
            <Text style={styles.actionBtnText}>Sync Live Stats</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.actionBtn} onPress={openAndroidUsageSettings}>
            <Text style={styles.actionBtnText}>
              3. Usage Access {permStatus.usageGranted ? '✓' : ''}
            </Text>
          </TouchableOpacity>
        </View>

        <View
          style={{
            marginTop: 12,
            padding: 12,
            borderRadius: 10,
            backgroundColor: COLORS.bgPrimary,
            borderWidth: 1,
            borderColor: COLORS.borderSubtle,
          }}
        >
          <Text style={{ color: COLORS.accent, fontSize: 12, fontWeight: '700', marginBottom: 4 }}>
            Android 13+ "Restricted setting" Guide
          </Text>
          <Text style={{ color: COLORS.textSecondary, fontSize: 12, lineHeight: 18 }}>
            If Android blocks Accessibility for ScrollMeter:{'\n'}
            1. Open Phone Settings -&gt; Apps -&gt; ScrollMeter{'\n'}
            2. Tap the 3-dot menu (top right) -&gt; Allow restricted settings{'\n'}
            3. Come back, tap "2. Reel Counter", and turn ScrollMeter ON.
          </Text>
        </View>
      </View>

      {/* Persistent Device Vault (Survives Uninstall) */}
      <View style={styles.card}>
        <View style={styles.rowGap}>
          <FolderSync size={16} color={COLORS.accent} />
          <Text style={styles.sectionTitle}>Device Vault (Survives Uninstall)</Text>
        </View>
        <Text style={styles.settingDesc}>
          {settings.deviceVaultUri
            ? 'Auto-saving all logs & goals to your chosen phone folder. Your data stays safe even if you uninstall the app.'
            : 'Choose a folder on your phone (e.g. Documents or Downloads) to keep your data safe if you ever uninstall ScrollMeter.'}
        </Text>
        <View style={styles.btnGrid}>
          <TouchableOpacity
            style={styles.actionBtn}
            onPress={async () => {
              const uri = await requestDeviceVaultFolder();
              if (!uri) return;
              const nextSettings = { ...settings, deviceVaultUri: uri };
              onUpdateSettings(nextSettings);
              const ok = await syncToDeviceVault(uri, events, nextSettings);
              if (ok) notify('Device Vault folder linked & synced!');
            }}
          >
            <FolderSync size={14} color={COLORS.accent} />
            <Text style={styles.actionBtnText}>
              {settings.deviceVaultUri ? 'Change Folder' : 'Allow Storage'}
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.actionBtn}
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
            <Upload size={14} color="#fff" />
            <Text style={styles.actionBtnText}>Restore Vault</Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* App Updates */}
      <View style={styles.card}>
        <View style={styles.rowGap}>
          <ArrowDownCircle size={16} color={COLORS.accent} />
          <Text style={styles.sectionTitle}>App Version & Updates (v{CURRENT_APP_VERSION})</Text>
        </View>
        <TouchableOpacity
          style={styles.actionBtnFull}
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
          <ArrowDownCircle size={15} color={COLORS.accent} />
          <Text style={styles.actionBtnText}>Check for App Updates</Text>
        </TouchableOpacity>
      </View>

      {/* Monitored Platforms */}
      <View style={styles.card}>
        <Text style={styles.sectionTitle}>Monitored Platforms</Text>
        {(['youtube', 'instagram', 'tiktok', 'facebook'] as Platform[]).map((p) => (
          <View key={p} style={styles.settingRow}>
            <View style={styles.rowGap}>
              <PlatformIcon platform={p} size={20} />
              <Text style={styles.settingLabel}>{getPlatformLabel(p)}</Text>
            </View>
            <Switch
              value={settings.enabledPlatforms[p]}
              onValueChange={() => togglePlatform(p)}
              trackColor={{ false: '#263728', true: COLORS.accent }}
              thumbColor="#fff"
            />
          </View>
        ))}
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
      </View>

      {/* Export & Backup */}
      <View style={styles.card}>
        <Text style={styles.sectionTitle}>Backup & Reports</Text>

        <View style={styles.btnGrid}>
          <TouchableOpacity
            style={styles.actionBtn}
            onPress={() =>
              shareTextFile(
                `scrollmeter-backup-${new Date().toISOString().slice(0, 10)}.json`,
                exportEventsAsJson(events, settings),
                'application/json'
              )
            }
          >
            <Download size={15} color={COLORS.accent} />
            <Text style={styles.actionBtnText}>Export JSON</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.actionBtn}
            onPress={() =>
              shareTextFile(
                `scrollmeter-events-${new Date().toISOString().slice(0, 10)}.csv`,
                eventsToCsv(events),
                'text/csv'
              )
            }
          >
            <Download size={15} color={COLORS.accent} />
            <Text style={styles.actionBtnText}>Export CSV</Text>
          </TouchableOpacity>
        </View>

        <TouchableOpacity
          style={styles.actionBtnFull}
          onPress={() => {
            const summary = buildDailySummary(events);
            shareTextFile(
              `scrollmeter-report-${new Date().toISOString().slice(0, 10)}.md`,
              generateMarkdownReport(events, summary),
              'text/markdown'
            );
          }}
        >
          <FileText size={15} color={COLORS.accent} />
          <Text style={styles.actionBtnText}>Share Markdown Wellbeing Report</Text>
        </TouchableOpacity>

        <TouchableOpacity style={styles.actionBtnFull} onPress={handleImportJson}>
          <Upload size={15} color="#fff" />
          <Text style={styles.actionBtnText}>Import & Validate JSON Backup</Text>
        </TouchableOpacity>
      </View>

      {/* Data Management */}
      <View style={styles.card}>
        <Text style={styles.sectionTitle}>Data Management</Text>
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
          <Text style={styles.dangerBtnText}>Delete All Data</Text>
        </TouchableOpacity>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.bgPrimary },
  content: { padding: 16, gap: 14, paddingBottom: 36 },
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: COLORS.bgPill,
    borderWidth: 1,
    borderColor: COLORS.accentBorder,
    borderRadius: 12,
    padding: 10,
  },
  bannerText: { color: COLORS.accent, fontSize: 12, fontWeight: '700' },
  privacyCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: COLORS.bgPill,
    borderWidth: 1,
    borderColor: COLORS.accentBorder,
    borderRadius: 16,
    padding: 14,
  },
  privacyTitle: { color: COLORS.textPrimary, fontSize: 13, fontWeight: '700' },
  privacySub: { color: COLORS.textMuted, fontSize: 11, marginTop: 2 },
  card: {
    backgroundColor: COLORS.bgCard,
    borderWidth: 1,
    borderColor: COLORS.borderCard,
    borderRadius: 18,
    padding: 14,
    gap: 12,
  },
  sectionTitle: { color: COLORS.textPrimary, fontSize: 14, fontWeight: '700' },
  settingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  rowGap: { flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 },
  settingLabel: { color: COLORS.textSecondary, fontSize: 13, fontWeight: '600' },
  settingDesc: { color: COLORS.textMuted, fontSize: 11 },
  retentionRow: { flexDirection: 'row', gap: 8 },
  retChip: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: 10,
    backgroundColor: COLORS.bgCardDark,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.06)',
    alignItems: 'center',
  },
  retChipActive: { backgroundColor: COLORS.bgPill, borderColor: COLORS.accent },
  retText: { color: COLORS.textMuted, fontSize: 11, fontWeight: '600' },
  retTextActive: { color: COLORS.accent, fontWeight: '700' },
  btnGrid: { flexDirection: 'row', gap: 8 },
  actionBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: COLORS.bgCardDark,
    borderWidth: 1,
    borderColor: COLORS.borderCard,
    borderRadius: 12,
    paddingVertical: 11,
  },
  actionBtnFull: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: COLORS.bgCardDark,
    borderWidth: 1,
    borderColor: COLORS.borderCard,
    borderRadius: 12,
    paddingVertical: 11,
  },
  actionBtnText: { color: COLORS.textPrimary, fontSize: 12, fontWeight: '700' },
  secondaryBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: COLORS.bgCardDark,
    borderWidth: 1,
    borderColor: COLORS.borderCard,
    borderRadius: 12,
    paddingVertical: 11,
  },
  secondaryBtnText: { color: COLORS.textSecondary, fontSize: 12, fontWeight: '700' },
  dangerBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: COLORS.roseBg,
    borderWidth: 1,
    borderColor: COLORS.roseBorder,
    borderRadius: 12,
    paddingVertical: 11,
  },
  dangerBtnText: { color: COLORS.rose, fontSize: 12, fontWeight: '700' },
  input: {
    backgroundColor: COLORS.bgCardDark,
    borderWidth: 1,
    borderColor: COLORS.borderCard,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 9,
    color: COLORS.textPrimary,
    fontSize: 13,
  },
});

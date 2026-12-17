import React, { useState } from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  Switch,
  Alert,
  Share,
  Platform as RNPlatform,
  StyleSheet,
} from 'react-native';
import * as FileSystem from 'expo-file-system';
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
  openAndroidUsageSettings,
  syncAndroidUsageEvents,
} from '../utils/android-usage-tracker';
import { PlatformIcon, getPlatformLabel } from '../components/PlatformBadge';
import { COLORS } from '../theme/colors';

interface SettingsScreenProps {
  events: ViewingEvent[];
  settings: UserSettings;
  onUpdateSettings: (next: UserSettings) => void;
  onImportEvents: (imported: ViewingEvent[]) => void;
  onResetSeed: () => void;
  onClearAll: () => void;
}

export function SettingsScreen({
  events,
  settings,
  onUpdateSettings,
  onImportEvents,
  onResetSeed,
  onClearAll,
}: SettingsScreenProps) {
  const [feedback, setFeedback] = useState<string | null>(null);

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
      const baseDir = (FileSystem as any).documentDirectory || (FileSystem as any).cacheDirectory;
      const uri = `${baseDir}${filename}`;
      await FileSystem.writeAsStringAsync(uri, content);
      if (await Sharing.isAvailableAsync()) {
        await Sharing.shareAsync(uri, { mimeType });
      } else {
        await Share.share({ message: content, title: filename });
      }
      notify(`Exported ${filename}`);
    } catch (err) {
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
      const rawText = await FileSystem.readAsStringAsync(fileUri);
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
            const sent = await sendTestWellbeingNotification(todayCount);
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
          <Text style={styles.actionBtnText}>Test Wellbeing Push Notification</Text>
        </TouchableOpacity>
      </View>

      {/* Real Android Usage Tracking */}
      <View style={styles.card}>
        <View style={styles.rowGap}>
          <Smartphone size={16} color={COLORS.accent} />
          <Text style={styles.sectionTitle}>Android OS Usage Tracking</Text>
        </View>
        <Text style={styles.settingDesc}>
          {isAndroidUsageTrackerAvailable()
            ? 'Native UsageStatsManager module detected. Sync real YouTube, Instagram, TikTok, and Facebook foreground time.'
            : 'Includes native UsageStatsManager Kotlin module (plugins/withAndroidUsageTracker.js). Build an Android APK with EAS to sync real OS app usage.'}
        </Text>
        <View style={styles.btnGrid}>
          <TouchableOpacity
            style={styles.actionBtn}
            onPress={async () => {
              const res = await syncAndroidUsageEvents();
              if (!res.available) {
                Alert.alert(
                  'Development Build Required',
                  'Real Android UsageStatsManager tracking works in a standalone APK / Dev Build (eas build -p android). In Expo Go, use the Feed Simulator tab.'
                );
                return;
              }
              if (!res.granted) {
                Alert.alert(
                  'Permission Required',
                  'Please grant Usage Access to ScrollMeter in Android Settings.',
                  [
                    { text: 'Cancel', style: 'cancel' },
                    { text: 'Open Settings', onPress: openAndroidUsageSettings },
                  ]
                );
                return;
              }
              if (res.events.length > 0) {
                onImportEvents(res.events);
                notify(`Synced ${res.events.length} Android usage events!`);
              } else {
                notify('No new short-form app usage recorded today.');
              }
            }}
          >
            <RefreshCw size={14} color={COLORS.accent} />
            <Text style={styles.actionBtnText}>Sync Android Stats</Text>
          </TouchableOpacity>
          {isAndroidUsageTrackerAvailable() && (
            <TouchableOpacity style={styles.actionBtn} onPress={openAndroidUsageSettings}>
              <Text style={styles.actionBtnText}>Usage Access</Text>
            </TouchableOpacity>
          )}
        </View>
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

      {/* Danger / Demo Zone */}
      <View style={styles.card}>
        <Text style={styles.sectionTitle}>Data Management</Text>
        <View style={styles.btnGrid}>
          <TouchableOpacity style={styles.secondaryBtn} onPress={onResetSeed}>
            <RefreshCw size={14} color={COLORS.textSecondary} />
            <Text style={styles.secondaryBtnText}>Reset Demo Data</Text>
          </TouchableOpacity>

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
});

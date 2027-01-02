import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  Modal,
  View,
  Text,
  TouchableOpacity,
  AppState,
  Platform,
  PermissionsAndroid,
  StyleSheet,
  ScrollView,
} from 'react-native';
import {
  BellRing,
  AlarmClock,
  PhoneCall,
  Layers,
  BatteryCharging,
  CheckCircle2,
  AlertTriangle,
  ShieldCheck,
} from 'lucide-react-native';
import {
  checkGoalAlarmPermissions,
  openExactAlarmSettings,
  openFullScreenIntentSettings,
  openGoalNotificationSettings,
  openBatteryOptimizationSettings,
} from '../utils/goal-alarms';
import {
  checkAndroidPermissionsStatus,
  openAndroidOverlaySettings,
} from '../utils/android-usage-tracker';
import { COLORS } from '../theme/colors';

export type PermissionStepKey =
  | 'notifications'
  | 'exactAlarm'
  | 'fullScreenIntent'
  | 'overlay'
  | 'battery';

interface PermissionStepDef {
  key: PermissionStepKey;
  title: string;
  reason: string;
  ifDeniedImpact: string;
}

const PERMISSION_STEPS: PermissionStepDef[] = [
  {
    key: 'notifications',
    title: 'Notifications',
    reason: 'Required to deliver scheduled task reminders and incoming call alerts.',
    ifDeniedImpact: 'Without notifications, reminders and call alerts cannot be shown.',
  },
  {
    key: 'exactAlarm',
    title: 'Exact Alarms',
    reason: 'Allows ScrollMeter to trigger your Important task calls at the exact scheduled minute.',
    ifDeniedImpact: 'Without exact alarms, scheduled call reminders may be delayed or skipped by Android.',
  },
  {
    key: 'fullScreenIntent',
    title: 'Full-Screen Call Display',
    reason: 'Lets the incoming-call reminder screen appear over your lock screen.',
    ifDeniedImpact: 'Without this, locked-screen calls only appear as a small notification banner.',
  },
  {
    key: 'overlay',
    title: 'Display Over Other Apps',
    reason: 'Shows the live floating reels counter and helps display urgent reminders above other apps.',
    ifDeniedImpact: 'Without overlay permission, the floating reels counter will not appear.',
  },
  {
    key: 'battery',
    title: 'Unrestricted Battery Use',
    reason: 'Prevents Android from killing ScrollMeter in the background before your task time.',
    ifDeniedImpact: 'Battery saver may stop background timers and delay or block scheduled calls.',
  },
];

interface PermissionSetupModalProps {
  visible: boolean;
  onComplete: () => void;
}

export function PermissionSetupModal({ visible, onComplete }: PermissionSetupModalProps) {
  const [statuses, setStatuses] = useState<Record<PermissionStepKey, boolean>>({
    notifications: false,
    exactAlarm: false,
    fullScreenIntent: false,
    overlay: false,
    battery: false,
  });
  const [activeIndex, setActiveIndex] = useState(0);
  const [deniedNotice, setDeniedNotice] = useState<string | null>(null);
  const [justGrantedKey, setJustGrantedKey] = useState<PermissionStepKey | null>(null);
  const [checking, setChecking] = useState(true);
  const prevStatusRef = useRef<Record<PermissionStepKey, boolean> | null>(null);
  const advanceTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const clearAdvanceTimeout = useCallback(() => {
    if (advanceTimeoutRef.current) {
      clearTimeout(advanceTimeoutRef.current);
      advanceTimeoutRef.current = null;
    }
  }, []);

  const refreshAllPermissions = useCallback(async () => {
    if (Platform.OS !== 'android') {
      onComplete();
      return;
    }
    const [goalPerms, trackerPerms] = await Promise.all([
      checkGoalAlarmPermissions(),
      checkAndroidPermissionsStatus(),
    ]);

    const next: Record<PermissionStepKey, boolean> = {
      notifications: !goalPerms.available ? true : goalPerms.notificationsGranted,
      exactAlarm: !goalPerms.available ? true : goalPerms.exactAlarmGranted,
      fullScreenIntent: !goalPerms.available ? true : goalPerms.fullScreenIntentGranted,
      overlay: trackerPerms.overlayGranted,
      battery: !goalPerms.available ? true : goalPerms.batteryOptimizationIgnored,
    };

    const prev = prevStatusRef.current;
    prevStatusRef.current = next;
    setStatuses(next);
    setChecking(false);

    // Detect newly granted current step -> show green checkmark briefly and advance
    const currentStep = PERMISSION_STEPS[activeIndex];
    if (prev && currentStep && !prev[currentStep.key] && next[currentStep.key]) {
      setDeniedNotice(null);
      setJustGrantedKey(currentStep.key);
      clearAdvanceTimeout();
      advanceTimeoutRef.current = setTimeout(() => {
        advanceTimeoutRef.current = null;
        setJustGrantedKey(null);
        const nextPending = PERMISSION_STEPS.findIndex(
          (s, idx) => idx > activeIndex && !next[s.key]
        );
        if (nextPending !== -1) {
          setActiveIndex(nextPending);
        } else {
          const anyPending = PERMISSION_STEPS.findIndex((s) => !next[s.key]);
          if (anyPending === -1) {
            onComplete();
          } else {
            setActiveIndex(anyPending);
          }
        }
      }, 650);
      return;
    }

    // On initial load or when current step is already granted, skip granted steps
    if (!currentStep || next[currentStep.key]) {
      const firstMissing = PERMISSION_STEPS.findIndex((s) => !next[s.key]);
      if (firstMissing === -1) {
        onComplete();
      } else {
        setActiveIndex(firstMissing);
      }
    }
  }, [activeIndex, clearAdvanceTimeout, onComplete]);

  useEffect(() => {
    if (!visible) {
      clearAdvanceTimeout();
      return;
    }
    prevStatusRef.current = null;
    setDeniedNotice(null);
    setJustGrantedKey(null);
    setActiveIndex(0);
    refreshAllPermissions();
    return () => clearAdvanceTimeout();
  }, [visible, clearAdvanceTimeout]);

  useEffect(() => {
    if (!visible) return;
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        refreshAllPermissions();
      }
    });
    return () => sub.remove();
  }, [visible, refreshAllPermissions]);

  const currentStep = PERMISSION_STEPS[activeIndex] || PERMISSION_STEPS[0];
  const grantedCount = PERMISSION_STEPS.filter((s) => statuses[s.key]).length;

  const handleAllowAccess = async () => {
    setDeniedNotice(null);
    const key = currentStep.key;

    if (key === 'notifications') {
      if (Platform.OS === 'android' && Number(Platform.Version) >= 33) {
        try {
          const res = await PermissionsAndroid.request(
            PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS
          );
          if (res === PermissionsAndroid.RESULTS.GRANTED) {
            await refreshAllPermissions();
            return;
          }
          if (res === PermissionsAndroid.RESULTS.NEVER_ASK_AGAIN) {
            openGoalNotificationSettings();
            return;
          }
          setDeniedNotice(currentStep.ifDeniedImpact);
          return;
        } catch {
          openGoalNotificationSettings();
          return;
        }
      }
      openGoalNotificationSettings();
      return;
    }

    if (key === 'exactAlarm') {
      openExactAlarmSettings();
      return;
    }
    if (key === 'fullScreenIntent') {
      openFullScreenIntentSettings();
      return;
    }
    if (key === 'overlay') {
      openAndroidOverlaySettings();
      return;
    }
    if (key === 'battery') {
      openBatteryOptimizationSettings();
    }
  };

  const handleSkipStep = () => {
    setDeniedNotice(currentStep.ifDeniedImpact);
    const nextPending = PERMISSION_STEPS.findIndex(
      (s, idx) => idx > activeIndex && !statuses[s.key]
    );
    if (nextPending !== -1) {
      setActiveIndex(nextPending);
    } else {
      onComplete();
    }
  };

  const renderIcon = (key: PermissionStepKey, active: boolean) => {
    const color = active ? COLORS.bgPrimary : COLORS.textSecondary;
    const size = 22;
    switch (key) {
      case 'notifications':
        return <BellRing size={size} color={color} />;
      case 'exactAlarm':
        return <AlarmClock size={size} color={color} />;
      case 'fullScreenIntent':
        return <PhoneCall size={size} color={color} />;
      case 'overlay':
        return <Layers size={size} color={color} />;
      case 'battery':
        return <BatteryCharging size={size} color={color} />;
    }
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onComplete}>
      <View style={styles.backdrop}>
        <View style={styles.card}>
          <View style={styles.headerRow}>
            <View style={styles.badge}>
              <ShieldCheck size={14} color={COLORS.bgPrimary} />
              <Text style={styles.badgeText}>FIRST-TIME SETUP</Text>
            </View>
            <Text style={styles.progressText}>
              {grantedCount}/{PERMISSION_STEPS.length} Ready
            </Text>
          </View>

          <Text style={styles.title}>Enable Reliable Reminders</Text>
          <Text style={styles.subtitle}>
            Allow only what ScrollMeter needs so your call reminders and live counter work reliably.
          </Text>

          <ScrollView style={styles.stepsList} showsVerticalScrollIndicator={false}>
            {PERMISSION_STEPS.map((step, idx) => {
              const isGranted = statuses[step.key];
              const isCurrent = idx === activeIndex && !isGranted;
              const isJustGranted = justGrantedKey === step.key;

              return (
                <TouchableOpacity
                  key={step.key}
                  style={[
                    styles.stepRow,
                    isCurrent && styles.stepRowActive,
                    (isGranted || isJustGranted) && styles.stepRowGranted,
                  ]}
                  activeOpacity={0.8}
                  onPress={() => {
                    if (!isGranted) {
                      setDeniedNotice(null);
                      setActiveIndex(idx);
                    }
                  }}
                >
                  <View
                    style={[
                      styles.stepIconWrap,
                      isCurrent && styles.stepIconWrapActive,
                      (isGranted || isJustGranted) && styles.stepIconWrapGranted,
                    ]}
                  >
                    {isGranted || isJustGranted ? (
                      <CheckCircle2 size={20} color={COLORS.bgPrimary} />
                    ) : (
                      renderIcon(step.key, isCurrent)
                    )}
                  </View>
                  <View style={styles.stepContent}>
                    <View style={styles.stepTitleRow}>
                      <Text style={styles.stepTitle}>{step.title}</Text>
                      {(isGranted || isJustGranted) && (
                        <Text style={styles.allowedPill}>Allowed</Text>
                      )}
                    </View>
                    <Text style={styles.stepReason}>{step.reason}</Text>
                  </View>
                </TouchableOpacity>
              );
            })}
          </ScrollView>

          {deniedNotice && (
            <View style={styles.warningBox}>
              <AlertTriangle size={16} color={COLORS.amber} />
              <Text style={styles.warningText}>
                {deniedNotice} You can enable it anytime in Settings → Review Setup Permissions.
              </Text>
            </View>
          )}

          {!checking && !statuses[currentStep.key] && (
            <TouchableOpacity style={styles.allowBtn} onPress={handleAllowAccess}>
              <Text style={styles.allowBtnText}>Allow Access — {currentStep.title}</Text>
            </TouchableOpacity>
          )}

          <View style={styles.footerActions}>
            <TouchableOpacity style={styles.skipBtn} onPress={handleSkipStep}>
              <Text style={styles.skipBtnText}>Skip this step</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.laterBtn} onPress={onComplete}>
              <Text style={styles.laterBtnText}>Continue to App</Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(6, 10, 7, 0.88)',
    justifyContent: 'center',
    padding: 18,
  },
  card: {
    backgroundColor: COLORS.bgCard,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: COLORS.borderCard,
    padding: 18,
    maxHeight: '88%',
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
  },
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: COLORS.accent,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
  },
  badgeText: {
    color: COLORS.bgPrimary,
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.6,
  },
  progressText: {
    color: COLORS.accentDark,
    fontSize: 12,
    fontWeight: '700',
  },
  title: {
    color: COLORS.textPrimary,
    fontSize: 20,
    fontWeight: '800',
    marginBottom: 4,
  },
  subtitle: {
    color: COLORS.textSecondary,
    fontSize: 13,
    lineHeight: 18,
    marginBottom: 14,
  },
  stepsList: {
    maxHeight: 330,
    marginBottom: 12,
  },
  stepRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
    padding: 12,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: COLORS.borderCard,
    backgroundColor: COLORS.bgPrimary,
    marginBottom: 8,
  },
  stepRowActive: {
    borderColor: COLORS.accentDark,
    backgroundColor: COLORS.accentSoft,
  },
  stepRowGranted: {
    borderColor: COLORS.accentBorder,
    opacity: 0.9,
  },
  stepIconWrap: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: COLORS.bgCard,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepIconWrapActive: {
    backgroundColor: COLORS.accent,
  },
  stepIconWrapGranted: {
    backgroundColor: COLORS.accent,
  },
  stepContent: {
    flex: 1,
  },
  stepTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 2,
  },
  stepTitle: {
    color: COLORS.textPrimary,
    fontSize: 14,
    fontWeight: '700',
  },
  allowedPill: {
    color: COLORS.accentDark,
    fontSize: 11,
    fontWeight: '800',
  },
  stepReason: {
    color: COLORS.textSecondary,
    fontSize: 12,
    lineHeight: 17,
  },
  warningBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    backgroundColor: 'rgba(245, 158, 11, 0.12)',
    borderWidth: 1,
    borderColor: 'rgba(245, 158, 11, 0.4)',
    borderRadius: 12,
    padding: 10,
    marginBottom: 12,
  },
  warningText: {
    flex: 1,
    color: COLORS.amber,
    fontSize: 12,
    lineHeight: 16,
  },
  allowBtn: {
    backgroundColor: COLORS.accent,
    borderRadius: 14,
    paddingVertical: 14,
    alignItems: 'center',
    marginBottom: 10,
  },
  allowBtnText: {
    color: COLORS.ink,
    fontSize: 15,
    fontWeight: '800',
  },
  footerActions: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingTop: 4,
  },
  skipBtn: {
    paddingVertical: 8,
    paddingHorizontal: 10,
  },
  skipBtnText: {
    color: COLORS.textSecondary,
    fontSize: 13,
    fontWeight: '600',
  },
  laterBtn: {
    paddingVertical: 8,
    paddingHorizontal: 10,
  },
  laterBtnText: {
    color: COLORS.textPrimary,
    fontSize: 13,
    fontWeight: '700',
  },
});

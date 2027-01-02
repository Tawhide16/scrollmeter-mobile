import React, { useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ScrollView,
  Alert,
  StyleSheet,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Target, Sparkles, Clock, FolderSync, ArrowRight } from 'lucide-react-native';
import { UserGoalProfile, ViewingEvent, UserSettings } from '../types/scrollmeter';
import { ScrollMeterLogo } from '../components/PlatformBadge';
import { requestDeviceVaultFolder, restoreFromDeviceVault } from '../utils/device-vault';
import { COLORS } from '../theme/colors';

interface OnboardingGoalScreenProps {
  initialGoal?: UserGoalProfile;
  isDailyReset?: boolean;
  onComplete: (goal: UserGoalProfile) => void;
  onDismiss?: () => void;
  onRestoreVault: (
    directoryUri: string,
    events: ViewingEvent[],
    restoredSettings?: UserSettings
  ) => void;
}

export function OnboardingGoalScreen({
  initialGoal,
  isDailyReset,
  onComplete,
  onDismiss,
  onRestoreVault,
}: OnboardingGoalScreenProps) {
  const [careerGoal, setCareerGoal] = useState(isDailyReset ? '' : initialGoal?.careerGoal || '');
  const [primarySkill, setPrimarySkill] = useState(isDailyReset ? '' : initialGoal?.primarySkill || '');
  const [microHabit, setMicroHabit] = useState(isDailyReset ? '' : initialGoal?.microHabit || '');
  const [alertThresholdMinutes, setAlertThresholdMinutes] = useState<number>(
    initialGoal?.alertThresholdMinutes || 30
  );

  const handleSave = () => {
    if (!careerGoal.trim() && !primarySkill.trim()) {
      Alert.alert(
        'Set Your Goal',
        'Please write at least your career goal or what you want to learn/do instead of scrolling.'
      );
      return;
    }

    onComplete({
      careerGoal: careerGoal.trim(),
      primarySkill: primarySkill.trim(),
      microHabit: microHabit.trim(),
      alertThresholdMinutes,
      onboardingCompleted: true,
      lastPopupAt: Date.now(),
    });
  };

  const handleRestore = async () => {
    const uri = await requestDeviceVaultFolder();
    if (!uri) {
      Alert.alert(
        'Folder Access Cancelled',
        'Select the folder on your phone where your ScrollMeter Device Vault was saved.'
      );
      return;
    }
    const res = await restoreFromDeviceVault(uri);
    if (res.success && res.events) {
      onRestoreVault(uri, res.events, res.settings);
    } else {
      Alert.alert('Restore Notice', res.error || 'No backup found in that folder.');
    }
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.brandHeader}>
          <ScrollMeterLogo size={42} />
          <View>
            <Text style={styles.brandTitle}>Welcome to ScrollMeter</Text>
            <Text style={styles.brandSub}>Turn lost scroll time into career progress</Text>
          </View>
        </View>

        <View style={styles.card}>
          <View style={styles.cardTitleRow}>
            <Target size={18} color={COLORS.accentDark} />
            <Text style={styles.cardTitle}>Define Your Career & Life Goals</Text>
          </View>
          <Text style={styles.cardDesc}>
            Tell ScrollMeter what matters to you. Whenever you lose 30–40 minutes scrolling, we
            will remind you what you can build instead.
          </Text>

          <View style={styles.fieldGroup}>
            <Text style={styles.label}>What do you want in your career?</Text>
            <TextInput
              style={styles.input}
              placeholder="e.g. Become a Software Engineer / Freelancer"
              placeholderTextColor={COLORS.textDim}
              value={careerGoal}
              onChangeText={setCareerGoal}
            />
          </View>

          <View style={styles.fieldGroup}>
            <Text style={styles.label}>What do you want to learn or achieve?</Text>
            <TextInput
              style={styles.input}
              placeholder="e.g. Learn English / Study IELTS / Build Apps"
              placeholderTextColor={COLORS.textDim}
              value={primarySkill}
              onChangeText={setPrimarySkill}
            />
          </View>

          <View style={styles.fieldGroup}>
            <Text style={styles.label}>Quick action you can do in 30 mins instead:</Text>
            <TextInput
              style={[styles.input, { minHeight: 68, textAlignVertical: 'top' }]}
              multiline
              placeholder="e.g. Practice 15 English vocabulary words & speak for 10 mins"
              placeholderTextColor={COLORS.textDim}
              value={microHabit}
              onChangeText={setMicroHabit}
            />
          </View>

          <View style={styles.fieldGroup}>
            <View style={styles.rowGap}>
              <Clock size={14} color={COLORS.accentDark} />
              <Text style={styles.label}>Notify me automatically when I lose:</Text>
            </View>
            <View style={styles.chipRow}>
              {[30, 40, 60].map((mins) => {
                const active = alertThresholdMinutes === mins;
                return (
                  <TouchableOpacity
                    key={mins}
                    style={[styles.chip, active && styles.chipActive]}
                    onPress={() => setAlertThresholdMinutes(mins)}
                  >
                    <Text style={[styles.chipText, active && styles.chipTextActive]}>
                      {mins} mins
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>
        </View>

        <TouchableOpacity style={styles.primaryBtn} onPress={handleSave} activeOpacity={0.85}>
          <Sparkles size={17} color="#000" />
          <Text style={styles.primaryBtnText}>
            {isDailyReset ? 'Save Daily Goal & Continue' : 'Save Goal & Start ScrollMeter'}
          </Text>
          <ArrowRight size={17} color="#000" />
        </TouchableOpacity>

        {onDismiss && (
          <TouchableOpacity style={styles.restoreBtn} onPress={onDismiss} activeOpacity={0.8}>
            <Text style={[styles.restoreBtnText, { color: COLORS.textSecondary }]}>
              Dismiss for 24 hours
            </Text>
          </TouchableOpacity>
        )}

        <TouchableOpacity style={styles.restoreBtn} onPress={handleRestore} activeOpacity={0.8}>
          <FolderSync size={16} color={COLORS.accentDark} />
          <Text style={styles.restoreBtnText}>
            Reinstalled? Restore Data from Device Storage
          </Text>
        </TouchableOpacity>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: COLORS.bgPrimary },
  content: { padding: 20, gap: 16, paddingBottom: 36 },
  brandHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginTop: 6,
  },
  brandTitle: { color: COLORS.textPrimary, fontSize: 20, fontWeight: '800' },
  brandSub: { color: COLORS.textMuted, fontSize: 12, marginTop: 2 },
  card: {
    backgroundColor: COLORS.bgCard,
    borderWidth: 1,
    borderColor: COLORS.borderCard,
    borderRadius: 20,
    padding: 16,
    gap: 14,
  },
  cardTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  cardTitle: { color: COLORS.textPrimary, fontSize: 15, fontWeight: '800' },
  cardDesc: { color: COLORS.textMuted, fontSize: 12, lineHeight: 18 },
  fieldGroup: { gap: 6 },
  rowGap: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  label: { color: COLORS.textSecondary, fontSize: 12, fontWeight: '700' },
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
  chipRow: { flexDirection: 'row', gap: 8, marginTop: 4 },
  chip: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 12,
    backgroundColor: COLORS.bgCardDark,
    borderWidth: 1,
    borderColor: COLORS.borderCard,
    alignItems: 'center',
  },
  chipActive: { backgroundColor: COLORS.accent, borderColor: COLORS.accent },
  chipText: { color: COLORS.textMuted, fontSize: 12, fontWeight: '700' },
  chipTextActive: { color: COLORS.ink },
  primaryBtn: {
    backgroundColor: COLORS.accent,
    borderRadius: 16,
    paddingVertical: 15,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  primaryBtnText: { color: COLORS.ink, fontSize: 15, fontWeight: '800' },
  restoreBtn: {
    backgroundColor: COLORS.bgCard,
    borderWidth: 1,
    borderColor: COLORS.borderCard,
    borderRadius: 14,
    paddingVertical: 13,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  restoreBtnText: { color: COLORS.textSecondary, fontSize: 12, fontWeight: '700' },
});

import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  TextInput,
  Modal,
  Alert,
  StyleSheet,
} from 'react-native';
import { Audio } from 'expo-av';
import * as DocumentPicker from 'expo-document-picker';
import {
  Plus,
  ChevronLeft,
  ChevronRight,
  PhoneCall,
  Bell,
  ListTodo,
  CheckCircle2,
  Circle,
  Trash2,
  Edit3,
  Mic,
  Square,
  FolderOpen,
  Volume2,
  ShieldAlert,
  X,
  Play,
} from 'lucide-react-native';
import { GoalTask, GoalPriority, GoalAlarmPermissions } from '../types/goals';
import {
  loadGoalTasks,
  saveGoalTasks,
  copyAudioToAppPrivateStorage,
  deletePrivateVoiceFile,
  computeGoalTriggerTime,
  formatTimeDisplay,
} from '../utils/goals-storage';
import {
  syncGoalTaskAlarm,
  cancelGoalTaskAlarm,
  requestGoalCallPermissions,
  checkGoalAlarmPermissions,
  openExactAlarmSettings,
  openFullScreenIntentSettings,
  openGoalNotificationSettings,
  openBatteryOptimizationSettings,
  testIncomingGoalCall,
  isGoalCallNativeAvailable,
} from '../utils/goal-alarms';
import { toDateKey } from '../utils/analytics';
import { COLORS } from '../theme/colors';

function shiftDate(dateStr: string, deltaDays: number): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  dt.setDate(dt.getDate() + deltaDays);
  return toDateKey(dt);
}

function getRelativeTimeString(offsetMinutes: number): { dateStr: string; timeStr: string } {
  const dt = new Date(Date.now() + offsetMinutes * 60 * 1000);
  const dateStr = toDateKey(dt);
  const hh = String(dt.getHours()).padStart(2, '0');
  const mm = String(dt.getMinutes()).padStart(2, '0');
  return { dateStr, timeStr: `${hh}:${mm}` };
}

export function GoalsScreen() {
  const todayStr = toDateKey(new Date());
  const [selectedDate, setSelectedDate] = useState<string>(todayStr);
  const [tasks, setTasks] = useState<GoalTask[]>([]);

  // Modal state
  const [modalVisible, setModalVisible] = useState(false);
  const [editingTask, setEditingTask] = useState<GoalTask | null>(null);
  const [title, setTitle] = useState('');
  const [note, setNote] = useState('');
  const [dateInput, setDateInput] = useState(todayStr);
  const [timeInput, setTimeInput] = useState('');
  const [priority, setPriority] = useState<GoalPriority>('important');
  const [voiceUri, setVoiceUri] = useState<string | undefined>(undefined);
  const [voiceLabel, setVoiceLabel] = useState<string | undefined>(undefined);

  // Voice recording & playback preview
  const [recording, setRecording] = useState<Audio.Recording | null>(null);
  const [previewSound, setPreviewSound] = useState<Audio.Sound | null>(null);

  // Permissions & Battery Saver guide modal
  const [permModalVisible, setPermModalVisible] = useState(false);
  const [perms, setPerms] = useState<GoalAlarmPermissions | null>(null);

  useEffect(() => {
    loadGoalTasks().then(setTasks);
    checkGoalAlarmPermissions().then(setPerms);
    return () => {
      previewSound?.unloadAsync().catch(() => {});
    };
  }, []);

  const persistTasks = async (next: GoalTask[]) => {
    setTasks(next);
    await saveGoalTasks(next);
  };

  const openAddModal = () => {
    setEditingTask(null);
    setTitle('');
    setNote('');
    setDateInput(selectedDate);
    setTimeInput('');
    setPriority('important');
    setVoiceUri(undefined);
    setVoiceLabel(undefined);
    setModalVisible(true);
  };

  const openEditModal = (task: GoalTask) => {
    setEditingTask(task);
    setTitle(task.title);
    setNote(task.note || '');
    setDateInput(task.dateStr);
    setTimeInput(task.timeStr || '');
    setPriority(task.priority);
    setVoiceUri(task.voiceUri);
    setVoiceLabel(task.voiceLabel);
    setModalVisible(true);
  };

  const handleStartRecording = async () => {
    try {
      const perm = await Audio.requestPermissionsAsync();
      if (!perm.granted) {
        Alert.alert(
          'Microphone Permission Needed',
          'Please allow microphone access in Settings to record a voice reminder.'
        );
        return;
      }
      await Audio.setAudioModeAsync({
        allowsRecordingIOS: true,
        playsInSilentModeIOS: true,
      });
      const rec = new Audio.Recording();
      await rec.prepareToRecordAsync(Audio.RecordingOptionsPresets.HIGH_QUALITY);
      await rec.startAsync();
      setRecording(rec);
    } catch {
      Alert.alert('Recording Error', 'Could not start audio recording.');
    }
  };

  const handleStopRecording = async () => {
    if (!recording) return;
    try {
      await recording.stopAndUnloadAsync();
      const rawUri = recording.getURI();
      setRecording(null);
      if (!rawUri) return;

      const taskId = editingTask?.id || `task_${Date.now()}`;
      const privateUri = await copyAudioToAppPrivateStorage(rawUri, taskId, 'm4a');
      if (voiceUri && voiceUri !== privateUri) {
        await deletePrivateVoiceFile(voiceUri);
      }
      setVoiceUri(privateUri);
      setVoiceLabel('Recorded voice reminder');
    } catch {
      setRecording(null);
      Alert.alert('Recording Error', 'Failed to save recorded audio.');
    }
  };

  const handlePickAudioFile = async () => {
    try {
      const res = await DocumentPicker.getDocumentAsync({
        type: 'audio/*',
        copyToCacheDirectory: true,
      });
      if (res.canceled || !res.assets?.[0]) return;
      const asset = res.assets[0];
      const ext = asset.name?.split('.').pop() || 'mp3';
      const taskId = editingTask?.id || `task_${Date.now()}`;
      const privateUri = await copyAudioToAppPrivateStorage(asset.uri, taskId, ext);
      if (voiceUri && voiceUri !== privateUri) {
        await deletePrivateVoiceFile(voiceUri);
      }
      setVoiceUri(privateUri);
      setVoiceLabel(asset.name || 'Custom audio');
    } catch {
      Alert.alert('Audio Error', 'Could not import the selected audio file.');
    }
  };

  const handlePreviewVoice = async () => {
    if (!voiceUri) return;
    try {
      if (previewSound) {
        await previewSound.unloadAsync();
      }
      const { sound } = await Audio.Sound.createAsync({ uri: voiceUri });
      setPreviewSound(sound);
      await sound.playAsync();
    } catch {
      Alert.alert('Playback Error', 'Unable to play this audio file.');
    }
  };

  const handleSaveTask = async () => {
    if (!title.trim()) {
      Alert.alert('Title Required', 'Please enter a task title.');
      return;
    }

    const cleanDate = dateInput.trim() || selectedDate;
    const cleanTime = timeInput.trim();

    if (priority === 'important') {
      if (!cleanTime) {
        Alert.alert('Time Required', 'Important tasks must have a time (HH:mm, e.g. 14:30) for the reminder call.');
        return;
      }
      const trigger = computeGoalTriggerTime(cleanDate, cleanTime);
      if (!trigger) {
        Alert.alert('Invalid Time/Date', 'Please use YYYY-MM-DD for Date and HH:mm (24h, e.g. 09:30 or 21:15) for Time.');
        return;
      }
    } else if (cleanTime) {
      const trigger = computeGoalTriggerTime(cleanDate, cleanTime);
      if (!trigger) {
        Alert.alert('Invalid Time/Date', 'Please use HH:mm (24h, e.g. 18:00) for Time.');
        return;
      }
    }

    const now = Date.now();
    const taskId = editingTask?.id || `goal_${now}`;

    // If editing and old voice was replaced/removed, clean up old private file
    if (editingTask?.voiceUri && editingTask.voiceUri !== voiceUri) {
      await deletePrivateVoiceFile(editingTask.voiceUri);
    }

    const savedTask: GoalTask = {
      id: taskId,
      title: title.trim(),
      note: note.trim() || undefined,
      dateStr: cleanDate,
      timeStr: cleanTime || undefined,
      priority,
      voiceUri: priority === 'important' ? voiceUri : undefined,
      voiceLabel: priority === 'important' ? voiceLabel : undefined,
      completed: editingTask?.completed || false,
      createdAt: editingTask?.createdAt || now,
      updatedAt: now,
    };

    const nextTasks = editingTask
      ? tasks.map((t) => (t.id === editingTask.id ? savedTask : t))
      : [savedTask, ...tasks];

    await persistTasks(nextTasks);
    await syncGoalTaskAlarm(savedTask);
    setModalVisible(false);

    // On adding/updating an Important task, check required Android call permissions
    if (priority === 'important') {
      const updatedPerms = await requestGoalCallPermissions();
      setPerms(updatedPerms);
      if (
        updatedPerms.available &&
        (!updatedPerms.notificationsGranted ||
          !updatedPerms.exactAlarmGranted ||
          !updatedPerms.fullScreenIntentGranted)
      ) {
        setPermModalVisible(true);
      }
    }
  };

  const handleToggleComplete = async (task: GoalTask) => {
    const updated: GoalTask = {
      ...task,
      completed: !task.completed,
      updatedAt: Date.now(),
    };
    const next = tasks.map((t) => (t.id === task.id ? updated : t));
    await persistTasks(next);
    await syncGoalTaskAlarm(updated);
  };

  const handleDeleteTask = (task: GoalTask) => {
    Alert.alert('Delete Task?', `Delete "${task.title}"?`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          await cancelGoalTaskAlarm(task.id);
          await deletePrivateVoiceFile(task.voiceUri);
          await persistTasks(tasks.filter((t) => t.id !== task.id));
        },
      },
    ]);
  };

  const dayTasks = tasks
    .filter((t) => t.dateStr === selectedDate)
    .sort((a, b) => {
      if (a.completed !== b.completed) return a.completed ? 1 : -1;
      const pOrder: Record<GoalPriority, number> = { important: 0, medium: 1, low: 2 };
      if (pOrder[a.priority] !== pOrder[b.priority]) {
        return pOrder[a.priority] - pOrder[b.priority];
      }
      return (a.timeStr || '99:99').localeCompare(b.timeStr || '99:99');
    });

  return (
    <View style={styles.container}>
      {/* Date Selector Header */}
      <View style={styles.dateBar}>
        <TouchableOpacity
          style={styles.dateNavBtn}
          onPress={() => setSelectedDate(shiftDate(selectedDate, -1))}
        >
          <ChevronLeft size={18} color="#fff" />
        </TouchableOpacity>

        <View style={styles.dateCenter}>
          <Text style={styles.dateTitle}>
            {selectedDate === todayStr ? `Today (${selectedDate})` : selectedDate}
          </Text>
          {selectedDate !== todayStr && (
            <TouchableOpacity onPress={() => setSelectedDate(todayStr)}>
              <Text style={styles.todayLink}>Jump to Today</Text>
            </TouchableOpacity>
          )}
        </View>

        <TouchableOpacity
          style={styles.dateNavBtn}
          onPress={() => setSelectedDate(shiftDate(selectedDate, 1))}
        >
          <ChevronRight size={18} color="#fff" />
        </TouchableOpacity>
      </View>

      {/* Permissions & Battery Saver Shortcut Bar */}
      <TouchableOpacity
        style={styles.permBanner}
        onPress={() => {
          checkGoalAlarmPermissions().then(setPerms);
          setPermModalVisible(true);
        }}
      >
        <ShieldAlert size={14} color={COLORS.amber} />
        <Text style={styles.permBannerText}>
          Call Permissions & Xiaomi/Oppo/Vivo/Realme Battery Guide →
        </Text>
      </TouchableOpacity>

      {/* Task List */}
      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={styles.listContent}
        showsVerticalScrollIndicator={false}
      >
        {dayTasks.length === 0 ? (
          <View style={styles.emptyWrap}>
            <ListTodo size={36} color={COLORS.textDim} />
            <Text style={styles.emptyTitle}>No tasks for {selectedDate}</Text>
            <Text style={styles.emptySub}>
              Tap + Add Task below. Important tasks trigger an incoming reminder call with your voice!
            </Text>
          </View>
        ) : (
          dayTasks.map((task) => (
            <View
              key={task.id}
              style={[styles.taskCard, task.completed && styles.taskCardDone]}
            >
              <View style={styles.taskTopRow}>
                <TouchableOpacity
                  onPress={() => handleToggleComplete(task)}
                  style={styles.checkBtn}
                >
                  {task.completed ? (
                    <CheckCircle2 size={22} color={COLORS.accent} />
                  ) : (
                    <Circle size={22} color={COLORS.textMuted} />
                  )}
                </TouchableOpacity>

                <View style={{ flex: 1, gap: 3 }}>
                  <Text
                    style={[
                      styles.taskTitle,
                      task.completed && { textDecorationLine: 'line-through', color: COLORS.textMuted },
                    ]}
                  >
                    {task.title}
                  </Text>
                  {task.note ? <Text style={styles.taskNote}>{task.note}</Text> : null}

                  <View style={styles.metaRow}>
                    <View
                      style={[
                        styles.prioPill,
                        task.priority === 'important'
                          ? styles.prioImportant
                          : task.priority === 'medium'
                          ? styles.prioMedium
                          : styles.prioLow,
                      ]}
                    >
                      {task.priority === 'important' ? (
                        <PhoneCall size={11} color={COLORS.rose} />
                      ) : task.priority === 'medium' ? (
                        <Bell size={11} color={COLORS.accent} />
                      ) : (
                        <ListTodo size={11} color={COLORS.textMuted} />
                      )}
                      <Text
                        style={[
                          styles.prioText,
                          {
                            color:
                              task.priority === 'important'
                                ? COLORS.rose
                                : task.priority === 'medium'
                                ? COLORS.accent
                                : COLORS.textMuted,
                          },
                        ]}
                      >
                        {task.priority.toUpperCase()}
                      </Text>
                    </View>

                    {task.timeStr && (
                      <Text style={styles.timeBadge}>{formatTimeDisplay(task.timeStr)}</Text>
                    )}

                    {task.priority === 'important' && (
                      <Text style={styles.voiceBadge}>
                        {task.voiceUri ? '🎙 Custom voice' : '🔊 Default voice'}
                      </Text>
                    )}
                  </View>
                </View>
              </View>

              <View style={styles.taskActions}>
                {task.priority === 'important' && isGoalCallNativeAvailable() && (
                  <TouchableOpacity
                    style={styles.testCallBtn}
                    onPress={() =>
                      testIncomingGoalCall({
                        title: task.title,
                        note: task.note,
                        voiceUri: task.voiceUri,
                      })
                    }
                  >
                    <Play size={12} color="#000" />
                    <Text style={styles.testCallText}>Test Call</Text>
                  </TouchableOpacity>
                )}

                <TouchableOpacity
                  style={styles.iconAction}
                  onPress={() => openEditModal(task)}
                >
                  <Edit3 size={14} color={COLORS.textSecondary} />
                  <Text style={styles.iconActionText}>Edit</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={styles.iconAction}
                  onPress={() => handleDeleteTask(task)}
                >
                  <Trash2 size={14} color={COLORS.rose} />
                  <Text style={[styles.iconActionText, { color: COLORS.rose }]}>Delete</Text>
                </TouchableOpacity>
              </View>
            </View>
          ))
        )}
      </ScrollView>

      {/* Floating Add Button */}
      <TouchableOpacity style={styles.fab} onPress={openAddModal} activeOpacity={0.85}>
        <Plus size={18} color="#000" strokeWidth={2.8} />
        <Text style={styles.fabText}>Add Task</Text>
      </TouchableOpacity>

      {/* Add / Edit Task Modal */}
      <Modal visible={modalVisible} transparent animationType="slide">
        <View style={styles.modalBackdrop}>
          <ScrollView
            contentContainerStyle={styles.modalScroll}
            keyboardShouldPersistTaps="handled"
          >
            <View style={styles.modalCard}>
              <View style={styles.modalHeader}>
                <Text style={styles.modalTitle}>
                  {editingTask ? 'Edit Goal Task' : 'New Goal Task'}
                </Text>
                <TouchableOpacity onPress={() => setModalVisible(false)}>
                  <X size={20} color={COLORS.textMuted} />
                </TouchableOpacity>
              </View>

              <Text style={styles.label}>Title (Required) *</Text>
              <TextInput
                style={styles.input}
                placeholder="e.g. Learn 20 English words"
                placeholderTextColor={COLORS.textDim}
                value={title}
                onChangeText={setTitle}
              />

              <Text style={styles.label}>Note (Optional)</Text>
              <TextInput
                style={styles.input}
                placeholder="Details or motivation..."
                placeholderTextColor={COLORS.textDim}
                value={note}
                onChangeText={setNote}
              />

              <Text style={styles.label}>Priority</Text>
              <View style={styles.prioRow}>
                {(['important', 'medium', 'low'] as GoalPriority[]).map((p) => {
                  const active = priority === p;
                  return (
                    <TouchableOpacity
                      key={p}
                      style={[styles.prioChoice, active && styles.prioChoiceActive]}
                      onPress={() => setPriority(p)}
                    >
                      <Text style={[styles.prioChoiceText, active && { color: '#000' }]}>
                        {p === 'important' ? 'Important (Call)' : p === 'medium' ? 'Medium' : 'Low'}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>

              <View style={styles.twoCol}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.label}>Date (YYYY-MM-DD)</Text>
                  <TextInput
                    style={styles.input}
                    placeholder="2026-12-27"
                    placeholderTextColor={COLORS.textDim}
                    value={dateInput}
                    onChangeText={setDateInput}
                  />
                </View>

                <View style={{ flex: 1 }}>
                  <Text style={styles.label}>
                    Time (24h) {priority === 'important' ? '*' : '(Optional)'}
                  </Text>
                  <TextInput
                    style={styles.input}
                    placeholder="14:30"
                    placeholderTextColor={COLORS.textDim}
                    value={timeInput}
                    onChangeText={setTimeInput}
                  />
                </View>
              </View>

              {/* Quick Time Preset Chips */}
              <View style={styles.presetRow}>
                {[
                  { label: '+1 min', mins: 1 },
                  { label: '+5 min', mins: 5 },
                  { label: '+30 min', mins: 30 },
                  { label: '+1 hr', mins: 60 },
                ].map((preset) => (
                  <TouchableOpacity
                    key={preset.label}
                    style={styles.presetChip}
                    onPress={() => {
                      const next = getRelativeTimeString(preset.mins);
                      setDateInput(next.dateStr);
                      setTimeInput(next.timeStr);
                    }}
                  >
                    <Text style={styles.presetText}>{preset.label}</Text>
                  </TouchableOpacity>
                ))}
              </View>

              {/* Voice Reminder Section (Important only) */}
              {priority === 'important' && (
                <View style={styles.voiceBox}>
                  <Text style={styles.label}>Call Voice (App-Private Storage)</Text>
                  <Text style={styles.voiceHint}>
                    {voiceLabel
                      ? `Selected: ${voiceLabel}`
                      : 'No custom voice added — default offline voice will speak your task title.'}
                  </Text>

                  <View style={styles.voiceBtnRow}>
                    <TouchableOpacity
                      style={[styles.voiceBtn, recording && styles.voiceBtnRecording]}
                      onPress={recording ? handleStopRecording : handleStartRecording}
                    >
                      {recording ? (
                        <Square size={14} color="#fff" />
                      ) : (
                        <Mic size={14} color={COLORS.accent} />
                      )}
                      <Text style={styles.voiceBtnText}>
                        {recording ? 'Stop Recording' : 'Record Voice'}
                      </Text>
                    </TouchableOpacity>

                    <TouchableOpacity style={styles.voiceBtn} onPress={handlePickAudioFile}>
                      <FolderOpen size={14} color={COLORS.accent} />
                      <Text style={styles.voiceBtnText}>Pick Audio</Text>
                    </TouchableOpacity>
                  </View>

                  {voiceUri && (
                    <View style={styles.voiceBtnRow}>
                      <TouchableOpacity style={styles.voiceBtn} onPress={handlePreviewVoice}>
                        <Volume2 size={14} color={COLORS.accent} />
                        <Text style={styles.voiceBtnText}>Play Preview</Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        style={styles.voiceBtn}
                        onPress={async () => {
                          await deletePrivateVoiceFile(voiceUri);
                          setVoiceUri(undefined);
                          setVoiceLabel(undefined);
                        }}
                      >
                        <Trash2 size={14} color={COLORS.rose} />
                        <Text style={[styles.voiceBtnText, { color: COLORS.rose }]}>Remove</Text>
                      </TouchableOpacity>
                    </View>
                  )}
                </View>
              )}

              <TouchableOpacity style={styles.saveBtn} onPress={handleSaveTask}>
                <Text style={styles.saveBtnText}>
                  {editingTask ? 'Update Task & Reschedule' : 'Save Task'}
                </Text>
              </TouchableOpacity>
            </View>
          </ScrollView>
        </View>
      </Modal>

      {/* Android Permissions & OEM Battery Saver Guide Modal */}
      <Modal visible={permModalVisible} transparent animationType="fade">
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Call Reminder Permissions</Text>
              <TouchableOpacity onPress={() => setPermModalVisible(false)}>
                <X size={20} color={COLORS.textMuted} />
              </TouchableOpacity>
            </View>

            <Text style={styles.voiceHint}>
              For Important calls to ring on your lock screen even when the app is closed, allow:
            </Text>

            <View style={styles.permList}>
              <TouchableOpacity style={styles.permRow} onPress={openGoalNotificationSettings}>
                <Text style={styles.permName}>
                  1. Notifications {perms?.notificationsGranted ? '✓' : '(Tap to Enable)'}
                </Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.permRow} onPress={openExactAlarmSettings}>
                <Text style={styles.permName}>
                  2. Exact Alarms {perms?.exactAlarmGranted ? '✓' : '(Tap to Enable)'}
                </Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.permRow} onPress={openFullScreenIntentSettings}>
                <Text style={styles.permName}>
                  3. Full-Screen Call {perms?.fullScreenIntentGranted ? '✓' : '(Tap to Enable)'}
                </Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.permRow} onPress={openBatteryOptimizationSettings}>
                <Text style={styles.permName}>
                  4. Battery Saver Unrestricted {perms?.batteryOptimizationIgnored ? '✓' : '(Recommended)'}
                </Text>
              </TouchableOpacity>
            </View>

            <View style={styles.oemBox}>
              <Text style={styles.oemTitle}>Xiaomi / Oppo / Vivo / Realme Note:</Text>
              <Text style={styles.oemText}>
                • Turn OFF Battery Saver / set Battery to "No restrictions".{'\n'}
                • Enable "Autostart" for ScrollMeter in Phone Settings → Apps.{'\n'}
                • If you tap "Force stop" in Android Settings, calls won't arrive until you open ScrollMeter again.
              </Text>
            </View>

            <TouchableOpacity
              style={styles.saveBtn}
              onPress={() => setPermModalVisible(false)}
            >
              <Text style={styles.saveBtnText}>Got It</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.bgPrimary },
  dateBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255,255,255,0.06)',
  },
  dateNavBtn: {
    padding: 8,
    backgroundColor: COLORS.bgCard,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: COLORS.borderCard,
  },
  dateCenter: { alignItems: 'center' },
  dateTitle: { color: COLORS.textPrimary, fontSize: 15, fontWeight: '800' },
  todayLink: { color: COLORS.accent, fontSize: 11, fontWeight: '700', marginTop: 2 },
  permBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginHorizontal: 16,
    marginTop: 10,
    padding: 10,
    borderRadius: 12,
    backgroundColor: COLORS.amberBg,
    borderWidth: 1,
    borderColor: COLORS.amberBorder,
  },
  permBannerText: { color: COLORS.amber, fontSize: 11, fontWeight: '700', flex: 1 },
  listContent: { padding: 16, gap: 10, paddingBottom: 90 },
  emptyWrap: { alignItems: 'center', paddingVertical: 54, gap: 8, paddingHorizontal: 20 },
  emptyTitle: { color: COLORS.textSecondary, fontSize: 15, fontWeight: '700' },
  emptySub: { color: COLORS.textMuted, fontSize: 12, textAlign: 'center', lineHeight: 18 },
  taskCard: {
    backgroundColor: COLORS.bgCard,
    borderWidth: 1,
    borderColor: COLORS.borderCard,
    borderRadius: 16,
    padding: 14,
    gap: 10,
  },
  taskCardDone: { opacity: 0.6 },
  taskTopRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  checkBtn: { paddingTop: 2 },
  taskTitle: { color: COLORS.textPrimary, fontSize: 15, fontWeight: '800' },
  taskNote: { color: COLORS.textMuted, fontSize: 12 },
  metaRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8, marginTop: 4 },
  prioPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 99,
    borderWidth: 1,
  },
  prioImportant: { backgroundColor: COLORS.roseBg, borderColor: COLORS.roseBorder },
  prioMedium: { backgroundColor: COLORS.accentSoft, borderColor: COLORS.accentBorder },
  prioLow: { backgroundColor: COLORS.bgCardDark, borderColor: 'rgba(255,255,255,0.08)' },
  prioText: { fontSize: 10, fontWeight: '800' },
  timeBadge: { color: COLORS.textSecondary, fontSize: 11, fontWeight: '700' },
  voiceBadge: { color: COLORS.textMuted, fontSize: 11 },
  taskActions: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: 12,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255,255,255,0.05)',
    paddingTop: 8,
  },
  testCallBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: COLORS.accent,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
    marginRight: 'auto',
  },
  testCallText: { color: '#000', fontSize: 11, fontWeight: '800' },
  iconAction: { flexDirection: 'row', alignItems: 'center', gap: 4, padding: 4 },
  iconActionText: { color: COLORS.textSecondary, fontSize: 12, fontWeight: '600' },
  fab: {
    position: 'absolute',
    right: 16,
    bottom: 16,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: COLORS.accent,
    paddingHorizontal: 18,
    paddingVertical: 13,
    borderRadius: 99,
    elevation: 6,
  },
  fabText: { color: '#000', fontSize: 14, fontWeight: '800' },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.78)',
    justifyContent: 'center',
    padding: 16,
  },
  modalScroll: { flexGrow: 1, justifyContent: 'center' },
  modalCard: {
    backgroundColor: COLORS.bgCard,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: COLORS.borderCard,
    padding: 18,
    gap: 10,
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 4,
  },
  modalTitle: { color: COLORS.textPrimary, fontSize: 17, fontWeight: '800' },
  label: { color: COLORS.textSecondary, fontSize: 12, fontWeight: '700' },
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
  prioRow: { flexDirection: 'row', gap: 8 },
  prioChoice: {
    flex: 1,
    paddingVertical: 9,
    borderRadius: 10,
    backgroundColor: COLORS.bgCardDark,
    borderWidth: 1,
    borderColor: COLORS.borderCard,
    alignItems: 'center',
  },
  prioChoiceActive: { backgroundColor: COLORS.accent, borderColor: COLORS.accent },
  prioChoiceText: { color: COLORS.textMuted, fontSize: 11, fontWeight: '700' },
  twoCol: { flexDirection: 'row', gap: 10 },
  presetRow: { flexDirection: 'row', gap: 6 },
  presetChip: {
    flex: 1,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: COLORS.bgPill,
    borderWidth: 1,
    borderColor: COLORS.borderPill,
    alignItems: 'center',
  },
  presetText: { color: COLORS.accent, fontSize: 11, fontWeight: '700' },
  voiceBox: {
    backgroundColor: COLORS.bgCardDark,
    borderWidth: 1,
    borderColor: COLORS.borderCard,
    borderRadius: 14,
    padding: 12,
    gap: 8,
  },
  voiceHint: { color: COLORS.textMuted, fontSize: 11, lineHeight: 16 },
  voiceBtnRow: { flexDirection: 'row', gap: 8 },
  voiceBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 9,
    borderRadius: 10,
    backgroundColor: COLORS.bgCard,
    borderWidth: 1,
    borderColor: COLORS.borderCard,
  },
  voiceBtnRecording: { backgroundColor: '#b91c1c', borderColor: '#ef4444' },
  voiceBtnText: { color: COLORS.textPrimary, fontSize: 12, fontWeight: '700' },
  saveBtn: {
    backgroundColor: COLORS.accent,
    borderRadius: 12,
    paddingVertical: 13,
    alignItems: 'center',
    marginTop: 6,
  },
  saveBtnText: { color: '#000', fontSize: 14, fontWeight: '800' },
  permList: { gap: 8 },
  permRow: {
    backgroundColor: COLORS.bgCardDark,
    borderWidth: 1,
    borderColor: COLORS.borderCard,
    borderRadius: 10,
    padding: 11,
  },
  permName: { color: COLORS.textPrimary, fontSize: 12, fontWeight: '700' },
  oemBox: {
    backgroundColor: COLORS.amberBg,
    borderWidth: 1,
    borderColor: COLORS.amberBorder,
    borderRadius: 12,
    padding: 10,
    gap: 4,
  },
  oemTitle: { color: COLORS.amber, fontSize: 12, fontWeight: '800' },
  oemText: { color: COLORS.textSecondary, fontSize: 11, lineHeight: 17 },
});

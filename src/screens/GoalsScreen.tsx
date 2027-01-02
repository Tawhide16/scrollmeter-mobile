import React, { useState, useEffect, useMemo } from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  TextInput,
  Modal,
  Alert,
  Platform,
  StyleSheet,
} from 'react-native';
import {
  useAudioRecorder,
  AudioModule,
  RecordingPresets,
  setAudioModeAsync,
  createAudioPlayer,
  AudioPlayer,
} from 'expo-audio';
import DateTimePicker, { DateTimePickerEvent } from '@react-native-community/datetimepicker';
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
  Mic,
  Square,
  FolderOpen,
  Volume2,
  X,
  Play,
  Calendar,
  Clock,
  ArrowUpRight,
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
import { HatchedProgressBar } from '../components/DesignPrimitives';
import { CARD_SHADOW, COLORS } from '../theme/colors';

const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

const SHORT_MONTHS = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];

function getDateFromStrings(dateStr: string, timeStr?: string): Date {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(y || 2026, (m || 1) - 1, d || 1, 9, 0, 0, 0);
  if (timeStr) {
    const [hh, mm] = timeStr.split(':').map(Number);
    if (!isNaN(hh) && !isNaN(mm)) {
      dt.setHours(hh, mm, 0, 0);
    }
  }
  return dt;
}

function getRelativeTimeString(offsetMinutes: number): { dateStr: string; timeStr: string } {
  const dt = new Date(Date.now() + offsetMinutes * 60 * 1000);
  const dateStr = toDateKey(dt);
  const hh = String(dt.getHours()).padStart(2, '0');
  const mm = String(dt.getMinutes()).padStart(2, '0');
  return { dateStr, timeStr: `${hh}:${mm}` };
}

function buildMonthGrid(year: number, monthIndex: number): Array<string | null> {
  const firstDay = new Date(year, monthIndex, 1).getDay();
  const daysInMonth = new Date(year, monthIndex + 1, 0).getDate();
  const cells: Array<string | null> = [];
  for (let i = 0; i < firstDay; i++) cells.push(null);
  for (let d = 1; d <= daysInMonth; d++) {
    const mm = String(monthIndex + 1).padStart(2, '0');
    const dd = String(d).padStart(2, '0');
    cells.push(`${year}-${mm}-${dd}`);
  }
  while (cells.length % 7 !== 0) cells.push(null);
  return cells;
}

interface GoalsScreenProps {
  externalTasks?: GoalTask[];
  onTasksChange?: (next: GoalTask[]) => void;
}

type TaskFilter = 'all' | 'pending' | 'done';

export function GoalsScreen({ externalTasks, onTasksChange }: GoalsScreenProps = {}) {
  const todayStr = toDateKey(new Date());
  const todayDate = getDateFromStrings(todayStr);
  const [selectedDate, setSelectedDate] = useState<string>(todayStr);
  const [viewYear, setViewYear] = useState<number>(todayDate.getFullYear());
  const [viewMonth, setViewMonth] = useState<number>(todayDate.getMonth());
  const [filter, setFilter] = useState<TaskFilter>('all');

  const [internalTasks, setInternalTasks] = useState<GoalTask[]>([]);
  const tasks = externalTasks ?? internalTasks;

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

  // Native Date/Time picker visibility
  const [showDatePicker, setShowDatePicker] = useState(false);
  const [showTimePicker, setShowTimePicker] = useState(false);

  // Audio recording & playback via expo-audio
  const audioRecorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);
  const [isRecording, setIsRecording] = useState(false);
  const [previewPlayer, setPreviewPlayer] = useState<AudioPlayer | null>(null);

  // Permissions & Battery Saver guide modal
  const [permModalVisible, setPermModalVisible] = useState(false);
  const [perms, setPerms] = useState<GoalAlarmPermissions | null>(null);

  useEffect(() => {
    if (!externalTasks) {
      loadGoalTasks().then(setInternalTasks);
    }
    checkGoalAlarmPermissions().then(setPerms);
    return () => {
      previewPlayer?.remove();
    };
  }, []);

  const persistTasks = async (next: GoalTask[]) => {
    if (onTasksChange) {
      onTasksChange(next);
    } else {
      setInternalTasks(next);
      await saveGoalTasks(next);
    }
  };

  const shiftMonth = (delta: number) => {
    const dt = new Date(viewYear, viewMonth + delta, 1);
    setViewYear(dt.getFullYear());
    setViewMonth(dt.getMonth());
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
      const status = await AudioModule.requestRecordingPermissionsAsync();
      if (!status.granted) {
        Alert.alert(
          'Microphone Permission Needed',
          'Please allow microphone access in Settings to record a voice reminder.'
        );
        return;
      }
      await setAudioModeAsync({
        allowsRecording: true,
        playsInSilentMode: true,
      });
      await audioRecorder.prepareToRecordAsync();
      audioRecorder.record();
      setIsRecording(true);
    } catch {
      Alert.alert('Recording Error', 'Could not start audio recording.');
    }
  };

  const handleStopRecording = async () => {
    try {
      await audioRecorder.stop();
      setIsRecording(false);
      const rawUri = audioRecorder.uri;
      if (!rawUri) return;

      const taskId = editingTask?.id || `task_${Date.now()}`;
      const resolvedUri = await copyAudioToAppPrivateStorage(rawUri, taskId, 'm4a');
      if (voiceUri && voiceUri !== resolvedUri) {
        await deletePrivateVoiceFile(voiceUri);
      }
      setVoiceUri(resolvedUri);
      setVoiceLabel('Recorded voice reminder');
    } catch {
      setIsRecording(false);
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

  const handlePreviewVoice = () => {
    if (!voiceUri) return;
    try {
      previewPlayer?.remove();
      const player = createAudioPlayer({ uri: voiceUri });
      setPreviewPlayer(player);
      player.play();
    } catch {
      Alert.alert('Playback Error', 'Unable to play this audio file.');
    }
  };

  const onDatePicked = (event: DateTimePickerEvent, selected?: Date) => {
    if (Platform.OS === 'android') setShowDatePicker(false);
    if (event.type === 'set' && selected) {
      setDateInput(toDateKey(selected));
    }
  };

  const onTimePicked = (event: DateTimePickerEvent, selected?: Date) => {
    if (Platform.OS === 'android') setShowTimePicker(false);
    if (event.type === 'set' && selected) {
      const hh = String(selected.getHours()).padStart(2, '0');
      const mm = String(selected.getMinutes()).padStart(2, '0');
      setTimeInput(`${hh}:${mm}`);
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
        Alert.alert('Time Required', 'Important tasks must have a time for the reminder call.');
        return;
      }
      const trigger = computeGoalTriggerTime(cleanDate, cleanTime);
      if (!trigger) {
        Alert.alert('Invalid Time/Date', 'Please select a valid Date and Time.');
        return;
      }
    }

    const now = Date.now();
    const taskId = editingTask?.id || `goal_${now}`;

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
    const performDelete = async () => {
      await cancelGoalTaskAlarm(task.id);
      await deletePrivateVoiceFile(task.voiceUri);
      await persistTasks(tasks.filter((t) => t.id !== task.id));
    };

    if (Platform.OS === 'web') {
      const confirmed =
        typeof window !== 'undefined' && typeof window.confirm === 'function'
          ? window.confirm(`Delete "${task.title}"?`)
          : true;
      if (confirmed) {
        performDelete();
      }
      return;
    }

    Alert.alert('Delete Task?', `Delete "${task.title}"?`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: performDelete,
      },
    ]);
  };

  const allDayTasks = useMemo(
    () =>
      tasks
        .filter((t) => t.dateStr === selectedDate)
        .sort((a, b) => {
          if (a.completed !== b.completed) return a.completed ? 1 : -1;
          const pOrder: Record<GoalPriority, number> = { important: 0, medium: 1, low: 2 };
          if (pOrder[a.priority] !== pOrder[b.priority]) {
            return pOrder[a.priority] - pOrder[b.priority];
          }
          return (a.timeStr || '99:99').localeCompare(b.timeStr || '99:99');
        }),
    [tasks, selectedDate]
  );

  const pendingCount = allDayTasks.filter((t) => !t.completed).length;
  const doneCount = allDayTasks.filter((t) => t.completed).length;

  const dayTasks = allDayTasks.filter((t) => {
    if (filter === 'pending') return !t.completed;
    if (filter === 'done') return t.completed;
    return true;
  });

  const dayStateMap = useMemo(() => {
    const map: Record<string, 'done' | 'call' | 'pending'> = {};
    for (const t of tasks) {
      const prev = map[t.dateStr];
      if (!t.completed && t.priority === 'important') {
        map[t.dateStr] = 'call';
      } else if (!t.completed && prev !== 'call') {
        map[t.dateStr] = 'pending';
      } else if (!prev) {
        map[t.dateStr] = 'done';
      }
    }
    return map;
  }, [tasks]);

  const monthCells = useMemo(() => buildMonthGrid(viewYear, viewMonth), [viewYear, viewMonth]);
  const progressRatio = allDayTasks.length > 0 ? doneCount / allDayTasks.length : 0;

  return (
    <View style={styles.container}>
      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        {/* Header */}
        <View style={styles.header}>
          <View>
            <Text style={styles.screenTitle}>Goals & Schedule</Text>
            <Text style={styles.screenSub}>
              {MONTH_NAMES[viewMonth]} {viewYear}
            </Text>
          </View>

          <View style={styles.headerRight}>
            <TouchableOpacity
              style={styles.plusCircleBtn}
              onPress={openAddModal}
              activeOpacity={0.85}
              accessibilityLabel="Add new goal task"
            >
              <Plus size={20} color="#FFFFFF" strokeWidth={2.5} />
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.bellCircleBtn}
              onPress={() => {
                checkGoalAlarmPermissions().then(setPerms);
                setPermModalVisible(true);
              }}
              activeOpacity={0.82}
              accessibilityLabel="Call reminder permissions"
            >
              <Bell size={18} color={COLORS.ink} strokeWidth={2.1} />
            </TouchableOpacity>
          </View>
        </View>

        {/* Calendar Card */}
        <View style={styles.calendarCard}>
          <View style={styles.calTopRow}>
            <View style={styles.monthSwitchPill}>
              <TouchableOpacity onPress={() => shiftMonth(-1)} style={styles.monthArrow}>
                <ChevronLeft size={15} color={COLORS.ink} />
              </TouchableOpacity>
              <Text style={styles.monthLabel}>
                {SHORT_MONTHS[viewMonth]} {viewYear}
              </Text>
              <TouchableOpacity onPress={() => shiftMonth(1)} style={styles.monthArrow}>
                <ChevronRight size={15} color={COLORS.ink} />
              </TouchableOpacity>
            </View>

            <View style={styles.filterPills}>
              <TouchableOpacity
                style={[styles.fPill, filter === 'all' && styles.fPillAllActive]}
                onPress={() => setFilter('all')}
              >
                <Text style={styles.fPillText}>All</Text>
                <View style={styles.fCountCircle}>
                  <Text style={styles.fCountText}>{allDayTasks.length}</Text>
                </View>
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.fPill, styles.fPillPending, filter === 'pending' && styles.fPillActiveRing]}
                onPress={() => setFilter('pending')}
              >
                <Text style={styles.fPillText}>Pending</Text>
                <View style={styles.fCountCircle}>
                  <Text style={styles.fCountText}>{pendingCount}</Text>
                </View>
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.fPill, styles.fPillDone, filter === 'done' && styles.fPillActiveRing]}
                onPress={() => setFilter('done')}
              >
                <Text style={styles.fPillTextWhite}>Done</Text>
                <View style={styles.fCountCircle}>
                  <Text style={styles.fCountText}>{doneCount}</Text>
                </View>
              </TouchableOpacity>
            </View>
          </View>

          <View style={styles.weekHeaderRow}>
            {['S', 'M', 'T', 'W', 'T', 'F', 'S'].map((d, i) => (
              <Text key={`${d}_${i}`} style={styles.weekHeaderText}>
                {d}
              </Text>
            ))}
          </View>

          <View style={styles.calGrid}>
            {monthCells.map((dateStr, idx) => {
              if (!dateStr) {
                return <View key={`empty_${idx}`} style={styles.calCell} />;
              }
              const dayNum = parseInt(dateStr.slice(-2), 10);
              const isSelected = dateStr === selectedDate;
              const isToday = dateStr === todayStr;
              const state = dayStateMap[dateStr];

              let bg: string = COLORS.bgPrimary;
              let txtColor: string = COLORS.ink;
              if (isSelected) {
                bg = COLORS.ink;
                txtColor = '#FFFFFF';
              } else if (state === 'call') {
                bg = COLORS.lavender;
                txtColor = '#FFFFFF';
              } else if (state === 'done' || state === 'pending') {
                bg = COLORS.accent;
                txtColor = COLORS.ink;
              }

              return (
                <View key={dateStr} style={styles.calCell}>
                  <TouchableOpacity
                    style={[
                      styles.dayCircle,
                      { backgroundColor: bg },
                      isToday && !isSelected && styles.todayRing,
                    ]}
                    activeOpacity={0.78}
                    onPress={() => setSelectedDate(dateStr)}
                  >
                    <Text style={[styles.dayText, { color: txtColor }]}>{dayNum}</Text>
                  </TouchableOpacity>
                </View>
              );
            })}
          </View>
        </View>

        {/* Task List */}
        {dayTasks.length === 0 ? (
          <View style={styles.emptyCard}>
            <ListTodo size={34} color={COLORS.textDim} />
            <Text style={styles.emptyTitle}>No tasks for {selectedDate}</Text>
            <Text style={styles.emptySub}>
              Tap the + button above to add a goal. Important tasks trigger a voice call reminder.
            </Text>
          </View>
        ) : (
          <View style={styles.taskStack}>
            {dayTasks.map((task) => {
              const isDark = task.priority === 'important';
              const isLime = task.priority === 'medium';
              const cardBg = isDark ? COLORS.ink : isLime ? COLORS.accent : COLORS.lavender;
              const titleColor = isDark || !isLime ? '#FFFFFF' : COLORS.ink;
              const subColor = isDark
                ? 'rgba(255,255,255,0.68)'
                : isLime
                ? 'rgba(25,27,30,0.7)'
                : 'rgba(255,255,255,0.85)';

              return (
                <View
                  key={task.id}
                  style={[
                    styles.taskCard,
                    { backgroundColor: cardBg },
                    task.completed && { opacity: 0.62 },
                  ]}
                >
                  <View style={styles.taskTopRow}>
                    <TouchableOpacity
                      onPress={() => handleToggleComplete(task)}
                      style={styles.checkBtn}
                    >
                      {task.completed ? (
                        <CheckCircle2 size={22} color={isLime ? COLORS.ink : COLORS.accent} />
                      ) : (
                        <Circle size={22} color={subColor} />
                      )}
                    </TouchableOpacity>

                    <View style={{ flex: 1, gap: 3 }}>
                      <Text
                        style={[
                          styles.taskTitle,
                          { color: titleColor },
                          task.completed && { textDecorationLine: 'line-through' },
                        ]}
                      >
                        {task.title}
                      </Text>
                      <Text style={[styles.taskTime, { color: subColor }]}>
                        {task.timeStr ? formatTimeDisplay(task.timeStr) : 'Anytime'}
                        {task.note ? ` · ${task.note}` : ''}
                      </Text>
                    </View>

                    <TouchableOpacity
                      style={styles.arrowCircle}
                      onPress={() => openEditModal(task)}
                      accessibilityLabel="Edit task"
                    >
                      <ArrowUpRight size={17} color={COLORS.ink} strokeWidth={2.2} />
                    </TouchableOpacity>
                  </View>

                  <View style={styles.taskBottomRow}>
                    <View style={styles.taskLeftPills}>
                      {isDark ? (
                        <View style={styles.voicePillLime}>
                          <PhoneCall size={11} color={COLORS.ink} />
                          <Text style={styles.voicePillLimeText}>
                            {task.voiceUri ? 'Custom Voice' : 'Voice Alarm'}
                          </Text>
                        </View>
                      ) : isLime ? (
                        <View style={styles.whiteTagPill}>
                          <Bell size={11} color={COLORS.ink} />
                          <Text style={styles.whiteTagText}>Reminder</Text>
                        </View>
                      ) : (
                        <View style={styles.whiteTagPill}>
                          <ListTodo size={11} color={COLORS.ink} />
                          <Text style={styles.whiteTagText}>Habit</Text>
                        </View>
                      )}

                      {isDark && isGoalCallNativeAvailable() && (
                        <TouchableOpacity
                          style={styles.testCallPill}
                          onPress={() =>
                            testIncomingGoalCall({
                              title: task.title,
                              note: task.note,
                              voiceUri: task.voiceUri,
                            })
                          }
                        >
                          <Play size={10} color="#FFFFFF" />
                          <Text style={styles.testCallText}>Test</Text>
                        </TouchableOpacity>
                      )}
                    </View>

                    <View style={styles.taskRightActions}>
                      <View
                        style={[
                          styles.priorityOutlinePill,
                          {
                            borderColor: isLime
                              ? 'rgba(25,27,30,0.45)'
                              : 'rgba(255,255,255,0.45)',
                          },
                        ]}
                      >
                        <Text style={[styles.priorityOutlineText, { color: titleColor }]}>
                          {isDark ? 'High Priority' : isLime ? 'Important' : 'Low'}
                        </Text>
                      </View>
                      <TouchableOpacity
                        onPress={() => handleDeleteTask(task)}
                        style={styles.deleteIconBtn}
                        accessibilityLabel="Delete task"
                      >
                        <Trash2 size={15} color={subColor} />
                      </TouchableOpacity>
                    </View>
                  </View>
                </View>
              );
            })}
          </View>
        )}

        {/* Daily Progress Strip */}
        <View style={styles.progressCard}>
          <View style={styles.progressLabelCol}>
            <Text style={styles.progressTitle}>Daily Progress</Text>
            <Text style={styles.progressSub}>
              {doneCount} of {allDayTasks.length} completed
            </Text>
          </View>
          <View style={{ flex: 1 }}>
            <HatchedProgressBar progress={progressRatio} height={14} />
          </View>
        </View>
      </ScrollView>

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
                <TouchableOpacity onPress={() => setModalVisible(false)} style={styles.modalCloseBtn}>
                  <X size={18} color={COLORS.ink} />
                </TouchableOpacity>
              </View>

              <Text style={styles.label}>Title *</Text>
              <TextInput
                style={styles.input}
                placeholder="e.g. Practice React Native UI"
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
                      <Text style={[styles.prioChoiceText, active && { color: '#FFFFFF' }]}>
                        {p === 'important' ? 'Important (Call)' : p === 'medium' ? 'Medium' : 'Low'}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>

              <View style={styles.twoCol}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.label}>Date</Text>
                  {Platform.OS === 'web' ? (
                    <TextInput
                      style={[styles.pickerBtn, styles.pickerText]}
                      value={dateInput}
                      onChangeText={setDateInput}
                      placeholder="YYYY-MM-DD"
                      placeholderTextColor={COLORS.textDim}
                    />
                  ) : (
                    <TouchableOpacity
                      style={styles.pickerBtn}
                      onPress={() => setShowDatePicker(true)}
                    >
                      <Calendar size={14} color={COLORS.ink} />
                      <Text style={styles.pickerText}>{dateInput}</Text>
                    </TouchableOpacity>
                  )}
                </View>

                <View style={{ flex: 1 }}>
                  <Text style={styles.label}>
                    Time {priority === 'important' ? '*' : '(Optional)'}
                  </Text>
                  {Platform.OS === 'web' ? (
                    <TextInput
                      style={[styles.pickerBtn, styles.pickerText]}
                      value={timeInput}
                      onChangeText={setTimeInput}
                      placeholder="HH:mm (e.g. 14:30)"
                      placeholderTextColor={COLORS.textDim}
                    />
                  ) : (
                    <TouchableOpacity
                      style={styles.pickerBtn}
                      onPress={() => setShowTimePicker(true)}
                    >
                      <Clock size={14} color={COLORS.ink} />
                      <Text style={styles.pickerText}>
                        {timeInput ? formatTimeDisplay(timeInput) : 'Select time'}
                      </Text>
                    </TouchableOpacity>
                  )}
                </View>
              </View>

              {showDatePicker && Platform.OS !== 'web' && (
                <DateTimePicker
                  value={getDateFromStrings(dateInput, timeInput)}
                  mode="date"
                  display="default"
                  onChange={onDatePicked}
                />
              )}

              {showTimePicker && Platform.OS !== 'web' && (
                <DateTimePicker
                  value={getDateFromStrings(dateInput, timeInput || '09:00')}
                  mode="time"
                  is24Hour={false}
                  display="default"
                  onChange={onTimePicked}
                />
              )}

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

              {priority === 'important' && (
                <View style={styles.voiceBox}>
                  <Text style={styles.label}>Call Voice (App-Private Storage)</Text>
                  <Text style={styles.voiceHint}>
                    {voiceLabel
                      ? `Selected: ${voiceLabel}`
                      : 'No custom voice added. Default offline voice will speak your task title.'}
                  </Text>

                  <View style={styles.voiceBtnRow}>
                    <TouchableOpacity
                      style={[styles.voiceBtn, isRecording && styles.voiceBtnRecording]}
                      onPress={isRecording ? handleStopRecording : handleStartRecording}
                    >
                      {isRecording ? (
                        <Square size={14} color="#fff" />
                      ) : (
                        <Mic size={14} color={COLORS.ink} />
                      )}
                      <Text style={[styles.voiceBtnText, isRecording && { color: '#fff' }]}>
                        {isRecording ? 'Stop Recording' : 'Record Voice'}
                      </Text>
                    </TouchableOpacity>

                    <TouchableOpacity style={styles.voiceBtn} onPress={handlePickAudioFile}>
                      <FolderOpen size={14} color={COLORS.ink} />
                      <Text style={styles.voiceBtnText}>Pick Audio</Text>
                    </TouchableOpacity>
                  </View>

                  {voiceUri && (
                    <View style={styles.voiceBtnRow}>
                      <TouchableOpacity style={styles.voiceBtn} onPress={handlePreviewVoice}>
                        <Volume2 size={14} color={COLORS.ink} />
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
              <TouchableOpacity onPress={() => setPermModalVisible(false)} style={styles.modalCloseBtn}>
                <X size={18} color={COLORS.ink} />
              </TouchableOpacity>
            </View>

            <Text style={styles.voiceHint}>
              For Important calls to ring on your lock screen even when the app is closed, allow:
            </Text>

            <View style={styles.permList}>
              <TouchableOpacity style={styles.permRow} onPress={openGoalNotificationSettings}>
                <Text style={styles.permName}>
                  1. Notifications ({perms?.notificationsGranted ? 'Granted ✓' : 'Tap to Enable'})
                </Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.permRow} onPress={openExactAlarmSettings}>
                <Text style={styles.permName}>
                  2. Exact Alarms ({perms?.exactAlarmGranted ? 'Granted ✓' : 'Tap to Enable'})
                </Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.permRow} onPress={openFullScreenIntentSettings}>
                <Text style={styles.permName}>
                  3. Full-Screen Call ({perms?.fullScreenIntentGranted ? 'Granted ✓' : 'Tap to Enable'})
                </Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.permRow} onPress={openBatteryOptimizationSettings}>
                <Text style={styles.permName}>
                  4. Battery Unrestricted ({perms?.batteryOptimizationIgnored ? 'Granted ✓' : 'Recommended'})
                </Text>
              </TouchableOpacity>
            </View>

            <View style={styles.oemBox}>
              <Text style={styles.oemTitle}>Xiaomi / Oppo / Vivo / Realme Note</Text>
              <Text style={styles.oemText}>
                • Set Battery to "No restrictions".{'\n'}
                • Enable "Autostart" for ScrollMeter in Phone Settings → Apps.{'\n'}
                • Avoid tapping "Force stop" or calls will pause until reopened.
              </Text>
            </View>

            <TouchableOpacity style={styles.saveBtn} onPress={() => setPermModalVisible(false)}>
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
  scrollContent: {
    paddingHorizontal: 18,
    paddingTop: 10,
    gap: 14,
    paddingBottom: 108,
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
    fontSize: 13,
    fontWeight: '600',
    marginTop: 2,
  },
  headerRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  plusCircleBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: COLORS.ink,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bellCircleBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: COLORS.bgCard,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: COLORS.borderSubtle,
    ...CARD_SHADOW,
  },
  calendarCard: {
    backgroundColor: COLORS.bgCard,
    borderRadius: 26,
    padding: 16,
    gap: 12,
    ...CARD_SHADOW,
  },
  calTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    flexWrap: 'wrap',
  },
  monthSwitchPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: COLORS.bgPrimary,
    borderRadius: 99,
    paddingHorizontal: 8,
    paddingVertical: 5,
  },
  monthArrow: { padding: 3 },
  monthLabel: {
    color: COLORS.ink,
    fontSize: 12,
    fontWeight: '800',
  },
  filterPills: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  fPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: COLORS.bgPrimary,
    paddingLeft: 9,
    paddingRight: 4,
    paddingVertical: 4,
    borderRadius: 99,
  },
  fPillAllActive: {
    borderWidth: 1,
    borderColor: COLORS.ink,
  },
  fPillPending: {
    backgroundColor: COLORS.accent,
  },
  fPillDone: {
    backgroundColor: COLORS.lavender,
  },
  fPillActiveRing: {
    borderWidth: 1.5,
    borderColor: COLORS.ink,
  },
  fPillText: {
    color: COLORS.ink,
    fontSize: 11,
    fontWeight: '700',
  },
  fPillTextWhite: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '700',
  },
  fCountCircle: {
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
  },
  fCountText: {
    color: COLORS.ink,
    fontSize: 10,
    fontWeight: '800',
  },
  weekHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-around',
  },
  weekHeaderText: {
    width: '14.28%',
    textAlign: 'center',
    color: COLORS.textMuted,
    fontSize: 11,
    fontWeight: '700',
  },
  calGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  calCell: {
    width: '14.28%',
    alignItems: 'center',
    paddingVertical: 3,
  },
  dayCircle: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
  },
  todayRing: {
    borderWidth: 1.5,
    borderColor: COLORS.ink,
  },
  dayText: {
    fontSize: 12,
    fontWeight: '700',
  },
  emptyCard: {
    backgroundColor: COLORS.bgCard,
    borderRadius: 24,
    paddingVertical: 36,
    paddingHorizontal: 24,
    alignItems: 'center',
    gap: 8,
    ...CARD_SHADOW,
  },
  emptyTitle: {
    color: COLORS.textPrimary,
    fontSize: 15,
    fontWeight: '800',
  },
  emptySub: {
    color: COLORS.textMuted,
    fontSize: 12,
    textAlign: 'center',
    lineHeight: 18,
  },
  taskStack: {
    gap: 12,
  },
  taskCard: {
    borderRadius: 24,
    padding: 16,
    gap: 14,
  },
  taskTopRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
  },
  checkBtn: { paddingTop: 2 },
  taskTitle: {
    fontSize: 16,
    fontWeight: '800',
    letterSpacing: -0.2,
  },
  taskTime: {
    fontSize: 12,
    fontWeight: '600',
  },
  arrowCircle: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  taskBottomRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  taskLeftPills: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  voicePillLime: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: COLORS.accent,
    paddingHorizontal: 11,
    paddingVertical: 5,
    borderRadius: 99,
  },
  voicePillLimeText: {
    color: COLORS.ink,
    fontSize: 11,
    fontWeight: '800',
  },
  whiteTagPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 11,
    paddingVertical: 5,
    borderRadius: 99,
  },
  whiteTagText: {
    color: COLORS.ink,
    fontSize: 11,
    fontWeight: '700',
  },
  testCallPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(255,255,255,0.16)',
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 99,
  },
  testCallText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '700',
  },
  taskRightActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  priorityOutlinePill: {
    borderWidth: 1,
    paddingHorizontal: 11,
    paddingVertical: 4,
    borderRadius: 99,
  },
  priorityOutlineText: {
    fontSize: 11,
    fontWeight: '700',
  },
  deleteIconBtn: { padding: 4 },
  progressCard: {
    backgroundColor: COLORS.bgCard,
    borderRadius: 22,
    padding: 15,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    ...CARD_SHADOW,
  },
  progressLabelCol: {
    minWidth: 100,
  },
  progressTitle: {
    color: COLORS.textPrimary,
    fontSize: 14,
    fontWeight: '800',
  },
  progressSub: {
    color: COLORS.textMuted,
    fontSize: 11,
    fontWeight: '600',
    marginTop: 1,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(25,27,30,0.45)',
    justifyContent: 'center',
    padding: 18,
  },
  modalScroll: { flexGrow: 1, justifyContent: 'center' },
  modalCard: {
    backgroundColor: COLORS.bgCard,
    borderRadius: 26,
    padding: 20,
    gap: 11,
    ...CARD_SHADOW,
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 4,
  },
  modalTitle: { color: COLORS.textPrimary, fontSize: 18, fontWeight: '800' },
  modalCloseBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: COLORS.bgCardDark,
    alignItems: 'center',
    justifyContent: 'center',
  },
  label: { color: COLORS.textSecondary, fontSize: 12, fontWeight: '700' },
  input: {
    backgroundColor: COLORS.bgPrimary,
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 11,
    color: COLORS.textPrimary,
    fontSize: 14,
    borderWidth: 1,
    borderColor: COLORS.borderCard,
  },
  pickerBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: COLORS.bgPrimary,
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 11,
    borderWidth: 1,
    borderColor: COLORS.borderCard,
  },
  pickerText: { color: COLORS.textPrimary, fontSize: 13, fontWeight: '600' },
  prioRow: { flexDirection: 'row', gap: 8 },
  prioChoice: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 12,
    backgroundColor: COLORS.bgPrimary,
    alignItems: 'center',
  },
  prioChoiceActive: { backgroundColor: COLORS.ink },
  prioChoiceText: { color: COLORS.textMuted, fontSize: 11, fontWeight: '700' },
  twoCol: { flexDirection: 'row', gap: 10 },
  presetRow: { flexDirection: 'row', gap: 6 },
  presetChip: {
    flex: 1,
    paddingVertical: 7,
    borderRadius: 10,
    backgroundColor: COLORS.accentSoft,
    alignItems: 'center',
  },
  presetText: { color: COLORS.accentDark, fontSize: 11, fontWeight: '800' },
  voiceBox: {
    backgroundColor: COLORS.bgPrimary,
    borderRadius: 16,
    padding: 12,
    gap: 8,
  },
  voiceHint: { color: COLORS.textMuted, fontSize: 12, lineHeight: 17 },
  voiceBtnRow: { flexDirection: 'row', gap: 8 },
  voiceBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 10,
    borderRadius: 12,
    backgroundColor: COLORS.bgCard,
    borderWidth: 1,
    borderColor: COLORS.borderCard,
  },
  voiceBtnRecording: { backgroundColor: '#DC2626', borderColor: '#DC2626' },
  voiceBtnText: { color: COLORS.textPrimary, fontSize: 12, fontWeight: '700' },
  saveBtn: {
    backgroundColor: COLORS.accent,
    borderRadius: 16,
    paddingVertical: 14,
    alignItems: 'center',
    marginTop: 4,
  },
  saveBtnText: { color: COLORS.ink, fontSize: 14, fontWeight: '800' },
  permList: { gap: 8 },
  permRow: {
    backgroundColor: COLORS.bgPrimary,
    borderRadius: 14,
    padding: 12,
  },
  permName: { color: COLORS.textPrimary, fontSize: 13, fontWeight: '700' },
  oemBox: {
    backgroundColor: COLORS.amberBg,
    borderRadius: 14,
    padding: 12,
    gap: 4,
  },
  oemTitle: { color: COLORS.amber, fontSize: 12, fontWeight: '800' },
  oemText: { color: COLORS.textSecondary, fontSize: 12, lineHeight: 18 },
});

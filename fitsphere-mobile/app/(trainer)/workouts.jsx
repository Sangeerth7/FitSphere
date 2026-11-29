import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Alert as RNAlert,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams } from 'expo-router';
import { Feather } from '@expo/vector-icons';
import PageHeader from '../../components/ui/PageHeader';
import Button from '../../components/ui/Button';
import Badge from '../../components/ui/Badge';
import Alert from '../../components/ui/Alert';
import Modal from '../../components/ui/Modal';
import Field from '../../components/ui/Field';
import EmptyState from '../../components/ui/EmptyState';
import WorkoutSplitSchedule from '../../components/WorkoutSplitSchedule';
import { Colors, Radius, Shadow } from '../../constants/theme';
import api from '../../services/api';
import { fetchAll } from '../../services/lists';
import { errorText, formatDate, titleCase } from '../../utils/response';
import { parseExerciseDay } from '../../utils/workoutSplit';

const SUPPORTED_WORKOUT_GOALS = new Set([
  'weight_loss',
  'lose_weight',
  'fat_loss',
  'muscle_gain',
  'gain_muscle',
  'general_fitness',
  'fitness',
]);

const WEEKDAYS = [
  { day: 1, label: 'Mon', full: 'Monday' },
  { day: 2, label: 'Tue', full: 'Tuesday' },
  { day: 3, label: 'Wed', full: 'Wednesday' },
  { day: 4, label: 'Thu', full: 'Thursday' },
  { day: 5, label: 'Fri', full: 'Friday' },
  { day: 6, label: 'Sat', full: 'Saturday' },
];

const blankExercise = (weekday = 'Monday', dayNumber = 1, focus = 'Chest & Triceps') => ({
  dayNumber,
  weekday,
  focus,
  name: '',
  sets: '3',
  reps: '12',
  rest_seconds: '60',
  notes: '',
});

function missingWorkoutFields(member) {
  if (!member) return [];
  const missing = [];
  if (!member.age) missing.push('Age');
  if (!member.height) missing.push('Height');
  if (!member.weight) missing.push('Weight');
  const gender = (member.gender || '').trim().toLowerCase();
  if (!['m', 'male', 'man', 'f', 'female', 'woman'].includes(gender)) missing.push('Gender');
  const goal = (member.goal || '').trim().toLowerCase().replaceAll('-', '_').replaceAll(' ', '_');
  if (!SUPPORTED_WORKOUT_GOALS.has(goal)) missing.push('Goal (Weight Loss / Muscle Gain / General Fitness)');
  return missing;
}

export default function TrainerWorkouts() {
  const params = useLocalSearchParams();
  const [members, setMembers] = useState([]);
  const [plans, setPlans] = useState([]);
  const [memberId, setMemberId] = useState(params.member ? String(params.member) : '');
  const [engine, setEngine] = useState('rule_based');
  const [expandedId, setExpandedId] = useState(null);
  const [planSearch, setPlanSearch] = useState('');
  const [memberPickerVisible, setMemberPickerVisible] = useState(false);
  const [pickerSearch, setPickerSearch] = useState('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  // Custom create / edit modal state
  const [builderVisible, setBuilderVisible] = useState(false);
  const [editingPlanId, setEditingPlanId] = useState(null);
  const [savingCustom, setSavingCustom] = useState(false);
  const [builderError, setBuilderError] = useState('');
  const [customTitle, setCustomTitle] = useState('');
  const [customDescription, setCustomDescription] = useState('');
  const [customExercises, setCustomExercises] = useState([blankExercise()]);

  const loadData = useCallback(async () => {
    setError('');
    try {
      const [memberRows, planRows] = await Promise.all([
        fetchAll('members/'),
        fetchAll('workouts/'),
      ]);
      setMembers(memberRows || []);
      setPlans(planRows || []);
      if (planRows && planRows.length > 0 && !expandedId) {
        setExpandedId(planRows[0].id);
      }
    } catch (err) {
      setError(errorText(err, 'Workout plans could not be loaded.'));
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [expandedId]);

  useEffect(() => {
    let active = true;
    Promise.all([fetchAll('members/'), fetchAll('workouts/')])
      .then(([memberRows, planRows]) => {
        if (!active) return;
        setMembers(memberRows || []);
        setPlans(planRows || []);
        if (planRows && planRows.length > 0) {
          setExpandedId(planRows[0].id);
        }
      })
      .catch((err) => active && setError(errorText(err, 'Workout plans could not be loaded.')))
      .finally(() => active && setLoading(false));
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (params.member) {
      setMemberId(String(params.member));
    }
  }, [params.member]);

  const onRefresh = () => {
    setRefreshing(true);
    loadData();
  };

  const selectedMember = useMemo(
    () => members.find((m) => String(m.id) === String(memberId)),
    [members, memberId]
  );

  const missingFields = useMemo(
    () => missingWorkoutFields(selectedMember),
    [selectedMember]
  );

  const handleGenerate = async () => {
    if (!memberId) {
      setError('Choose a member first.');
      return;
    }
    if (missingFields.length > 0) {
      setError(`Member profile is missing: ${missingFields.join(', ')}. Use Custom Plan or update the profile first.`);
      return;
    }
    setGenerating(true);
    setError('');
    setMessage('');
    try {
      const { data } = await api.post(
        `members/${memberId}/generate-workout/`,
        { mode: engine },
        { timeout: engine === 'auto' ? 45000 : 15000 }
      );
      const sourceLabel = data?.source === 'ollama' ? 'Ollama AI' : 'Instant Rules';
      setMessage(
        `${data?.plan_name || 'Workout plan'} created with ${data?.exercise_count ?? 0} exercises (${sourceLabel}).`
      );
      if (data?.plan) {
        setPlans((prev) => [data.plan, ...prev.filter((p) => p.id !== data.plan.id)]);
        setExpandedId(data.plan.id);
      } else {
        const refreshedPlans = await fetchAll('workouts/');
        setPlans(refreshedPlans || []);
        if (data?.workout_plan_id) setExpandedId(data.workout_plan_id);
      }
    } catch (err) {
      setError(
        errorText(
          err,
          'Workout generation failed. Check the member profile has age, height, weight, gender, and a supported goal.'
        )
      );
    } finally {
      setGenerating(false);
    }
  };

  const openCreateModal = () => {
    if (!memberId) {
      setError('Choose a member first before creating a custom workout.');
      return;
    }
    setError('');
    setBuilderError('');
    setEditingPlanId(null);
    setCustomTitle(
      selectedMember?.goal
        ? `${titleCase(selectedMember.goal)} Custom Plan`
        : 'Custom Workout Plan'
    );
    setCustomDescription('');
    setCustomExercises([blankExercise()]);
    setBuilderVisible(true);
  };

  const openEditModal = (plan) => {
    setBuilderError('');
    setEditingPlanId(plan.id);
    setMemberId(String(plan.member));
    setCustomTitle(plan.title || '');
    setCustomDescription(plan.description || '');
    setCustomExercises(
      plan.exercises?.length
        ? plan.exercises.map((ex) => {
            const parsed = parseExerciseDay(ex.notes);
            return {
              dayNumber: parsed.dayNumber || 1,
              weekday: parsed.weekday || 'Monday',
              focus: parsed.focus || 'Chest & Triceps',
              name: ex.name || '',
              sets: String(ex.sets ?? 3),
              reps: String(ex.reps ?? 12),
              rest_seconds: String(ex.rest_seconds ?? 60),
              notes: parsed.cue || '',
            };
          })
        : [blankExercise()]
    );
    setBuilderVisible(true);
  };

  const updateExercise = (index, field, value) => {
    setCustomExercises((prev) =>
      prev.map((item, idx) => (idx === index ? { ...item, [field]: value } : item))
    );
  };

  const handleSaveCustom = async () => {
    if (!memberId) {
      setBuilderError('Please select a member.');
      return;
    }
    if (!customTitle.trim()) {
      setBuilderError('Plan title is required.');
      return;
    }
    if (!customDescription.trim()) {
      setBuilderError('Plan description is required.');
      return;
    }
    const cleanExercises = customExercises
      .filter((ex) => ex.name.trim())
      .map((ex) => {
        const dayNum = ex.dayNumber || 1;
        const weekday = (ex.weekday || 'Monday').trim();
        const focus = (ex.focus || 'Full Body').trim();
        const cue = ex.notes.trim();
        const formattedNotes = cue
          ? `Day ${dayNum} (${weekday} - ${focus}): ${cue}`
          : `Day ${dayNum} (${weekday} - ${focus}): Controlled form.`;
        return {
          name: ex.name.trim(),
          sets: Math.max(1, parseInt(ex.sets, 10) || 3),
          reps: Math.max(1, parseInt(ex.reps, 10) || 10),
          rest_seconds: Math.max(0, parseInt(ex.rest_seconds, 10) || 60),
          notes: formattedNotes,
        };
      });

    if (cleanExercises.length === 0) {
      setBuilderError('Add at least one exercise with a name.');
      return;
    }

    setSavingCustom(true);
    setBuilderError('');
    setError('');
    setMessage('');
    try {
      const payload = {
        member: Number(memberId),
        title: customTitle.trim(),
        description: customDescription.trim(),
        exercises: cleanExercises,
      };
      if (editingPlanId) {
        const { data } = await api.patch(`workouts/${editingPlanId}/`, payload);
        setPlans((prev) => prev.map((p) => (p.id === editingPlanId ? data : p)));
        setExpandedId(data.id);
        setMessage(`Updated "${data.title}".`);
      } else {
        const { data } = await api.post('workouts/', payload);
        setPlans((prev) => [data, ...prev]);
        setExpandedId(data.id);
        setMessage(`Created "${data.title}" with ${data.exercises?.length || cleanExercises.length} exercises.`);
      }
      setBuilderVisible(false);
    } catch (err) {
      setBuilderError(errorText(err, 'Could not save workout plan.'));
    } finally {
      setSavingCustom(false);
    }
  };

  const confirmDelete = (plan) => {
    RNAlert.alert(
      'Delete workout plan',
      `Remove "${plan.title}" for ${plan.member_name || 'this member'}?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            try {
              await api.delete(`workouts/${plan.id}/`);
              setPlans((prev) => prev.filter((p) => p.id !== plan.id));
              if (expandedId === plan.id) setExpandedId(null);
              setMessage(`Deleted "${plan.title}".`);
            } catch (err) {
              setError(errorText(err, 'Could not delete workout plan.'));
            }
          },
        },
      ]
    );
  };

  const filteredPickerMembers = useMemo(() => {
    const q = pickerSearch.trim().toLowerCase();
    if (!q) return members;
    return members.filter(
      (m) =>
        (m.username || '').toLowerCase().includes(q) ||
        (m.goal || '').toLowerCase().includes(q)
    );
  }, [members, pickerSearch]);

  const visiblePlans = useMemo(() => {
    const q = planSearch.trim().toLowerCase();
    if (!q) return plans;
    return plans.filter(
      (p) =>
        (p.title || '').toLowerCase().includes(q) ||
        (p.member_name || '').toLowerCase().includes(q)
    );
  }, [plans, planSearch]);

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'left', 'right']}>
      <ScrollView
        contentContainerStyle={styles.container}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            colors={[Colors.primary]}
            tintColor={Colors.primary}
          />
        }
      >
        <PageHeader
          eyebrow="Fitness & AI"
          title="Workout plans"
          description="Generate from member profile in one tap or build a custom exercise routine."
        />

        {/* Creator Card */}
        <View style={[styles.generatorCard, Shadow.card]}>
          <Text style={styles.generatorTitle}>Create Workout Plan</Text>

          {/* Member Picker Trigger */}
          <View style={styles.fieldWrapper}>
            <Text style={styles.fieldLabel}>Select Member</Text>
            <Pressable
              onPress={() => {
                setPickerSearch('');
                setMemberPickerVisible(true);
              }}
              style={({ pressed }) => [styles.pickerTrigger, pressed && styles.pressed]}
            >
              <View style={styles.pickerTriggerContent}>
                <Feather name="user" size={16} color={selectedMember ? Colors.primary : Colors.textFaint} />
                <Text
                  style={[
                    styles.pickerTriggerText,
                    !selectedMember && styles.pickerTriggerPlaceholder,
                  ]}
                  numberOfLines={1}
                >
                  {selectedMember
                    ? `${selectedMember.username || `Member #${selectedMember.id}`}${selectedMember.goal ? ` · ${titleCase(selectedMember.goal)}` : ''}`
                    : 'Choose a member…'}
                </Text>
              </View>
              <Feather name="chevron-down" size={18} color={Colors.textFaint} />
            </Pressable>
          </View>

          {/* Selected Member Profile Snapshot */}
          {selectedMember ? (
            <View style={styles.snapshotBox}>
              <View style={styles.snapshotTags}>
                <Badge variant="green">
                  {selectedMember.goal ? titleCase(selectedMember.goal) : 'No goal'}
                </Badge>
                <Badge variant="sky">
                  {selectedMember.fitness_level ? titleCase(selectedMember.fitness_level) : 'Beginner'}
                </Badge>
                <Badge variant="slate">
                  {selectedMember.age ? `${selectedMember.age}y` : 'Age —'} ·{' '}
                  {selectedMember.height ? `${selectedMember.height}cm` : 'Ht —'} ·{' '}
                  {selectedMember.weight ? `${selectedMember.weight}kg` : 'Wt —'}
                </Badge>
              </View>
              {missingFields.length > 0 ? (
                <Text style={styles.readinessWarn}>
                  Smart Generate needs: {missingFields.join(', ')}. You can still build a Custom Plan below.
                </Text>
              ) : (
                <Text style={styles.readinessOk}>Profile ready for Smart Generate.</Text>
              )}
            </View>
          ) : null}

          {/* Generation Engine Toggle */}
          <View style={styles.fieldWrapper}>
            <Text style={styles.fieldLabel}>Smart Generate Engine</Text>
            <View style={styles.engineRow}>
              <Pressable
                onPress={() => setEngine('rule_based')}
                style={[styles.engineChip, engine === 'rule_based' && styles.engineChipActive]}
              >
                <Feather
                  name="zap"
                  size={13}
                  color={engine === 'rule_based' ? '#fff' : Colors.textSub}
                />
                <Text style={[styles.engineText, engine === 'rule_based' && styles.engineTextActive]}>
                  Instant Rules
                </Text>
              </Pressable>
              <Pressable
                onPress={() => setEngine('auto')}
                style={[styles.engineChip, engine === 'auto' && styles.engineChipActive]}
              >
                <Feather
                  name="cpu"
                  size={13}
                  color={engine === 'auto' ? '#fff' : Colors.textSub}
                />
                <Text style={[styles.engineText, engine === 'auto' && styles.engineTextActive]}>
                  AI (Ollama)
                </Text>
              </Pressable>
            </View>
          </View>

          <View style={styles.actionButtonsRow}>
            <Button
              onPress={handleGenerate}
              loading={generating}
              style={{ flex: 1 }}
            >
              <Feather name="activity" size={16} color="#fff" />
              <Text style={styles.btnText}>
                {engine === 'auto' ? 'AI Generate' : 'Quick Generate'}
              </Text>
            </Button>
            <Button
              variant="secondary"
              onPress={openCreateModal}
              style={{ flex: 1 }}
            >
              <Feather name="plus" size={16} color={Colors.primaryDark} />
              <Text style={styles.secondaryBtnText}>Custom Plan</Text>
            </Button>
          </View>
        </View>

        {message ? <Alert variant="success">{message}</Alert> : null}
        {error ? <Alert variant="error">{error}</Alert> : null}

        {/* Plans List */}
        <View style={styles.plansSection}>
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>All Workout Plans</Text>
            <Badge variant="green">{plans.length} total</Badge>
          </View>

          {plans.length > 2 ? (
            <View style={styles.planSearchBox}>
              <Feather name="search" size={15} color={Colors.textFaint} />
              <TextInput
                value={planSearch}
                onChangeText={setPlanSearch}
                placeholder="Filter plans by member or title..."
                placeholderTextColor={Colors.textFaint}
                style={styles.planSearchInput}
                autoCapitalize="none"
              />
              {planSearch ? (
                <Pressable onPress={() => setPlanSearch('')} hitSlop={8}>
                  <Feather name="x-circle" size={15} color={Colors.textFaint} />
                </Pressable>
              ) : null}
            </View>
          ) : null}

          {visiblePlans.length === 0 && !loading ? (
            <EmptyState
              icon={({ size, color }) => <Feather name="activity" size={size} color={color} />}
              title={planSearch ? 'No matching workout plans' : 'No workout plans yet'}
              description={
                planSearch
                  ? 'Try another member name or plan title.'
                  : 'Select a member above to generate or build a custom workout routine.'
              }
            />
          ) : null}

          {visiblePlans.map((plan) => {
            const isExpanded = expandedId === plan.id;
            const exercises = plan.exercises || [];

            return (
              <View key={plan.id} style={[styles.planCard, Shadow.card]}>
                <Pressable
                  onPress={() => setExpandedId(isExpanded ? null : plan.id)}
                  style={({ pressed }) => [styles.planHeaderPressable, pressed && styles.pressed]}
                >
                  <View style={styles.planHeaderTop}>
                    <View style={styles.planTitleContainer}>
                      <Text style={styles.planTitle}>{plan.title || 'Workout Plan'}</Text>
                      <Text style={styles.planSubtitle}>
                        {plan.member_name || `Member #${plan.member}`} · {formatDate(plan.created_at)}
                      </Text>
                    </View>
                    <Feather
                      name={isExpanded ? 'chevron-up' : 'chevron-down'}
                      size={20}
                      color={Colors.textMuted}
                    />
                  </View>

                  <View style={styles.planMetaRow}>
                    <Badge variant="green">{exercises.length} exercises</Badge>
                    {plan.trainer_name ? (
                      <Text style={styles.trainerLabel}>By {plan.trainer_name}</Text>
                    ) : null}
                  </View>
                </Pressable>

                {isExpanded ? (
                  <View style={styles.expandedContent}>
                    <View style={styles.planActionRow}>
                      <Pressable
                        onPress={() => openEditModal(plan)}
                        style={({ pressed }) => [styles.smallActionBtn, pressed && styles.pressed]}
                      >
                        <Feather name="edit-2" size={13} color={Colors.primaryDark} />
                        <Text style={styles.smallActionText}>Edit</Text>
                      </Pressable>
                      <Pressable
                        onPress={() => confirmDelete(plan)}
                        style={({ pressed }) => [styles.smallDeleteBtn, pressed && styles.pressed]}
                      >
                        <Feather name="trash-2" size={13} color={Colors.rose} />
                        <Text style={styles.smallDeleteText}>Delete</Text>
                      </Pressable>
                    </View>

                    {plan.description ? (
                      <Text style={styles.planDescription}>{plan.description}</Text>
                    ) : null}

                    <Text style={styles.exercisesHeading}>Weekly split schedule</Text>
                    <WorkoutSplitSchedule exercises={exercises} />
                  </View>
                ) : null}
              </View>
            );
          })}
        </View>
      </ScrollView>

      {/* Member Picker Modal */}
      <Modal
        visible={memberPickerVisible}
        title="Choose a Member"
        eyebrow="Member Directory"
        onClose={() => setMemberPickerVisible(false)}
      >
        <View style={styles.modalContent}>
          <View style={styles.modalSearchBox}>
            <Feather name="search" size={16} color={Colors.textFaint} />
            <TextInput
              value={pickerSearch}
              onChangeText={setPickerSearch}
              placeholder="Search by name or goal..."
              placeholderTextColor={Colors.textFaint}
              style={styles.modalSearchInput}
              autoCapitalize="none"
              autoCorrect={false}
            />
          </View>

          <View style={styles.membersListModal}>
            {filteredPickerMembers.length === 0 ? (
              <Text style={styles.noMembersFound}>No members found</Text>
            ) : (
              filteredPickerMembers.map((m) => {
                const isSelected = String(m.id) === String(memberId);
                return (
                  <Pressable
                    key={m.id}
                    onPress={() => {
                      setMemberId(String(m.id));
                      setMemberPickerVisible(false);
                    }}
                    style={({ pressed }) => [
                      styles.memberItemModal,
                      isSelected && styles.memberItemSelected,
                      pressed && styles.pressed,
                    ]}
                  >
                    <View style={styles.memberItemLeft}>
                      <View
                        style={[
                          styles.memberItemAvatar,
                          isSelected && { backgroundColor: Colors.primaryDark },
                        ]}
                      >
                        <Text style={styles.memberItemAvatarText}>
                          {(m.username || 'M').charAt(0).toUpperCase()}
                        </Text>
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text
                          style={[
                            styles.memberItemName,
                            isSelected && { color: Colors.primaryDark, fontWeight: '800' },
                          ]}
                        >
                          {m.username || `Member #${m.id}`}
                        </Text>
                        <Text style={styles.memberItemGoal}>
                          {m.goal ? titleCase(m.goal) : 'No goal set'}
                          {m.fitness_level ? ` · ${titleCase(m.fitness_level)}` : ''}
                        </Text>
                      </View>
                    </View>
                    {isSelected ? (
                      <Feather name="check" size={18} color={Colors.primary} />
                    ) : null}
                  </Pressable>
                );
              })
            )}
          </View>
        </View>
      </Modal>

      {/* Custom Workout Builder Modal */}
      <Modal
        visible={builderVisible}
        title={editingPlanId ? 'Edit Workout Plan' : 'Custom Workout Plan'}
        eyebrow={selectedMember ? `For ${selectedMember.username}` : 'Coach Builder'}
        onClose={() => setBuilderVisible(false)}
      >
        <View style={styles.builderContent}>
          {builderError ? <Alert variant="error">{builderError}</Alert> : null}

          <Field
            label="Plan Title *"
            value={customTitle}
            onChangeText={setCustomTitle}
            placeholder="e.g. 4-Day Hypertrophy Split"
          />

          <Field
            label="Description *"
            value={customDescription}
            onChangeText={setCustomDescription}
            placeholder="Weekly focus, warm-up cues, progression notes..."
            multiline
            numberOfLines={3}
            inputStyle={{ minHeight: 72, textAlignVertical: 'top' }}
          />

          <View style={styles.builderSubHeader}>
            <Text style={styles.builderSubTitle}>Exercises ({customExercises.length})</Text>
            <Pressable
              onPress={() => {
                const last = customExercises[customExercises.length - 1];
                setCustomExercises((prev) => [
                  ...prev,
                  blankExercise(
                    last?.weekday || 'Monday',
                    last?.dayNumber || 1,
                    last?.focus || 'Chest & Triceps'
                  ),
                ]);
              }}
              style={styles.addRowBtn}
            >
              <Feather name="plus" size={14} color={Colors.primaryDark} />
              <Text style={styles.addRowBtnText}>Add exercise</Text>
            </Pressable>
          </View>

          {customExercises.map((ex, idx) => (
            <View key={idx} style={styles.builderItemCard}>
              <View style={styles.builderItemTop}>
                <Text style={styles.builderItemIndex}>Exercise #{idx + 1}</Text>
                {customExercises.length > 1 ? (
                  <Pressable
                    onPress={() =>
                      setCustomExercises((prev) => prev.filter((_, i) => i !== idx))
                    }
                    hitSlop={8}
                  >
                    <Feather name="trash-2" size={15} color={Colors.rose} />
                  </Pressable>
                ) : null}
              </View>

              <View style={styles.fieldWrapper}>
                <Text style={styles.fieldLabel}>Day</Text>
                <View style={styles.weekdayRow}>
                  {WEEKDAYS.map((wd) => {
                    const active = (ex.weekday || 'Monday') === wd.full;
                    return (
                      <Pressable
                        key={wd.full}
                        onPress={() =>
                          setCustomExercises((prev) =>
                            prev.map((item, i) =>
                              i === idx ? { ...item, weekday: wd.full, dayNumber: wd.day } : item
                            )
                          )
                        }
                        style={[styles.weekdayChip, active && styles.weekdayChipActive]}
                      >
                        <Text style={[styles.weekdayChipText, active && styles.weekdayChipTextActive]}>
                          {wd.label}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              </View>

              <Field
                label="Body Part / Split Focus *"
                value={ex.focus}
                onChangeText={(val) => updateExercise(idx, 'focus', val)}
                placeholder="e.g. Chest & Triceps"
              />

              <Field
                label="Exercise Name *"
                value={ex.name}
                onChangeText={(val) => updateExercise(idx, 'name', val)}
                placeholder="e.g. Barbell Bench Press"
              />

              <View style={styles.tripleRow}>
                <Field
                  label="Sets"
                  value={ex.sets}
                  onChangeText={(val) => updateExercise(idx, 'sets', val)}
                  keyboardType="numeric"
                  style={{ flex: 1 }}
                />
                <Field
                  label="Reps"
                  value={ex.reps}
                  onChangeText={(val) => updateExercise(idx, 'reps', val)}
                  keyboardType="numeric"
                  style={{ flex: 1 }}
                />
                <Field
                  label="Rest (s)"
                  value={ex.rest_seconds}
                  onChangeText={(val) => updateExercise(idx, 'rest_seconds', val)}
                  keyboardType="numeric"
                  style={{ flex: 1 }}
                />
              </View>

              <Field
                label="Notes"
                value={ex.notes}
                onChangeText={(val) => updateExercise(idx, 'notes', val)}
                placeholder="Day 1 · tempo / form cue (optional)"
              />
            </View>
          ))}

          <View style={styles.modalActionsRow}>
            <Button
              variant="secondary"
              onPress={() => setBuilderVisible(false)}
              style={{ flex: 1 }}
            >
              Cancel
            </Button>
            <Button
              onPress={handleSaveCustom}
              loading={savingCustom}
              style={{ flex: 1 }}
            >
              {editingPlanId ? 'Update Plan' : 'Save Plan'}
            </Button>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: Colors.bg,
  },
  container: {
    padding: 20,
    paddingBottom: 36,
    gap: 18,
  },
  generatorCard: {
    backgroundColor: Colors.surface,
    borderRadius: Radius.xl,
    borderWidth: 1,
    borderColor: Colors.border,
    padding: 18,
    gap: 14,
  },
  generatorTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: Colors.text,
  },
  fieldWrapper: {
    gap: 6,
  },
  fieldLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: Colors.textSub,
    letterSpacing: 0.1,
  },
  pickerTrigger: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: Colors.surfaceAlt,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: Radius.md,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  pickerTriggerContent: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
    paddingRight: 8,
  },
  pickerTriggerText: {
    fontSize: 14,
    color: Colors.text,
    fontWeight: '600',
  },
  pickerTriggerPlaceholder: {
    color: Colors.textFaint,
    fontWeight: '400',
  },
  snapshotBox: {
    backgroundColor: Colors.surfaceAlt,
    borderRadius: Radius.md,
    borderWidth: 1,
    borderColor: Colors.borderLight,
    padding: 12,
    gap: 8,
  },
  snapshotTags: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  readinessOk: {
    fontSize: 11,
    fontWeight: '700',
    color: Colors.primaryDark,
  },
  readinessWarn: {
    fontSize: 11,
    fontWeight: '600',
    color: Colors.amber,
    lineHeight: 16,
  },
  engineRow: {
    flexDirection: 'row',
    gap: 8,
  },
  engineChip: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 9,
    paddingHorizontal: 12,
    borderRadius: Radius.md,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.surfaceAlt,
  },
  engineChipActive: {
    backgroundColor: Colors.primary,
    borderColor: Colors.primary,
  },
  engineText: {
    fontSize: 12,
    fontWeight: '700',
    color: Colors.textSub,
  },
  engineTextActive: {
    color: '#fff',
  },
  actionButtonsRow: {
    flexDirection: 'row',
    gap: 10,
  },
  btnText: {
    color: '#fff',
    fontWeight: '700',
    fontSize: 13,
  },
  secondaryBtnText: {
    color: Colors.primaryDark,
    fontWeight: '700',
    fontSize: 13,
  },
  plansSection: {
    gap: 12,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 4,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: Colors.text,
  },
  planSearchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: Radius.md,
    paddingHorizontal: 12,
    height: 40,
    gap: 8,
  },
  planSearchInput: {
    flex: 1,
    fontSize: 13,
    color: Colors.text,
    paddingVertical: 0,
  },
  planCard: {
    backgroundColor: Colors.surface,
    borderRadius: Radius.xl,
    borderWidth: 1,
    borderColor: Colors.border,
    overflow: 'hidden',
  },
  planHeaderPressable: {
    padding: 16,
    gap: 10,
  },
  planHeaderTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
  },
  planTitleContainer: {
    flex: 1,
    paddingRight: 8,
    gap: 2,
  },
  planTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: Colors.text,
  },
  planSubtitle: {
    fontSize: 12,
    color: Colors.textMuted,
    marginTop: 2,
  },
  planMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  trainerLabel: {
    fontSize: 11,
    fontWeight: '600',
    color: Colors.textFaint,
  },
  expandedContent: {
    borderTopWidth: 1,
    borderTopColor: Colors.borderLight,
    padding: 16,
    backgroundColor: Colors.surfaceAlt,
    gap: 12,
  },
  planActionRow: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 8,
  },
  smallActionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: Colors.primaryLight,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: Radius.sm,
  },
  smallActionText: {
    fontSize: 12,
    fontWeight: '700',
    color: Colors.primaryDark,
  },
  smallDeleteBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: Colors.roseBg,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: Radius.sm,
  },
  smallDeleteText: {
    fontSize: 12,
    fontWeight: '700',
    color: Colors.rose,
  },
  planDescription: {
    fontSize: 13,
    color: Colors.textSub,
    lineHeight: 20,
  },
  exercisesHeading: {
    fontSize: 12,
    fontWeight: '800',
    color: Colors.primary,
    textTransform: 'uppercase',
    letterSpacing: 1,
    marginTop: 2,
  },
  noExercisesText: {
    fontSize: 13,
    color: Colors.textFaint,
    fontStyle: 'italic',
  },
  exerciseList: {
    gap: 8,
  },
  exerciseItem: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    backgroundColor: Colors.surface,
    borderRadius: Radius.md,
    borderWidth: 1,
    borderColor: Colors.borderLight,
    padding: 12,
    gap: 12,
  },
  exerciseIndexBox: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: Colors.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  exerciseIndexText: {
    fontSize: 11,
    fontWeight: '800',
    color: Colors.primaryDark,
  },
  exerciseDetails: {
    flex: 1,
    gap: 2,
  },
  exerciseName: {
    fontSize: 14,
    fontWeight: '700',
    color: Colors.text,
  },
  exerciseMetrics: {
    fontSize: 12,
    color: Colors.textMuted,
  },
  exerciseNotes: {
    fontSize: 11,
    color: Colors.textFaint,
    marginTop: 3,
    fontStyle: 'italic',
  },
  modalContent: {
    gap: 12,
    paddingBottom: 8,
  },
  modalSearchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.surfaceAlt,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: Radius.md,
    paddingHorizontal: 12,
    height: 42,
    gap: 8,
  },
  modalSearchInput: {
    flex: 1,
    fontSize: 13,
    color: Colors.text,
    paddingVertical: 0,
  },
  membersListModal: {
    gap: 6,
  },
  memberItemModal: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 10,
    paddingHorizontal: 10,
    borderRadius: Radius.md,
  },
  memberItemSelected: {
    backgroundColor: Colors.primaryLight,
  },
  memberItemLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
  },
  memberItemAvatar: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: Colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  memberItemAvatarText: {
    fontSize: 13,
    fontWeight: '800',
    color: '#fff',
  },
  memberItemName: {
    fontSize: 14,
    fontWeight: '700',
    color: Colors.text,
  },
  memberItemGoal: {
    fontSize: 11,
    color: Colors.textMuted,
    marginTop: 1,
  },
  noMembersFound: {
    fontSize: 13,
    color: Colors.textFaint,
    textAlign: 'center',
    paddingVertical: 16,
  },
  builderContent: {
    gap: 14,
    paddingBottom: 24,
  },
  builderSubHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 4,
  },
  builderSubTitle: {
    fontSize: 14,
    fontWeight: '800',
    color: Colors.text,
  },
  addRowBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: Colors.primaryLight,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: Radius.sm,
  },
  addRowBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: Colors.primaryDark,
  },
  builderItemCard: {
    backgroundColor: Colors.surfaceAlt,
    borderRadius: Radius.lg,
    borderWidth: 1,
    borderColor: Colors.border,
    padding: 12,
    gap: 10,
  },
  builderItemTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  builderItemIndex: {
    fontSize: 12,
    fontWeight: '800',
    color: Colors.primaryDark,
  },
  tripleRow: {
    flexDirection: 'row',
    gap: 8,
  },
  weekdayRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  weekdayChip: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: Radius.pill,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.surface,
  },
  weekdayChipActive: {
    backgroundColor: Colors.primary,
    borderColor: Colors.primary,
  },
  weekdayChipText: {
    fontSize: 11,
    fontWeight: '700',
    color: Colors.textSub,
  },
  weekdayChipTextActive: {
    color: '#fff',
  },
  modalActionsRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 4,
  },
  pressed: {
    opacity: 0.75,
  },
});

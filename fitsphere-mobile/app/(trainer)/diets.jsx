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
import { Colors, Radius, Shadow } from '../../constants/theme';
import api from '../../services/api';
import { fetchAll } from '../../services/lists';
import { errorText, formatDate, titleCase } from '../../utils/response';

const GOAL_OPTIONS = [
  { label: 'Weight Loss', value: 'weight_loss' },
  { label: 'Muscle Gain', value: 'muscle_gain' },
  { label: 'Maintenance', value: 'maintenance' },
  { label: 'General Fitness', value: 'general_fitness' },
];

const MEAL_TYPE_OPTIONS = [
  { label: 'Breakfast', value: 'breakfast' },
  { label: 'Mid-Morning', value: 'mid_morning' },
  { label: 'Lunch', value: 'lunch' },
  { label: 'Evening Snack', value: 'evening_snack' },
  { label: 'Dinner', value: 'dinner' },
];

const MEAL_ORDER = ['breakfast', 'mid_morning', 'lunch', 'evening_snack', 'dinner'];

const blankMeal = (meal_type = 'breakfast') => ({
  meal_type,
  food: '',
  quantity: '1 serving',
  notes: '',
});

function missingDietFields(member) {
  if (!member) return [];
  const missing = [];
  if (!member.age) missing.push('Age');
  if (!member.height) missing.push('Height');
  if (!member.weight) missing.push('Weight');
  const gender = (member.gender || '').trim().toLowerCase();
  if (!['m', 'male', 'man', 'f', 'female', 'woman'].includes(gender)) missing.push('Gender');
  return missing;
}

function sortMeals(meals = []) {
  return [...meals].sort((a, b) => {
    const ai = MEAL_ORDER.indexOf(a.meal_type);
    const bi = MEAL_ORDER.indexOf(b.meal_type);
    return (ai === -1 ? 99 : ai) - (bi === -1 ? 99 : bi);
  });
}

export default function TrainerDiets() {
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

  // Custom diet create / edit modal state
  const [builderVisible, setBuilderVisible] = useState(false);
  const [editingPlanId, setEditingPlanId] = useState(null);
  const [savingCustom, setSavingCustom] = useState(false);
  const [builderError, setBuilderError] = useState('');
  const [customName, setCustomName] = useState('');
  const [customGoal, setCustomGoal] = useState('general_fitness');
  const [customCalories, setCustomCalories] = useState('2200');
  const [customDescription, setCustomDescription] = useState('');
  const [customMeals, setCustomMeals] = useState([
    blankMeal('breakfast'),
    blankMeal('lunch'),
    blankMeal('dinner'),
  ]);

  const loadData = useCallback(async () => {
    setError('');
    try {
      const [memberRows, planRows] = await Promise.all([
        fetchAll('members/'),
        fetchAll('diet-plans/'),
      ]);
      setMembers(memberRows || []);
      setPlans(planRows || []);
      if (planRows && planRows.length > 0 && !expandedId) {
        setExpandedId(planRows[0].id);
      }
    } catch (err) {
      setError(errorText(err, 'Diet plans could not be loaded.'));
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [expandedId]);

  useEffect(() => {
    let active = true;
    Promise.all([fetchAll('members/'), fetchAll('diet-plans/')])
      .then(([memberRows, planRows]) => {
        if (!active) return;
        setMembers(memberRows || []);
        setPlans(planRows || []);
        if (planRows && planRows.length > 0) {
          setExpandedId(planRows[0].id);
        }
      })
      .catch((err) => active && setError(errorText(err, 'Diet plans could not be loaded.')))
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
    () => missingDietFields(selectedMember),
    [selectedMember]
  );

  const handleGenerate = async () => {
    if (!memberId) {
      setError('Choose a member first.');
      return;
    }
    if (missingFields.length > 0) {
      setError(`Member profile is missing: ${missingFields.join(', ')}. Use Custom Diet or update the profile first.`);
      return;
    }
    setGenerating(true);
    setError('');
    setMessage('');
    try {
      const { data } = await api.post(
        `members/${memberId}/generate-diet/`,
        { mode: engine },
        { timeout: engine === 'auto' ? 45000 : 15000 }
      );
      const sourceLabel = data?.source === 'ollama' ? 'Ollama AI' : 'Instant Rules';
      setMessage(
        `${data?.plan_name || 'Diet plan'} created for ${data?.member || selectedMember?.username || 'member'} (${sourceLabel}).`
      );
      if (data?.plan) {
        setPlans((prev) => [data.plan, ...prev.filter((p) => p.id !== data.plan.id)]);
        setExpandedId(data.plan.id);
      } else {
        const refreshedPlans = await fetchAll('diet-plans/');
        setPlans(refreshedPlans || []);
        if (data?.diet_plan_id) setExpandedId(data.diet_plan_id);
      }
    } catch (err) {
      setError(
        errorText(
          err,
          'Diet generation failed. The member needs age, height, weight, and gender.'
        )
      );
    } finally {
      setGenerating(false);
    }
  };

  const openCreateModal = () => {
    if (!memberId) {
      setError('Choose a member first before creating a custom diet.');
      return;
    }
    setError('');
    setBuilderError('');
    setEditingPlanId(null);
    const defaultGoal = GOAL_OPTIONS.some((g) => g.value === selectedMember?.goal)
      ? selectedMember.goal
      : 'general_fitness';
    setCustomGoal(defaultGoal);
    setCustomName(`${titleCase(defaultGoal)} Custom Diet`);
    setCustomCalories('2200');
    setCustomDescription('');
    setCustomMeals([blankMeal('breakfast'), blankMeal('lunch'), blankMeal('dinner')]);
    setBuilderVisible(true);
  };

  const openEditModal = (plan) => {
    setBuilderError('');
    setEditingPlanId(plan.id);
    setMemberId(String(plan.member));
    setCustomName(plan.name || '');
    setCustomGoal(plan.goal || 'general_fitness');
    setCustomCalories(plan.calories_target ? String(plan.calories_target) : '');
    setCustomDescription(plan.description || '');
    setCustomMeals(
      plan.meals?.length
        ? sortMeals(plan.meals).map((m) => ({
            meal_type: m.meal_type || 'breakfast',
            food: m.food || '',
            quantity: m.quantity || '',
            notes: m.notes || '',
          }))
        : [blankMeal('breakfast')]
    );
    setBuilderVisible(true);
  };

  const updateMeal = (index, field, value) => {
    setCustomMeals((prev) =>
      prev.map((item, idx) => (idx === index ? { ...item, [field]: value } : item))
    );
  };

  const handleSaveCustom = async () => {
    if (!memberId) {
      setBuilderError('Please select a member.');
      return;
    }
    if (!customName.trim()) {
      setBuilderError('Diet plan name is required.');
      return;
    }
    const cleanMeals = customMeals
      .filter((m) => m.food.trim())
      .map((m) => ({
        meal_type: m.meal_type || 'breakfast',
        food: m.food.trim(),
        quantity: m.quantity.trim() || '1 serving',
        notes: m.notes.trim(),
      }));

    if (cleanMeals.length === 0) {
      setBuilderError('Add at least one meal with a food description.');
      return;
    }

    setSavingCustom(true);
    setBuilderError('');
    setError('');
    setMessage('');
    try {
      const payload = {
        member: Number(memberId),
        name: customName.trim(),
        goal: customGoal || 'general_fitness',
        calories_target: customCalories ? parseInt(customCalories, 10) || null : null,
        description: customDescription.trim(),
        meals: cleanMeals,
      };
      if (editingPlanId) {
        const { data } = await api.patch(`diet-plans/${editingPlanId}/`, payload);
        setPlans((prev) => prev.map((p) => (p.id === editingPlanId ? data : p)));
        setExpandedId(data.id);
        setMessage(`Updated "${data.name}".`);
      } else {
        const { data } = await api.post('diet-plans/', payload);
        setPlans((prev) => [data, ...prev]);
        setExpandedId(data.id);
        setMessage(`Created "${data.name}" with ${data.meals?.length || cleanMeals.length} meals.`);
      }
      setBuilderVisible(false);
    } catch (err) {
      setBuilderError(errorText(err, 'Could not save diet plan.'));
    } finally {
      setSavingCustom(false);
    }
  };

  const confirmDelete = (plan) => {
    RNAlert.alert(
      'Delete diet plan',
      `Remove "${plan.name}" for ${plan.member_name || 'this member'}?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            try {
              await api.delete(`diet-plans/${plan.id}/`);
              setPlans((prev) => prev.filter((p) => p.id !== plan.id));
              if (expandedId === plan.id) setExpandedId(null);
              setMessage(`Deleted "${plan.name}".`);
            } catch (err) {
              setError(errorText(err, 'Could not delete diet plan.'));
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
        (m.goal || '').toLowerCase().includes(q) ||
        (m.diet_preference || '').toLowerCase().includes(q)
    );
  }, [members, pickerSearch]);

  const visiblePlans = useMemo(() => {
    const q = planSearch.trim().toLowerCase();
    if (!q) return plans;
    return plans.filter(
      (p) =>
        (p.name || '').toLowerCase().includes(q) ||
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
          eyebrow="Nutrition & AI"
          title="Diet plans"
          description="Generate a calibrated meal plan in one tap or compose a custom chart."
        />

        {/* Creator Card */}
        <View style={[styles.generatorCard, Shadow.card]}>
          <Text style={styles.generatorTitle}>Create Diet Plan</Text>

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
                    ? `${selectedMember.username || `Member #${selectedMember.id}`}${selectedMember.diet_preference ? ` · ${titleCase(selectedMember.diet_preference)}` : ''}`
                    : 'Choose a member…'}
                </Text>
              </View>
              <Feather name="chevron-down" size={18} color={Colors.textFaint} />
            </Pressable>
          </View>

          {selectedMember ? (
            <View style={styles.snapshotBox}>
              <View style={styles.snapshotTags}>
                <Badge variant="amber">
                  {selectedMember.diet_preference ? titleCase(selectedMember.diet_preference) : 'Non-Veg'}
                </Badge>
                <Badge variant="green">
                  {selectedMember.goal ? titleCase(selectedMember.goal) : 'General Fitness'}
                </Badge>
                <Badge variant="slate">
                  {selectedMember.age ? `${selectedMember.age}y` : 'Age —'} ·{' '}
                  {selectedMember.height ? `${selectedMember.height}cm` : 'Ht —'} ·{' '}
                  {selectedMember.weight ? `${selectedMember.weight}kg` : 'Wt —'}
                </Badge>
              </View>
              {selectedMember.dietary_restrictions ? (
                <Text style={styles.restrictionNote}>
                  Restrictions: {selectedMember.dietary_restrictions}
                </Text>
              ) : null}
              {missingFields.length > 0 ? (
                <Text style={styles.readinessWarn}>
                  Smart Generate needs: {missingFields.join(', ')}. You can still build a Custom Diet below.
                </Text>
              ) : (
                <Text style={styles.readinessOk}>Profile ready for Smart Generate.</Text>
              )}
            </View>
          ) : null}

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
              <Feather name="zap" size={16} color="#fff" />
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
              <Text style={styles.secondaryBtnText}>Custom Diet</Text>
            </Button>
          </View>
        </View>

        {message ? <Alert variant="success">{message}</Alert> : null}
        {error ? <Alert variant="error">{error}</Alert> : null}

        {/* Plans List */}
        <View style={styles.plansSection}>
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>All Diet Plans</Text>
            <Badge variant="amber">{plans.length} total</Badge>
          </View>

          {plans.length > 2 ? (
            <View style={styles.planSearchBox}>
              <Feather name="search" size={15} color={Colors.textFaint} />
              <TextInput
                value={planSearch}
                onChangeText={setPlanSearch}
                placeholder="Filter diet plans by member or name..."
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
              icon={({ size, color }) => <Feather name="zap" size={size} color={color} />}
              title={planSearch ? 'No matching diet plans' : 'No diet plans yet'}
              description={
                planSearch
                  ? 'Try another member name or diet plan.'
                  : 'Select a member above to generate or compose a personalized meal plan.'
              }
            />
          ) : null}

          {visiblePlans.map((plan) => {
            const isExpanded = expandedId === plan.id;
            const meals = sortMeals(plan.meals || []);

            return (
              <View key={plan.id} style={[styles.planCard, Shadow.card]}>
                <Pressable
                  onPress={() => setExpandedId(isExpanded ? null : plan.id)}
                  style={({ pressed }) => [styles.planHeaderPressable, pressed && styles.pressed]}
                >
                  <View style={styles.planHeaderTop}>
                    <View style={styles.planTitleContainer}>
                      <Text style={styles.planTitle}>{plan.name || 'Diet Plan'}</Text>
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
                    {plan.goal ? <Badge variant="amber">{titleCase(plan.goal)}</Badge> : null}
                    {plan.calories_target ? (
                      <Text style={styles.caloriesText}>{plan.calories_target} kcal</Text>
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

                    <Text style={styles.mealsHeading}>Daily meals schedule</Text>

                    {meals.length === 0 ? (
                      <Text style={styles.noMealsText}>No meals specified in this diet plan.</Text>
                    ) : (
                      <View style={styles.mealList}>
                        {meals.map((meal, idx) => (
                          <View key={meal.id || idx} style={styles.mealItem}>
                            <View style={styles.mealHeader}>
                              <Badge variant="green">{titleCase(meal.meal_type)}</Badge>
                            </View>
                            <Text style={styles.mealFood}>{meal.food}</Text>
                            <Text style={styles.mealDetails}>
                              {meal.quantity}
                              {meal.notes ? ` · ${meal.notes}` : ''}
                            </Text>
                          </View>
                        ))}
                      </View>
                    )}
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
              placeholder="Search by name, diet preference..."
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
                          {m.diet_preference ? titleCase(m.diet_preference) : 'Standard Diet'}
                          {m.goal ? ` · ${titleCase(m.goal)}` : ''}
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

      {/* Custom Diet Builder Modal */}
      <Modal
        visible={builderVisible}
        title={editingPlanId ? 'Edit Diet Plan' : 'Custom Diet Plan'}
        eyebrow={selectedMember ? `For ${selectedMember.username}` : 'Nutrition Builder'}
        onClose={() => setBuilderVisible(false)}
      >
        <View style={styles.builderContent}>
          {builderError ? <Alert variant="error">{builderError}</Alert> : null}

          <Field
            label="Plan Name *"
            value={customName}
            onChangeText={setCustomName}
            placeholder="e.g. Lean Bulk 2400 kcal"
          />

          <View style={styles.fieldWrapper}>
            <Text style={styles.fieldLabel}>Goal</Text>
            <View style={styles.chipRow}>
              {GOAL_OPTIONS.map((opt) => (
                <Pressable
                  key={opt.value}
                  onPress={() => setCustomGoal(opt.value)}
                  style={[styles.chip, customGoal === opt.value && styles.chipActive]}
                >
                  <Text style={[styles.chipText, customGoal === opt.value && styles.chipTextActive]}>
                    {opt.label}
                  </Text>
                </Pressable>
              ))}
            </View>
          </View>

          <Field
            label="Daily Calorie Target (kcal)"
            value={customCalories}
            onChangeText={setCustomCalories}
            keyboardType="numeric"
            placeholder="e.g. 2200"
          />

          <Field
            label="Description"
            value={customDescription}
            onChangeText={setCustomDescription}
            placeholder="Macro notes, hydration reminders..."
            multiline
            numberOfLines={2}
            inputStyle={{ minHeight: 60, textAlignVertical: 'top' }}
          />

          <View style={styles.builderSubHeader}>
            <Text style={styles.builderSubTitle}>Meals ({customMeals.length})</Text>
            <Pressable
              onPress={() => setCustomMeals((prev) => [...prev, blankMeal('evening_snack')])}
              style={styles.addRowBtn}
            >
              <Feather name="plus" size={14} color={Colors.primaryDark} />
              <Text style={styles.addRowBtnText}>Add meal</Text>
            </Pressable>
          </View>

          {customMeals.map((meal, idx) => (
            <View key={idx} style={styles.builderItemCard}>
              <View style={styles.builderItemTop}>
                <Text style={styles.builderItemIndex}>Meal #{idx + 1}</Text>
                {customMeals.length > 1 ? (
                  <Pressable
                    onPress={() => setCustomMeals((prev) => prev.filter((_, i) => i !== idx))}
                    hitSlop={8}
                  >
                    <Feather name="trash-2" size={15} color={Colors.rose} />
                  </Pressable>
                ) : null}
              </View>

              <View style={styles.chipRow}>
                {MEAL_TYPE_OPTIONS.map((opt) => (
                  <Pressable
                    key={opt.value}
                    onPress={() => updateMeal(idx, 'meal_type', opt.value)}
                    style={[
                      styles.smallChip,
                      meal.meal_type === opt.value && styles.chipActive,
                    ]}
                  >
                    <Text
                      style={[
                        styles.smallChipText,
                        meal.meal_type === opt.value && styles.chipTextActive,
                      ]}
                    >
                      {opt.label}
                    </Text>
                  </Pressable>
                ))}
              </View>

              <Field
                label="Food *"
                value={meal.food}
                onChangeText={(val) => updateMeal(idx, 'food', val)}
                placeholder="e.g. Oats with milk and banana"
              />

              <View style={styles.doubleRow}>
                <Field
                  label="Quantity"
                  value={meal.quantity}
                  onChangeText={(val) => updateMeal(idx, 'quantity', val)}
                  placeholder="1 bowl / 150g"
                  style={{ flex: 1 }}
                />
                <Field
                  label="Notes"
                  value={meal.notes}
                  onChangeText={(val) => updateMeal(idx, 'notes', val)}
                  placeholder="Optional"
                  style={{ flex: 1 }}
                />
              </View>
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
              {editingPlanId ? 'Update Diet' : 'Save Diet'}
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
  restrictionNote: {
    fontSize: 11,
    color: Colors.textMuted,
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
    gap: 10,
  },
  caloriesText: {
    fontSize: 12,
    fontWeight: '700',
    color: Colors.amber,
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
  mealsHeading: {
    fontSize: 12,
    fontWeight: '800',
    color: Colors.primary,
    textTransform: 'uppercase',
    letterSpacing: 1,
    marginTop: 2,
  },
  noMealsText: {
    fontSize: 13,
    color: Colors.textFaint,
    fontStyle: 'italic',
  },
  mealList: {
    gap: 8,
  },
  mealItem: {
    backgroundColor: Colors.surface,
    borderRadius: Radius.md,
    borderWidth: 1,
    borderColor: Colors.borderLight,
    padding: 12,
    gap: 4,
  },
  mealHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 2,
  },
  mealFood: {
    fontSize: 14,
    fontWeight: '700',
    color: Colors.text,
  },
  mealDetails: {
    fontSize: 12,
    color: Colors.textMuted,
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
    backgroundColor: Colors.amber,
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
  chipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  chip: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: Radius.pill,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.surface,
  },
  smallChip: {
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: Radius.pill,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.surface,
  },
  chipActive: {
    backgroundColor: Colors.primary,
    borderColor: Colors.primary,
  },
  chipText: {
    fontSize: 12,
    fontWeight: '600',
    color: Colors.textSub,
  },
  smallChipText: {
    fontSize: 11,
    fontWeight: '600',
    color: Colors.textSub,
  },
  chipTextActive: {
    color: '#fff',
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
  doubleRow: {
    flexDirection: 'row',
    gap: 8,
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

import { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert as RNAlert,
  FlatList,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Feather } from '@expo/vector-icons';
import { Colors, Radius, Shadow } from '../../constants/theme';
import Badge from '../../components/ui/Badge';
import Button from '../../components/ui/Button';
import Modal from '../../components/ui/Modal';
import PageHeader from '../../components/ui/PageHeader';
import EmptyState from '../../components/ui/EmptyState';
import Alert from '../../components/ui/Alert';
import { fetchAll } from '../../services/lists';
import api from '../../services/api';
import { errorText, formatDate, titleCase } from '../../utils/response';

const MEAL_ORDER = ['breakfast', 'mid_morning', 'lunch', 'evening_snack', 'dinner'];

function sortMeals(meals = []) {
  return [...meals].sort((a, b) => {
    const ai = MEAL_ORDER.indexOf(a.meal_type);
    const bi = MEAL_ORDER.indexOf(b.meal_type);
    return (ai === -1 ? 99 : ai) - (bi === -1 ? 99 : bi);
  });
}

export default function DietsScreen() {
  const router = useRouter();
  const [data, setData] = useState([]);
  const [members, setMembers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [expandedIds, setExpandedIds] = useState({});

  // Generate modal
  const [modalVisible, setModalVisible] = useState(false);
  const [memberId, setMemberId] = useState('');
  const [engine, setEngine] = useState('rule_based');
  const [generating, setGenerating] = useState(false);
  const [formError, setFormError] = useState('');

  const loadAll = useCallback(async () => {
    try {
      const [rows, memRows] = await Promise.all([
        fetchAll('diet-plans/'),
        fetchAll('members/'),
      ]);
      setData(rows);
      setMembers(memRows);
      setError('');
    } catch (err) {
      setError(errorText(err, 'Failed to fetch diet plans.'));
    }
  }, []);

  useEffect(() => {
    let active = true;
    loadAll().finally(() => {
      if (active) setLoading(false);
    });
    return () => {
      active = false;
    };
  }, [loadAll]);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await loadAll();
    setRefreshing(false);
  }, [loadAll]);

  const toggleExpand = (id) => {
    setExpandedIds((prev) => ({
      ...prev,
      [id]: !prev[id],
    }));
  };

  const getMealVariant = (mealType) => {
    switch (mealType?.toLowerCase()) {
      case 'breakfast':
        return 'amber';
      case 'mid_morning':
        return 'sky';
      case 'lunch':
        return 'green';
      case 'evening_snack':
        return 'rose';
      case 'dinner':
        return 'violet';
      default:
        return 'slate';
    }
  };

  const openGenerateModal = () => {
    setFormError('');
    setMemberId(members[0] ? String(members[0].id) : '');
    setEngine('rule_based');
    setModalVisible(true);
  };

  const handleGenerate = async () => {
    setFormError('');
    if (!memberId) {
      setFormError('Select a member first.');
      return;
    }
    setGenerating(true);
    setError('');
    setMessage('');
    try {
      const { data: res } = await api.post(
        `members/${memberId}/generate-diet/`,
        { mode: engine },
        { timeout: engine === 'auto' ? 45000 : 15000 }
      );
      if (res?.plan) {
        setData((prev) => [res.plan, ...prev.filter((p) => p.id !== res.plan.id)]);
        setExpandedIds((prev) => ({ ...prev, [res.plan.id]: true }));
      } else {
        await loadAll();
      }
      setMessage(`Generated "${res?.plan_name || 'Diet Plan'}" for ${res?.member || 'member'}.`);
      setModalVisible(false);
    } catch (err) {
      setFormError(
        errorText(err, 'Diet generation failed. Ensure member has age, height, weight, and gender.')
      );
    } finally {
      setGenerating(false);
    }
  };

  const confirmDelete = (plan) => {
    RNAlert.alert('Delete diet plan', `Delete "${plan.name}"?`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          try {
            await api.delete(`diet-plans/${plan.id}/`);
            setData((prev) => prev.filter((p) => p.id !== plan.id));
            setMessage(`Deleted "${plan.name}".`);
          } catch (err) {
            setError(errorText(err, 'Could not delete diet plan.'));
          }
        },
      },
    ]);
  };

  const renderDietCard = ({ item }) => {
    const isExpanded = Boolean(expandedIds[item.id]);
    const meals = sortMeals(item.meals || []);

    return (
      <View style={[styles.card, Shadow.card]}>
        <Pressable
          onPress={() => toggleExpand(item.id)}
          style={({ pressed }) => [
            styles.cardHeaderPressable,
            pressed && styles.pressedState,
          ]}
        >
          <View style={styles.headerTop}>
            <View style={styles.titleInfo}>
              <Text style={styles.dietName}>{item.name}</Text>
              <View style={styles.memberRow}>
                <Feather name="user" size={13} color={Colors.primary} />
                <Text style={styles.memberName}>
                  {item.member_name || `Member #${item.member}`}
                </Text>
              </View>
            </View>

            <View style={styles.expandIconBox}>
              <Feather
                name={isExpanded ? 'chevron-up' : 'chevron-down'}
                size={20}
                color={Colors.textMuted}
              />
            </View>
          </View>

          <View style={styles.metaRow}>
            <View style={styles.badgeGroup}>
              {item.goal ? <Badge variant="amber">{titleCase(item.goal)}</Badge> : null}
              {item.calories_target ? (
                <Badge variant="green">{`${item.calories_target} kcal`}</Badge>
              ) : null}
            </View>
            <View style={styles.dateTag}>
              <Feather name="calendar" size={12} color={Colors.textFaint} />
              <Text style={styles.dateText}>{formatDate(item.created_at)}</Text>
            </View>
          </View>

          {item.description ? (
            <Text style={styles.descriptionText} numberOfLines={isExpanded ? undefined : 2}>
              {item.description}
            </Text>
          ) : null}
        </Pressable>

        {isExpanded && (
          <View style={styles.expandedSection}>
            <View style={styles.sectionDivider} />
            <View style={styles.expandedActionRow}>
              <Text style={styles.mealListHeader}>
                Daily Meals Breakdown ({meals.length})
              </Text>
              <Pressable
                onPress={() => confirmDelete(item)}
                style={({ pressed }) => [styles.deleteBtn, pressed && { opacity: 0.7 }]}
              >
                <Feather name="trash-2" size={13} color={Colors.rose} />
                <Text style={styles.deleteText}>Delete</Text>
              </Pressable>
            </View>

            {meals.length > 0 ? (
              <View style={styles.mealList}>
                {meals.map((meal, index) => (
                  <View key={meal.id || index} style={styles.mealItem}>
                    <View style={styles.mealTop}>
                      <Badge variant={getMealVariant(meal.meal_type)}>
                        {titleCase(meal.meal_type || 'Meal')}
                      </Badge>
                      {meal.quantity ? (
                        <Text style={styles.quantityText}>{meal.quantity}</Text>
                      ) : null}
                    </View>
                    <Text style={styles.foodText}>{meal.food}</Text>
                    {meal.notes ? <Text style={styles.notesText}>Note: {meal.notes}</Text> : null}
                  </View>
                ))}
              </View>
            ) : (
              <Text style={styles.emptyMealsText}>
                No specific meals configured for this diet program yet.
              </Text>
            )}
          </View>
        )}
      </View>
    );
  };

  return (
    <SafeAreaView edges={['top']} style={styles.safeArea}>
      <View style={styles.headerWrapper}>
        <Pressable
          onPress={() => router.back()}
          style={({ pressed }) => [styles.backBtn, pressed && { opacity: 0.7 }]}
          hitSlop={8}
        >
          <Feather name="arrow-left" size={18} color={Colors.textSub} />
          <Text style={styles.backBtnText}>Back</Text>
        </Pressable>

        <View style={styles.headerRow}>
          <View style={{ flex: 1 }}>
            <PageHeader
              eyebrow="Nutrition & Meals"
              title="Diet Plans"
              description="Generate calibrated calorie and meal charts for members."
            />
          </View>
          <Pressable
            onPress={openGenerateModal}
            style={({ pressed }) => [styles.addFab, pressed && { opacity: 0.75 }]}
          >
            <Feather name="plus" size={16} color="#fff" />
            <Text style={styles.addFabText}>Generate</Text>
          </Pressable>
        </View>
      </View>

      {message ? (
        <View style={styles.alertContainer}>
          <Alert variant="success">{message}</Alert>
        </View>
      ) : null}
      {error ? (
        <View style={styles.alertContainer}>
          <Alert variant="error">{error}</Alert>
        </View>
      ) : null}

      {loading && !refreshing ? (
        <View style={styles.centerContainer}>
          <ActivityIndicator size="large" color={Colors.primary} />
          <Text style={styles.loadingText}>Loading diet plans...</Text>
        </View>
      ) : (
        <FlatList
          data={data}
          keyExtractor={(item) => String(item.id)}
          renderItem={renderDietCard}
          contentContainerStyle={styles.listContent}
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={onRefresh}
              tintColor={Colors.primary}
              colors={[Colors.primary]}
            />
          }
          ListEmptyComponent={
            <EmptyState
              icon={(props) => <Feather name="pie-chart" {...props} />}
              title="No diet plans"
              description="Tap + Generate above to create a personalized meal plan for a member."
            />
          }
        />
      )}

      <Modal
        visible={modalVisible}
        title="Generate Diet Plan"
        eyebrow="Nutrition Engine"
        onClose={() => setModalVisible(false)}
      >
        <View style={styles.modalBody}>
          {formError ? <Alert variant="error">{formError}</Alert> : null}

          <View style={styles.fieldBlock}>
            <Text style={styles.fieldLabel}>Select Member *</Text>
            <View style={styles.chipRow}>
              {members.map((m) => (
                <Pressable
                  key={m.id}
                  onPress={() => setMemberId(String(m.id))}
                  style={[
                    styles.chip,
                    String(memberId) === String(m.id) && styles.chipActive,
                  ]}
                >
                  <Text
                    style={[
                      styles.chipText,
                      String(memberId) === String(m.id) && styles.chipTextActive,
                    ]}
                  >
                    {m.username || `Member #${m.id}`}
                    {m.diet_preference ? ` · ${titleCase(m.diet_preference)}` : ''}
                  </Text>
                </Pressable>
              ))}
            </View>
          </View>

          <View style={styles.fieldBlock}>
            <Text style={styles.fieldLabel}>Engine</Text>
            <View style={styles.engineRow}>
              <Pressable
                onPress={() => setEngine('rule_based')}
                style={[styles.engineChip, engine === 'rule_based' && styles.engineChipActive]}
              >
                <Text
                  style={[styles.engineText, engine === 'rule_based' && styles.engineTextActive]}
                >
                  Instant Rules
                </Text>
              </Pressable>
              <Pressable
                onPress={() => setEngine('auto')}
                style={[styles.engineChip, engine === 'auto' && styles.engineChipActive]}
              >
                <Text style={[styles.engineText, engine === 'auto' && styles.engineTextActive]}>
                  AI (Ollama)
                </Text>
              </Pressable>
            </View>
          </View>

          <View style={styles.modalActions}>
            <Button variant="secondary" onPress={() => setModalVisible(false)} style={{ flex: 1 }}>
              Cancel
            </Button>
            <Button onPress={handleGenerate} loading={generating} style={{ flex: 1 }}>
              Generate Diet
            </Button>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: Colors.bg },
  headerWrapper: { paddingHorizontal: 18, paddingTop: 16, paddingBottom: 8 },
  backBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 10,
    alignSelf: 'flex-start',
  },
  backBtnText: { fontSize: 14, fontWeight: '600', color: Colors.textSub },
  headerRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  addFab: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: Colors.primary,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: Radius.lg,
    marginTop: 6,
  },
  addFabText: { color: '#fff', fontWeight: '700', fontSize: 13 },
  alertContainer: { paddingHorizontal: 18, marginBottom: 8 },
  listContent: { paddingHorizontal: 18, paddingTop: 8, paddingBottom: 36 },
  card: {
    backgroundColor: Colors.surface,
    borderRadius: Radius.lg,
    borderWidth: 1,
    borderColor: Colors.border,
    marginBottom: 14,
    overflow: 'hidden',
  },
  cardHeaderPressable: { padding: 16 },
  pressedState: { backgroundColor: Colors.surfaceAlt },
  headerTop: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  titleInfo: { flex: 1, marginRight: 10 },
  dietName: { fontSize: 17, fontWeight: '800', color: Colors.text, letterSpacing: -0.3 },
  memberRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 4 },
  memberName: { fontSize: 13, color: Colors.textSub, fontWeight: '600' },
  expandIconBox: {
    width: 32,
    height: 32,
    borderRadius: Radius.md,
    backgroundColor: Colors.surfaceAlt,
    alignItems: 'center',
    justifyContent: 'center',
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 8,
    flexWrap: 'wrap',
    gap: 8,
  },
  badgeGroup: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  dateTag: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  dateText: { fontSize: 12, color: Colors.textMuted },
  descriptionText: { fontSize: 13, color: Colors.textMuted, lineHeight: 19, marginTop: 10 },
  expandedSection: { paddingHorizontal: 16, paddingBottom: 16 },
  sectionDivider: { height: 1, backgroundColor: Colors.borderLight, marginBottom: 12 },
  expandedActionRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 },
  mealListHeader: {
    fontSize: 12,
    fontWeight: '700',
    color: Colors.textSub,
    letterSpacing: 0.5,
    textTransform: 'uppercase',
  },
  deleteBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: Colors.roseBg,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: Radius.sm,
  },
  deleteText: { fontSize: 12, fontWeight: '700', color: Colors.rose },
  mealList: { gap: 10 },
  mealItem: {
    backgroundColor: Colors.surfaceAlt,
    borderRadius: Radius.md,
    padding: 12,
    borderWidth: 1,
    borderColor: Colors.borderLight,
  },
  mealTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 },
  quantityText: { fontSize: 12, fontWeight: '600', color: Colors.primaryDark },
  foodText: { fontSize: 14, fontWeight: '700', color: Colors.text },
  notesText: { fontSize: 11, color: Colors.textMuted, fontStyle: 'italic', marginTop: 4 },
  emptyMealsText: { fontSize: 13, color: Colors.textFaint, fontStyle: 'italic' },
  centerContainer: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 32 },
  loadingText: { marginTop: 12, fontSize: 13, color: Colors.textMuted },
  modalBody: { gap: 14, paddingBottom: 24 },
  fieldBlock: { gap: 6 },
  fieldLabel: { fontSize: 12, fontWeight: '700', color: Colors.textSub },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: Radius.pill,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.surfaceAlt,
  },
  chipActive: { backgroundColor: Colors.primary, borderColor: Colors.primary },
  chipText: { fontSize: 12, fontWeight: '700', color: Colors.textSub },
  chipTextActive: { color: '#fff' },
  engineRow: { flexDirection: 'row', gap: 8 },
  engineChip: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 10,
    borderRadius: Radius.md,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.surfaceAlt,
  },
  engineChipActive: { backgroundColor: Colors.primary, borderColor: Colors.primary },
  engineText: { fontSize: 12, fontWeight: '700', color: Colors.textSub },
  engineTextActive: { color: '#fff' },
  modalActions: { flexDirection: 'row', gap: 10 },
});

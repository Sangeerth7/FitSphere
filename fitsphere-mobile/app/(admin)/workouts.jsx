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
import WorkoutSplitSchedule from '../../components/WorkoutSplitSchedule';
import { fetchAll } from '../../services/lists';
import api from '../../services/api';
import { errorText, formatDate, titleCase } from '../../utils/response';

export default function WorkoutsScreen() {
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
        fetchAll('workouts/'),
        fetchAll('members/'),
      ]);
      setData(rows);
      setMembers(memRows);
      setError('');
    } catch (err) {
      setError(errorText(err, 'Failed to fetch workout routines.'));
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
        `members/${memberId}/generate-workout/`,
        { mode: engine },
        { timeout: engine === 'auto' ? 45000 : 15000 }
      );
      if (res?.plan) {
        setData((prev) => [res.plan, ...prev.filter((p) => p.id !== res.plan.id)]);
        setExpandedIds((prev) => ({ ...prev, [res.plan.id]: true }));
      } else {
        await loadAll();
      }
      setMessage(`Generated "${res?.plan_name || 'Workout Plan'}" for ${res?.member || 'member'}.`);
      setModalVisible(false);
    } catch (err) {
      setFormError(
        errorText(
          err,
          'Workout generation failed. Ensure member has age, height, weight, gender, and goal.'
        )
      );
    } finally {
      setGenerating(false);
    }
  };

  const confirmDelete = (plan) => {
    RNAlert.alert('Delete workout plan', `Delete "${plan.title}"?`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          try {
            await api.delete(`workouts/${plan.id}/`);
            setData((prev) => prev.filter((p) => p.id !== plan.id));
            setMessage(`Deleted "${plan.title}".`);
          } catch (err) {
            setError(errorText(err, 'Could not delete workout plan.'));
          }
        },
      },
    ]);
  };

  const renderWorkoutCard = ({ item }) => {
    const isExpanded = Boolean(expandedIds[item.id]);
    const exerciseCount = item.exercises?.length || 0;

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
              <Text style={styles.workoutTitle}>{item.title}</Text>
              <View style={styles.participantsRow}>
                <View style={styles.participant}>
                  <Feather name="user" size={12} color={Colors.primary} />
                  <Text style={styles.participantText}>
                    {item.member_name || `Member #${item.member}`}
                  </Text>
                </View>
                <Text style={styles.dotSeparator}>•</Text>
                <View style={styles.participant}>
                  <Feather name="user-check" size={12} color={Colors.sky} />
                  <Text style={styles.participantText}>
                    Coach: {item.trainer_name || 'Staff'}
                  </Text>
                </View>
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
            <Badge variant="green">
              {`${exerciseCount} ${exerciseCount === 1 ? 'Exercise' : 'Exercises'}`}
            </Badge>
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
              <Text style={styles.exerciseListHeader}>Weekly Split Breakdown</Text>
              <Pressable
                onPress={() => confirmDelete(item)}
                style={({ pressed }) => [styles.deleteBtn, pressed && { opacity: 0.7 }]}
              >
                <Feather name="trash-2" size={13} color={Colors.rose} />
                <Text style={styles.deleteText}>Delete</Text>
              </Pressable>
            </View>
            <WorkoutSplitSchedule
              exercises={item.exercises || []}
              emptyText="No specific exercises listed in this workout plan."
            />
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
              eyebrow="Athletic Training"
              title="Workout Plans"
              description="Generate weekly split workouts and inspect assigned routines."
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
          <Text style={styles.loadingText}>Loading workout plans...</Text>
        </View>
      ) : (
        <FlatList
          data={data}
          keyExtractor={(item) => String(item.id)}
          renderItem={renderWorkoutCard}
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
              icon={(props) => <Feather name="activity" {...props} />}
              title="No workout plans"
              description="Tap + Generate above to build a weekly split workout plan for a member."
            />
          }
        />
      )}

      <Modal
        visible={modalVisible}
        title="Generate Weekly Split"
        eyebrow="Workout Engine"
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
                    {m.goal ? ` · ${titleCase(m.goal)}` : ''}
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
                  Instant Rules (Split)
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
              Generate Plan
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
  workoutTitle: { fontSize: 17, fontWeight: '800', color: Colors.text, letterSpacing: -0.3 },
  participantsRow: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 6, marginTop: 6 },
  participant: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  participantText: { fontSize: 12, color: Colors.textSub, fontWeight: '600' },
  dotSeparator: { fontSize: 11, color: Colors.textFaint },
  expandIconBox: {
    width: 32,
    height: 32,
    borderRadius: Radius.md,
    backgroundColor: Colors.surfaceAlt,
    alignItems: 'center',
    justifyContent: 'center',
  },
  metaRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 8 },
  dateTag: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  dateText: { fontSize: 12, color: Colors.textMuted },
  descriptionText: { fontSize: 13, color: Colors.textMuted, lineHeight: 19, marginTop: 10 },
  expandedSection: { paddingHorizontal: 16, paddingBottom: 16 },
  sectionDivider: { height: 1, backgroundColor: Colors.borderLight, marginBottom: 12 },
  expandedActionRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 },
  exerciseListHeader: {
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

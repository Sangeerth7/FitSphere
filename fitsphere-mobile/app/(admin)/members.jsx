import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert as RNAlert,
  FlatList,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Feather } from '@expo/vector-icons';
import { Colors, Radius, Shadow } from '../../constants/theme';
import Badge from '../../components/ui/Badge';
import Button from '../../components/ui/Button';
import Field from '../../components/ui/Field';
import Modal from '../../components/ui/Modal';
import PageHeader from '../../components/ui/PageHeader';
import EmptyState from '../../components/ui/EmptyState';
import Alert from '../../components/ui/Alert';
import { fetchAll } from '../../services/lists';
import api from '../../services/api';
import { errorText, formatDate, titleCase } from '../../utils/response';

const GENDER_OPTIONS = [
  { label: 'Male', value: 'male' },
  { label: 'Female', value: 'female' },
  { label: 'Other', value: 'other' },
];

const GOAL_OPTIONS = [
  { label: 'Weight Loss', value: 'weight_loss' },
  { label: 'Muscle Gain', value: 'muscle_gain' },
  { label: 'Maintenance', value: 'maintenance' },
  { label: 'General Fitness', value: 'general_fitness' },
];

const FITNESS_OPTIONS = [
  { label: 'Beginner', value: 'beginner' },
  { label: 'Intermediate', value: 'intermediate' },
  { label: 'Advanced', value: 'advanced' },
];

const ACTIVITY_OPTIONS = [
  { label: 'Sedentary', value: 'sedentary' },
  { label: 'Light', value: 'light' },
  { label: 'Moderate', value: 'moderate' },
  { label: 'High', value: 'high' },
  { label: 'Very High', value: 'very_high' },
];

const DIET_OPTIONS = [
  { label: 'Non-Veg', value: 'non_vegetarian' },
  { label: 'Vegetarian', value: 'vegetarian' },
  { label: 'Vegan', value: 'vegan' },
  { label: 'Eggetarian', value: 'eggetarian' },
];

const emptyMemberForm = () => ({
  username: '',
  password: '',
  email: '',
  phone: '',
  age: '',
  gender: 'male',
  height: '',
  weight: '',
  goal: 'general_fitness',
  fitness_level: 'beginner',
  activity_level: 'moderate',
  diet_preference: 'non_vegetarian',
  dietary_restrictions: '',
  assigned_trainer: '',
});

function calcBmi(height, weight) {
  const h = Number(height);
  const w = Number(weight);
  if (!h || !w || h <= 0 || w <= 0) return null;
  const hm = h / 100;
  return (w / (hm * hm)).toFixed(1);
}

export default function MembersScreen() {
  const [data, setData] = useState([]);
  const [trainers, setTrainers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [search, setSearch] = useState('');
  const [assigningMember, setAssigningMember] = useState(null);

  // Add / Edit modal state
  const [modalVisible, setModalVisible] = useState(false);
  const [editingMember, setEditingMember] = useState(null);
  const [form, setForm] = useState(emptyMemberForm);
  const [showPw, setShowPw] = useState(false);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');

  const loadMembers = useCallback(async () => {
    try {
      const [rows, trainerRows] = await Promise.all([
        fetchAll('members/'),
        fetchAll('trainers/'),
      ]);
      setData(rows);
      setTrainers(trainerRows);
      setError('');
    } catch (err) {
      setError(errorText(err, 'Failed to fetch members. Please try again.'));
    }
  }, []);

  useEffect(() => {
    let active = true;
    Promise.all([fetchAll('members/'), fetchAll('trainers/')])
      .then(([rows, trainerRows]) => {
        if (active) {
          setData(rows);
          setTrainers(trainerRows);
        }
      })
      .catch((err) => {
        if (active) setError(errorText(err, 'Failed to fetch members.'));
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await loadMembers();
    setRefreshing(false);
  }, [loadMembers]);

  const filteredMembers = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return data;
    return data.filter(
      (m) =>
        m.username?.toLowerCase().includes(q) ||
        m.email?.toLowerCase().includes(q) ||
        m.phone?.toLowerCase().includes(q) ||
        m.goal?.toLowerCase().includes(q) ||
        m.fitness_level?.toLowerCase().includes(q)
    );
  }, [data, search]);

  const openCreateModal = () => {
    setEditingMember(null);
    setForm(emptyMemberForm());
    setShowPw(false);
    setFormError('');
    setModalVisible(true);
  };

  const openEditModal = (member) => {
    setEditingMember(member);
    setForm({
      username: member.username || '',
      password: '',
      email: member.email || '',
      phone: member.phone || '',
      age: member.age != null ? String(member.age) : '',
      gender: member.gender ? String(member.gender).toLowerCase() : 'male',
      height: member.height != null ? String(member.height) : '',
      weight: member.weight != null ? String(member.weight) : '',
      goal: member.goal || 'general_fitness',
      fitness_level: member.fitness_level || 'beginner',
      activity_level: member.activity_level || 'moderate',
      diet_preference: member.diet_preference || 'non_vegetarian',
      dietary_restrictions: member.dietary_restrictions || '',
      assigned_trainer: member.assigned_trainer ? String(member.assigned_trainer) : '',
    });
    setFormError('');
    setModalVisible(true);
  };

  const handleAssignTrainer = async (member, trainerId) => {
    setError('');
    setMessage('');
    try {
      const { data: updated } = await api.post(`members/${member.id}/assign-trainer/`, {
        trainer_id: trainerId ? Number(trainerId) : null,
      });
      setData((prev) => prev.map((m) => (m.id === member.id ? updated : m)));
      setMessage(
        trainerId
          ? `Assigned ${updated.assigned_trainer_name || 'trainer'} to "${updated.username}".`
          : `Unassigned trainer from "${updated.username}".`
      );
      setAssigningMember(null);
    } catch (err) {
      setError(errorText(err, 'Could not assign trainer.'));
    }
  };

  const handleSave = async () => {
    setFormError('');
    if (!editingMember) {
      if (!form.username.trim()) {
        setFormError('Username is required.');
        return;
      }
      if (!form.password || form.password.length < 6) {
        setFormError('Password must be at least 6 characters.');
        return;
      }
    }

    const payload = {
      email: form.email.trim(),
      phone: form.phone.trim() || null,
      age: form.age.trim() ? Number(form.age) : null,
      gender: form.gender || null,
      height: form.height.trim() ? Number(form.height) : null,
      weight: form.weight.trim() ? Number(form.weight) : null,
      goal: form.goal || null,
      fitness_level: form.fitness_level || 'beginner',
      activity_level: form.activity_level || 'moderate',
      diet_preference: form.diet_preference || 'non_vegetarian',
      dietary_restrictions: form.dietary_restrictions.trim() || null,
      assigned_trainer: form.assigned_trainer ? Number(form.assigned_trainer) : null,
    };

    if (!editingMember) {
      payload.username = form.username.trim();
      payload.password = form.password;
    }

    setSaving(true);
    setError('');
    setMessage('');
    try {
      if (editingMember) {
        const { data: updated } = await api.patch(`members/${editingMember.id}/`, payload);
        setData((prev) => prev.map((m) => (m.id === editingMember.id ? updated : m)));
        setMessage(`Updated member "${updated.username}".`);
      } else {
        const { data: created } = await api.post('members/', payload);
        setData((prev) => [created, ...prev]);
        setMessage(`Added member "${created.username}" — ready for login & plans.`);
      }
      setModalVisible(false);
    } catch (err) {
      setFormError(errorText(err, 'Could not save member. Check all fields and try again.'));
    } finally {
      setSaving(false);
    }
  };

  const confirmDelete = (member) => {
    RNAlert.alert(
      'Delete member',
      `Remove member profile for "${member.username || `Member #${member.id}`}"?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            try {
              await api.delete(`members/${member.id}/`);
              setData((prev) => prev.filter((m) => m.id !== member.id));
              setMessage(`Removed member "${member.username || `#${member.id}`}".`);
            } catch (err) {
              setError(errorText(err, 'Could not delete member.'));
            }
          },
        },
      ]
    );
  };

  const getFitnessBadgeVariant = (level) => {
    switch (level?.toLowerCase()) {
      case 'beginner':
        return 'sky';
      case 'intermediate':
        return 'green';
      case 'advanced':
        return 'violet';
      default:
        return 'slate';
    }
  };

  const liveBmi = useMemo(() => calcBmi(form.height, form.weight), [form.height, form.weight]);

  const renderMemberItem = ({ item }) => {
    const initial = (item.username || 'M')[0].toUpperCase();

    return (
      <View style={[styles.card, Shadow.card]}>
        <View style={styles.cardHeader}>
          <View style={styles.avatar}>
            <Text style={styles.avatarText}>{initial}</Text>
          </View>
          <View style={styles.headerInfo}>
            <Text style={styles.username}>{item.username || 'Member'}</Text>
            <Text style={styles.email} numberOfLines={1}>
              {item.email || 'No email specified'}
            </Text>
          </View>
          {item.fitness_level ? (
            <Badge variant={getFitnessBadgeVariant(item.fitness_level)}>
              {titleCase(item.fitness_level)}
            </Badge>
          ) : null}
        </View>

        <View style={styles.badgesRow}>
          {item.goal ? <Badge variant="amber">{titleCase(item.goal)}</Badge> : null}
          {item.diet_preference ? <Badge variant="green">{titleCase(item.diet_preference)}</Badge> : null}
          <Badge variant={item.assigned_trainer_name ? 'violet' : 'slate'}>
            {item.assigned_trainer_name ? `Trainer: ${item.assigned_trainer_name}` : 'Unassigned'}
          </Badge>
        </View>

        <View style={styles.metaGrid}>
          <View style={styles.metaItem}>
            <Text style={styles.metaLabel}>Age</Text>
            <Text style={styles.metaValue}>
              {item.age ? `${item.age} yrs` : '—'}
            </Text>
          </View>
          <View style={styles.metaItem}>
            <Text style={styles.metaLabel}>Weight</Text>
            <Text style={styles.metaValue}>
              {item.weight ? `${item.weight} kg` : '—'}
            </Text>
          </View>
          <View style={styles.metaItem}>
            <Text style={styles.metaLabel}>Height</Text>
            <Text style={styles.metaValue}>
              {item.height ? `${item.height} cm` : '—'}
            </Text>
          </View>
          <View style={styles.metaItem}>
            <Text style={styles.metaLabel}>Joined</Text>
            <Text style={styles.metaValue}>{formatDate(item.join_date)}</Text>
          </View>
        </View>

        <View style={styles.cardFooter}>
          <View style={styles.phoneRow}>
            {item.phone ? (
              <>
                <Feather name="phone" size={13} color={Colors.textMuted} />
                <Text style={styles.phoneText}>{item.phone}</Text>
              </>
            ) : (
              <Text style={styles.phoneTextMuted}>No phone</Text>
            )}
          </View>

          <View style={styles.cardActions}>
            <Pressable
              onPress={() => setAssigningMember(item)}
              style={({ pressed }) => [styles.actionEditBtn, pressed && styles.pressed]}
            >
              <Feather name="user-check" size={13} color={Colors.primaryDark} />
              <Text style={styles.actionEditText}>Trainer</Text>
            </Pressable>
            <Pressable
              onPress={() => openEditModal(item)}
              style={({ pressed }) => [styles.actionEditBtn, pressed && styles.pressed]}
            >
              <Feather name="edit-2" size={13} color={Colors.primaryDark} />
              <Text style={styles.actionEditText}>Edit</Text>
            </Pressable>
            <Pressable
              onPress={() => confirmDelete(item)}
              style={({ pressed }) => [styles.actionDeleteBtn, pressed && styles.pressed]}
            >
              <Feather name="trash-2" size={13} color={Colors.rose} />
            </Pressable>
          </View>
        </View>
      </View>
    );
  };

  return (
    <SafeAreaView edges={['top']} style={styles.safeArea}>
      <View style={styles.headerContainer}>
        <View style={styles.headerRow}>
          <View style={{ flex: 1 }}>
            <PageHeader
              eyebrow="Directory"
              title="Gym Members"
              description="Add, edit, and manage member profiles and fitness metrics."
            />
          </View>
          <Pressable
            onPress={openCreateModal}
            style={({ pressed }) => [styles.addFab, pressed && styles.pressed]}
          >
            <Feather name="user-plus" size={16} color="#fff" />
            <Text style={styles.addFabText}>Add</Text>
          </Pressable>
        </View>

        <View style={styles.searchBox}>
          <Feather name="search" size={18} color={Colors.textFaint} style={styles.searchIcon} />
          <TextInput
            style={styles.searchInput}
            placeholder="Search by name, email, phone, or goal..."
            placeholderTextColor={Colors.textFaint}
            value={search}
            onChangeText={setSearch}
            clearButtonMode="while-editing"
          />
          {search ? (
            <Feather
              name="x"
              size={16}
              color={Colors.textMuted}
              onPress={() => setSearch('')}
              style={{ padding: 4 }}
            />
          ) : null}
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
          <Text style={styles.loadingText}>Loading members list...</Text>
        </View>
      ) : (
        <FlatList
          data={filteredMembers}
          keyExtractor={(item) => String(item.id)}
          renderItem={renderMemberItem}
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
              icon={(props) => <Feather name="users" {...props} />}
              title={search ? 'No matching members' : 'No members found'}
              description={
                search
                  ? `No members found matching "${search}".`
                  : 'Tap "+ Add" above to register your first member.'
              }
            />
          }
        />
      )}

      {/* Add / Edit Member Modal */}
      <Modal
        visible={modalVisible}
        title={editingMember ? `Edit ${editingMember.username}` : 'Add New Member'}
        eyebrow={editingMember ? 'Update Profile' : '1-Step Onboarding'}
        onClose={() => setModalVisible(false)}
      >
        <View style={styles.modalBody}>
          {formError ? <Alert variant="error">{formError}</Alert> : null}

          {!editingMember ? (
            <View style={styles.sectionBlock}>
              <Text style={styles.sectionTitle}>Login Account</Text>
              <Field
                label="Username *"
                value={form.username}
                onChangeText={(v) => setForm((p) => ({ ...p, username: v }))}
                placeholder="e.g. rahul_fit"
                autoCapitalize="none"
                autoCorrect={false}
              />
              <View style={{ gap: 5 }}>
                <Text style={styles.fieldLabel}>Password *</Text>
                <View style={styles.passwordRow}>
                  <Field
                    value={form.password}
                    onChangeText={(v) => setForm((p) => ({ ...p, password: v }))}
                    placeholder="Min 6 characters"
                    secureTextEntry={!showPw}
                    style={{ flex: 1 }}
                    inputStyle={{ borderTopRightRadius: 0, borderBottomRightRadius: 0 }}
                  />
                  <Pressable onPress={() => setShowPw((v) => !v)} style={styles.eyeBtn}>
                    <Feather name={showPw ? 'eye-off' : 'eye'} size={16} color={Colors.textFaint} />
                  </Pressable>
                </View>
              </View>
            </View>
          ) : null}

          <View style={styles.sectionBlock}>
            <Text style={styles.sectionTitle}>Contact & Body Metrics</Text>
            <View style={styles.rowTwo}>
              <Field
                label="Email"
                value={form.email}
                onChangeText={(v) => setForm((p) => ({ ...p, email: v }))}
                placeholder="member@email.com"
                keyboardType="email-address"
                autoCapitalize="none"
                style={{ flex: 1 }}
              />
              <Field
                label="Phone"
                value={form.phone}
                onChangeText={(v) => setForm((p) => ({ ...p, phone: v }))}
                placeholder="9876543210"
                keyboardType="phone-pad"
                style={{ flex: 1 }}
              />
            </View>

            <View style={styles.rowThree}>
              <Field
                label="Age"
                value={form.age}
                onChangeText={(v) => setForm((p) => ({ ...p, age: v }))}
                placeholder="25"
                keyboardType="numeric"
                style={{ flex: 1 }}
              />
              <Field
                label="Height (cm)"
                value={form.height}
                onChangeText={(v) => setForm((p) => ({ ...p, height: v }))}
                placeholder="175"
                keyboardType="numeric"
                style={{ flex: 1 }}
              />
              <Field
                label="Weight (kg)"
                value={form.weight}
                onChangeText={(v) => setForm((p) => ({ ...p, weight: v }))}
                placeholder="72"
                keyboardType="numeric"
                style={{ flex: 1 }}
              />
            </View>

            {liveBmi ? (
              <View style={styles.bmiPreview}>
                <Feather name="activity" size={14} color={Colors.primaryDark} />
                <Text style={styles.bmiText}>Estimated BMI: {liveBmi}</Text>
              </View>
            ) : null}

            <View style={styles.chipBlock}>
              <Text style={styles.fieldLabel}>Gender</Text>
              <View style={styles.chipRow}>
                {GENDER_OPTIONS.map((opt) => (
                  <Pressable
                    key={opt.value}
                    onPress={() => setForm((p) => ({ ...p, gender: opt.value }))}
                    style={[styles.chip, form.gender === opt.value && styles.chipActive]}
                  >
                    <Text style={[styles.chipText, form.gender === opt.value && styles.chipTextActive]}>
                      {opt.label}
                    </Text>
                  </Pressable>
                ))}
              </View>
            </View>
          </View>

          <View style={styles.sectionBlock}>
            <Text style={styles.sectionTitle}>Fitness & Nutrition Profile</Text>

            <View style={styles.chipBlock}>
              <Text style={styles.fieldLabel}>Goal</Text>
              <View style={styles.chipRow}>
                {GOAL_OPTIONS.map((opt) => (
                  <Pressable
                    key={opt.value}
                    onPress={() => setForm((p) => ({ ...p, goal: opt.value }))}
                    style={[styles.chip, form.goal === opt.value && styles.chipActive]}
                  >
                    <Text style={[styles.chipText, form.goal === opt.value && styles.chipTextActive]}>
                      {opt.label}
                    </Text>
                  </Pressable>
                ))}
              </View>
            </View>

            <View style={styles.chipBlock}>
              <Text style={styles.fieldLabel}>Fitness Level</Text>
              <View style={styles.chipRow}>
                {FITNESS_OPTIONS.map((opt) => (
                  <Pressable
                    key={opt.value}
                    onPress={() => setForm((p) => ({ ...p, fitness_level: opt.value }))}
                    style={[styles.chip, form.fitness_level === opt.value && styles.chipActive]}
                  >
                    <Text
                      style={[
                        styles.chipText,
                        form.fitness_level === opt.value && styles.chipTextActive,
                      ]}
                    >
                      {opt.label}
                    </Text>
                  </Pressable>
                ))}
              </View>
            </View>

            <View style={styles.chipBlock}>
              <Text style={styles.fieldLabel}>Activity Level</Text>
              <View style={styles.chipRow}>
                {ACTIVITY_OPTIONS.map((opt) => (
                  <Pressable
                    key={opt.value}
                    onPress={() => setForm((p) => ({ ...p, activity_level: opt.value }))}
                    style={[styles.chip, form.activity_level === opt.value && styles.chipActive]}
                  >
                    <Text
                      style={[
                        styles.chipText,
                        form.activity_level === opt.value && styles.chipTextActive,
                      ]}
                    >
                      {opt.label}
                    </Text>
                  </Pressable>
                ))}
              </View>
            </View>

            <View style={styles.chipBlock}>
              <Text style={styles.fieldLabel}>Diet Preference</Text>
              <View style={styles.chipRow}>
                {DIET_OPTIONS.map((opt) => (
                  <Pressable
                    key={opt.value}
                    onPress={() => setForm((p) => ({ ...p, diet_preference: opt.value }))}
                    style={[styles.chip, form.diet_preference === opt.value && styles.chipActive]}
                  >
                    <Text
                      style={[
                        styles.chipText,
                        form.diet_preference === opt.value && styles.chipTextActive,
                      ]}
                    >
                      {opt.label}
                    </Text>
                  </Pressable>
                ))}
              </View>
            </View>

            <Field
              label="Dietary Restrictions"
              value={form.dietary_restrictions}
              onChangeText={(v) => setForm((p) => ({ ...p, dietary_restrictions: v }))}
              placeholder="e.g. dairy, nuts (optional)"
            />

            <View style={styles.chipBlock}>
              <Text style={styles.fieldLabel}>Assigned Trainer</Text>
              <View style={styles.chipRow}>
                <Pressable
                  onPress={() => setForm((p) => ({ ...p, assigned_trainer: '' }))}
                  style={[styles.chip, !form.assigned_trainer && styles.chipActive]}
                >
                  <Text style={[styles.chipText, !form.assigned_trainer && styles.chipTextActive]}>
                    Unassigned
                  </Text>
                </Pressable>
                {trainers.map((t) => {
                  const active = String(form.assigned_trainer) === String(t.id);
                  return (
                    <Pressable
                      key={t.id}
                      onPress={() => setForm((p) => ({ ...p, assigned_trainer: String(t.id) }))}
                      style={[styles.chip, active && styles.chipActive]}
                    >
                      <Text style={[styles.chipText, active && styles.chipTextActive]}>
                        {t.username}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>
          </View>

          <View style={styles.modalActions}>
            <Button
              variant="secondary"
              onPress={() => setModalVisible(false)}
              style={{ flex: 1 }}
            >
              Cancel
            </Button>
            <Button onPress={handleSave} loading={saving} style={{ flex: 1 }}>
              {editingMember ? 'Update Member' : 'Create Member'}
            </Button>
          </View>
        </View>
      </Modal>

      {/* Assign Trainer Quick Modal */}
      <Modal
        visible={Boolean(assigningMember)}
        title={assigningMember ? `Assign Trainer to ${assigningMember.username}` : 'Assign Trainer'}
        eyebrow="Coaching Assignment"
        onClose={() => setAssigningMember(null)}
      >
        <View style={styles.modalBody}>
          <Pressable
            onPress={() => handleAssignTrainer(assigningMember, null)}
            style={[
              styles.chip,
              !assigningMember?.assigned_trainer && styles.chipActive,
            ]}
          >
            <Text
              style={[
                styles.chipText,
                !assigningMember?.assigned_trainer && styles.chipTextActive,
              ]}
            >
              Unassigned
            </Text>
          </Pressable>
          {trainers.map((t) => {
            const active = assigningMember?.assigned_trainer === t.id;
            return (
              <Pressable
                key={t.id}
                onPress={() => handleAssignTrainer(assigningMember, t.id)}
                style={[styles.chip, active && styles.chipActive]}
              >
                <Text style={[styles.chipText, active && styles.chipTextActive]}>
                  {t.username} · {t.specialization}
                </Text>
              </Pressable>
            );
          })}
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
  headerContainer: {
    paddingHorizontal: 18,
    paddingTop: 16,
    paddingBottom: 10,
    backgroundColor: Colors.bg,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
  },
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
  addFabText: {
    color: '#fff',
    fontWeight: '700',
    fontSize: 13,
  },
  alertContainer: {
    paddingHorizontal: 18,
    marginBottom: 8,
  },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: Radius.lg,
    paddingHorizontal: 12,
    height: 46,
    marginTop: 12,
  },
  searchIcon: {
    marginRight: 8,
  },
  searchInput: {
    flex: 1,
    fontSize: 14,
    color: Colors.text,
    height: '100%',
  },
  listContent: {
    paddingHorizontal: 18,
    paddingTop: 8,
    paddingBottom: 36,
  },
  card: {
    backgroundColor: Colors.surface,
    borderRadius: Radius.lg,
    borderWidth: 1,
    borderColor: Colors.border,
    padding: 16,
    marginBottom: 12,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 10,
  },
  avatar: {
    width: 44,
    height: 44,
    borderRadius: Radius.full,
    backgroundColor: Colors.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  avatarText: {
    fontSize: 18,
    fontWeight: '800',
    color: Colors.primaryDark,
  },
  headerInfo: {
    flex: 1,
  },
  username: {
    fontSize: 16,
    fontWeight: '700',
    color: Colors.text,
  },
  email: {
    fontSize: 12,
    color: Colors.textMuted,
    marginTop: 2,
  },
  badgesRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginBottom: 12,
  },
  metaGrid: {
    flexDirection: 'row',
    backgroundColor: Colors.surfaceAlt,
    borderRadius: Radius.md,
    paddingVertical: 10,
    paddingHorizontal: 8,
    borderWidth: 1,
    borderColor: Colors.borderLight,
    justifyContent: 'space-around',
  },
  metaItem: {
    alignItems: 'center',
  },
  metaLabel: {
    fontSize: 11,
    color: Colors.textFaint,
    textTransform: 'uppercase',
    fontWeight: '600',
    marginBottom: 2,
  },
  metaValue: {
    fontSize: 13,
    fontWeight: '700',
    color: Colors.text,
  },
  cardFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 10,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: Colors.borderLight,
  },
  phoneRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  phoneText: {
    fontSize: 12,
    color: Colors.textMuted,
  },
  phoneTextMuted: {
    fontSize: 12,
    color: Colors.textFaint,
  },
  cardActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  actionEditBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: Colors.primaryLight,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: Radius.sm,
  },
  actionEditText: {
    fontSize: 12,
    fontWeight: '700',
    color: Colors.primaryDark,
  },
  actionDeleteBtn: {
    backgroundColor: Colors.roseBg,
    padding: 7,
    borderRadius: Radius.sm,
  },
  centerContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 32,
  },
  loadingText: {
    marginTop: 12,
    fontSize: 13,
    color: Colors.textMuted,
  },
  modalBody: {
    gap: 16,
    paddingBottom: 24,
  },
  sectionBlock: {
    backgroundColor: Colors.surfaceAlt,
    borderRadius: Radius.lg,
    borderWidth: 1,
    borderColor: Colors.borderLight,
    padding: 12,
    gap: 10,
  },
  sectionTitle: {
    fontSize: 12,
    fontWeight: '800',
    textTransform: 'uppercase',
    letterSpacing: 1,
    color: Colors.primaryDark,
  },
  fieldLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: Colors.textSub,
  },
  passwordRow: {
    flexDirection: 'row',
  },
  eyeBtn: {
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderLeftWidth: 0,
    borderColor: Colors.border,
    borderTopRightRadius: Radius.md,
    borderBottomRightRadius: Radius.md,
    paddingHorizontal: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rowTwo: {
    flexDirection: 'row',
    gap: 8,
  },
  rowThree: {
    flexDirection: 'row',
    gap: 8,
  },
  bmiPreview: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: Colors.primaryLight,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: Radius.md,
  },
  bmiText: {
    fontSize: 12,
    fontWeight: '700',
    color: Colors.primaryDark,
  },
  chipBlock: {
    gap: 6,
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
  chipActive: {
    backgroundColor: Colors.primary,
    borderColor: Colors.primary,
  },
  chipText: {
    fontSize: 11,
    fontWeight: '700',
    color: Colors.textSub,
  },
  chipTextActive: {
    color: '#fff',
  },
  modalActions: {
    flexDirection: 'row',
    gap: 10,
  },
  pressed: {
    opacity: 0.75,
  },
});

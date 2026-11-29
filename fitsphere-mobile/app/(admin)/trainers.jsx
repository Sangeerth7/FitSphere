import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert as RNAlert,
  FlatList,
  Pressable,
  RefreshControl,
  StyleSheet,
  Switch,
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
import { errorText } from '../../utils/response';

const SPECIALIZATION_PRESETS = [
  'Strength & Conditioning',
  'Fat Loss & HIIT',
  'Yoga & Mobility',
  'Bodybuilding',
];

const emptyTrainerForm = () => ({
  username: '',
  password: '',
  email: '',
  phone: '',
  specialization: 'Strength & Conditioning',
  qualification: '',
  experience: '2',
  salary: '25000',
  availability: true,
});

export default function TrainersScreen() {
  const [data, setData] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [search, setSearch] = useState('');

  // Add / Edit modal state
  const [modalVisible, setModalVisible] = useState(false);
  const [editingTrainer, setEditingTrainer] = useState(null);
  const [form, setForm] = useState(emptyTrainerForm);
  const [showPw, setShowPw] = useState(false);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');

  const loadTrainers = useCallback(async () => {
    try {
      const rows = await fetchAll('trainers/');
      setData(rows);
      setError('');
    } catch (err) {
      setError(errorText(err, 'Failed to load trainers.'));
    }
  }, []);

  useEffect(() => {
    let active = true;
    fetchAll('trainers/')
      .then((rows) => {
        if (active) setData(rows);
      })
      .catch((err) => {
        if (active) setError(errorText(err, 'Failed to load trainers.'));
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
    await loadTrainers();
    setRefreshing(false);
  }, [loadTrainers]);

  const filteredTrainers = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return data;
    return data.filter(
      (t) =>
        t.username?.toLowerCase().includes(q) ||
        t.email?.toLowerCase().includes(q) ||
        t.specialization?.toLowerCase().includes(q) ||
        t.qualification?.toLowerCase().includes(q)
    );
  }, [data, search]);

  const openCreateModal = () => {
    setEditingTrainer(null);
    setForm(emptyTrainerForm());
    setShowPw(false);
    setFormError('');
    setModalVisible(true);
  };

  const openEditModal = (trainer) => {
    setEditingTrainer(trainer);
    setForm({
      username: trainer.username || '',
      password: '',
      email: trainer.email || '',
      phone: trainer.phone || '',
      specialization: trainer.specialization || '',
      qualification: trainer.qualification || '',
      experience: trainer.experience != null ? String(trainer.experience) : '0',
      salary: trainer.salary != null ? String(trainer.salary) : '0',
      availability: Boolean(trainer.availability),
    });
    setFormError('');
    setModalVisible(true);
  };

  const handleSave = async () => {
    setFormError('');
    if (!editingTrainer) {
      if (!form.username.trim()) {
        setFormError('Username is required.');
        return;
      }
      if (!form.password || form.password.length < 6) {
        setFormError('Password must be at least 6 characters.');
        return;
      }
    }
    if (!form.specialization.trim()) {
      setFormError('Specialization is required.');
      return;
    }
    if (!form.qualification.trim()) {
      setFormError('Qualification is required.');
      return;
    }
    if (form.experience === '' || Number.isNaN(Number(form.experience))) {
      setFormError('Valid experience (years) is required.');
      return;
    }
    if (form.salary === '' || Number.isNaN(Number(form.salary))) {
      setFormError('Valid monthly salary is required.');
      return;
    }

    const payload = {
      email: form.email.trim(),
      phone: form.phone.trim(),
      specialization: form.specialization.trim(),
      qualification: form.qualification.trim(),
      experience: Math.max(0, parseInt(form.experience, 10) || 0),
      salary: Number(form.salary).toFixed(2),
      availability: Boolean(form.availability),
    };

    if (!editingTrainer) {
      payload.username = form.username.trim();
      payload.password = form.password;
    }

    setSaving(true);
    setError('');
    setMessage('');
    try {
      if (editingTrainer) {
        const { data: updated } = await api.patch(`trainers/${editingTrainer.id}/`, payload);
        setData((prev) => prev.map((t) => (t.id === editingTrainer.id ? updated : t)));
        setMessage(`Updated trainer "${updated.username}".`);
      } else {
        const { data: created } = await api.post('trainers/', payload);
        setData((prev) => [created, ...prev]);
        setMessage(`Added trainer "${created.username}" — ready for login.`);
      }
      setModalVisible(false);
    } catch (err) {
      setFormError(errorText(err, 'Could not save trainer. Check your inputs and try again.'));
    } finally {
      setSaving(false);
    }
  };

  const confirmDelete = (trainer) => {
    RNAlert.alert(
      'Delete trainer',
      `Remove trainer profile for "${trainer.username || `Trainer #${trainer.id}`}"?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            try {
              await api.delete(`trainers/${trainer.id}/`);
              setData((prev) => prev.filter((t) => t.id !== trainer.id));
              setMessage(`Removed trainer "${trainer.username || `#${trainer.id}`}".`);
            } catch (err) {
              setError(errorText(err, 'Could not delete trainer.'));
            }
          },
        },
      ]
    );
  };

  const renderTrainerCard = ({ item }) => {
    const initial = (item.username || 'T')[0].toUpperCase();
    const isAvailable = Boolean(item.availability);

    return (
      <View style={[styles.card, Shadow.card]}>
        <View style={styles.cardHeader}>
          <View style={styles.avatar}>
            <Text style={styles.avatarText}>{initial}</Text>
          </View>
          <View style={styles.headerInfo}>
            <Text style={styles.username}>{item.username || 'Trainer'}</Text>
            <Text style={styles.email} numberOfLines={1}>
              {item.email || 'No email specified'}
            </Text>
          </View>
          <Badge variant={isAvailable ? 'green' : 'rose'}>
            {isAvailable ? 'Available' : 'Unavailable'}
          </Badge>
        </View>

        <View style={styles.specSection}>
          <View style={styles.specRow}>
            <Feather name="award" size={14} color={Colors.primary} />
            <Text style={styles.specTitle}>
              {item.specialization || 'Fitness Specialist'}
            </Text>
          </View>
          {item.qualification ? (
            <Text style={styles.qualificationText}>{item.qualification}</Text>
          ) : null}
        </View>

        <View style={styles.metaRow}>
          <View style={styles.metaBlock}>
            <Text style={styles.metaLabel}>Experience</Text>
            <Text style={styles.metaValue}>
              {item.experience != null ? `${item.experience} yrs` : '—'}
            </Text>
          </View>
          <View style={styles.divider} />
          <View style={styles.metaBlock}>
            <Text style={styles.metaLabel}>Monthly Salary</Text>
            <Text style={styles.metaValue}>
              {item.salary ? `₹${Number(item.salary).toLocaleString('en-IN')}` : '—'}
            </Text>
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
              eyebrow="Coaching Staff"
              title="Trainers"
              description="Add, edit, and oversee coaches, specialties, and payroll."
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
            placeholder="Search by name, specialization, qualification..."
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
          <Text style={styles.loadingText}>Loading trainers...</Text>
        </View>
      ) : (
        <FlatList
          data={filteredTrainers}
          keyExtractor={(item) => String(item.id)}
          renderItem={renderTrainerCard}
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
              icon={(props) => <Feather name="user-check" {...props} />}
              title={search ? 'No matching trainers' : 'No trainers found'}
              description={
                search
                  ? `No trainers match "${search}".`
                  : 'Tap "+ Add" above to add your first coach.'
              }
            />
          }
        />
      )}

      {/* Add / Edit Trainer Modal */}
      <Modal
        visible={modalVisible}
        title={editingTrainer ? `Edit ${editingTrainer.username}` : 'Add New Trainer'}
        eyebrow={editingTrainer ? 'Update Coach' : '1-Step Onboarding'}
        onClose={() => setModalVisible(false)}
      >
        <View style={styles.modalBody}>
          {formError ? <Alert variant="error">{formError}</Alert> : null}

          {!editingTrainer ? (
            <View style={styles.sectionBlock}>
              <Text style={styles.sectionTitle}>Login Account</Text>
              <Field
                label="Username *"
                value={form.username}
                onChangeText={(v) => setForm((p) => ({ ...p, username: v }))}
                placeholder="e.g. coach_arjun"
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
            <Text style={styles.sectionTitle}>Contact & Coaching</Text>
            <View style={styles.rowTwo}>
              <Field
                label="Email"
                value={form.email}
                onChangeText={(v) => setForm((p) => ({ ...p, email: v }))}
                placeholder="coach@email.com"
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

            <View style={styles.chipBlock}>
              <Text style={styles.fieldLabel}>Quick Specialization</Text>
              <View style={styles.chipRow}>
                {SPECIALIZATION_PRESETS.map((preset) => (
                  <Pressable
                    key={preset}
                    onPress={() => setForm((p) => ({ ...p, specialization: preset }))}
                    style={[
                      styles.chip,
                      form.specialization === preset && styles.chipActive,
                    ]}
                  >
                    <Text
                      style={[
                        styles.chipText,
                        form.specialization === preset && styles.chipTextActive,
                      ]}
                    >
                      {preset}
                    </Text>
                  </Pressable>
                ))}
              </View>
            </View>

            <Field
              label="Specialization *"
              value={form.specialization}
              onChangeText={(v) => setForm((p) => ({ ...p, specialization: v }))}
              placeholder="e.g. Strength & Conditioning"
            />

            <Field
              label="Qualification *"
              value={form.qualification}
              onChangeText={(v) => setForm((p) => ({ ...p, qualification: v }))}
              placeholder="e.g. ACE Certified, CSCS"
            />

            <View style={styles.rowTwo}>
              <Field
                label="Experience (yrs) *"
                value={form.experience}
                onChangeText={(v) => setForm((p) => ({ ...p, experience: v }))}
                placeholder="3"
                keyboardType="numeric"
                style={{ flex: 1 }}
              />
              <Field
                label="Salary (₹/mo) *"
                value={form.salary}
                onChangeText={(v) => setForm((p) => ({ ...p, salary: v }))}
                placeholder="30000"
                keyboardType="numeric"
                style={{ flex: 1 }}
              />
            </View>

            <View style={styles.toggleRow}>
              <View style={{ flex: 1, paddingRight: 10 }}>
                <Text style={styles.toggleTitle}>Available for new members</Text>
                <Text style={styles.toggleSub}>Show coach as available in directory</Text>
              </View>
              <Switch
                value={form.availability}
                onValueChange={(val) => setForm((p) => ({ ...p, availability: val }))}
                trackColor={{ false: Colors.border, true: Colors.primary }}
                thumbColor="#ffffff"
              />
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
              {editingTrainer ? 'Update Trainer' : 'Create Trainer'}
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
  headerContainer: {
    paddingHorizontal: 18,
    paddingTop: 16,
    paddingBottom: 10,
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
  alertContainer: {
    paddingHorizontal: 18,
    marginBottom: 8,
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
    marginBottom: 12,
  },
  avatar: {
    width: 44,
    height: 44,
    borderRadius: Radius.full,
    backgroundColor: Colors.skyBg,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  avatarText: {
    fontSize: 18,
    fontWeight: '800',
    color: Colors.sky,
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
  specSection: {
    backgroundColor: Colors.surfaceAlt,
    borderRadius: Radius.md,
    padding: 12,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: Colors.borderLight,
  },
  specRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  specTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: Colors.primaryDark,
  },
  qualificationText: {
    fontSize: 12,
    color: Colors.textMuted,
    marginTop: 4,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 4,
  },
  metaBlock: {
    flex: 1,
    alignItems: 'center',
  },
  divider: {
    width: 1,
    height: 28,
    backgroundColor: Colors.border,
  },
  metaLabel: {
    fontSize: 11,
    color: Colors.textFaint,
    textTransform: 'uppercase',
    fontWeight: '600',
    marginBottom: 2,
  },
  metaValue: {
    fontSize: 14,
    fontWeight: '700',
    color: Colors.text,
  },
  cardFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 12,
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
  toggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: Colors.surface,
    borderRadius: Radius.md,
    borderWidth: 1,
    borderColor: Colors.border,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  toggleTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: Colors.text,
  },
  toggleSub: {
    fontSize: 11,
    color: Colors.textMuted,
    marginTop: 1,
  },
  modalActions: {
    flexDirection: 'row',
    gap: 10,
  },
  pressed: {
    opacity: 0.75,
  },
});

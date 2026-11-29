import { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert as RNAlert,
  FlatList,
  Pressable,
  RefreshControl,
  StyleSheet,
  Switch,
  Text,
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
import { errorText, titleCase } from '../../utils/response';

const TIER_PRESETS = {
  silver: {
    name: 'Silver Essential',
    tier: 'silver',
    price: '1499',
    duration_months: '1',
    description: 'Essential gym floor & cardio membership for everyday training.',
    benefits: [
      'Full gym floor & cardio equipment access',
      'Locker room & shower facilities',
      'Initial fitness & BMI assessment',
      'Standard hours access (6 AM - 9 PM)',
    ],
  },
  gold: {
    name: 'Gold Performance',
    tier: 'gold',
    price: '3999',
    duration_months: '3',
    description: 'Popular 3-month plan combining group classes, steam/sauna, and guided fitness.',
    benefits: [
      'Extended hours access (5 AM - 11 PM, 7 days)',
      'Unlimited group classes (HIIT, Yoga, Spin)',
      'Monthly trainer check-in & weekly split plan',
      'Personalized calorie & meal plan',
      'Sauna & steam room access',
    ],
  },
  platinum: {
    name: 'Platinum VIP',
    tier: 'platinum',
    price: '12999',
    duration_months: '12',
    description: 'All-access annual VIP membership with dedicated 1-on-1 personal coaching.',
    benefits: [
      'Priority 24/7 VIP gym & recovery lounge access',
      '8 personal trainer 1-on-1 sessions per month',
      'Bi-weekly body composition & progress tracking',
      'Custom AI + coach workout & nutrition plans',
      'Towel service & 2 guest passes per month',
    ],
  },
};

function tierBadgeVariant(tier) {
  switch ((tier || '').toLowerCase()) {
    case 'platinum':
      return 'violet';
    case 'gold':
      return 'amber';
    default:
      return 'slate';
  }
}

export default function PlansScreen() {
  const [data, setData] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  // Modal state
  const [modalVisible, setModalVisible] = useState(false);
  const [editingPlan, setEditingPlan] = useState(null);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');
  const [form, setForm] = useState({ ...TIER_PRESETS.silver, active: true });
  const [newBenefit, setNewBenefit] = useState('');

  const loadPlans = useCallback(async () => {
    try {
      const rows = await fetchAll('plans/');
      setData(rows);
      setError('');
    } catch (err) {
      setError(errorText(err, 'Failed to fetch plans.'));
    }
  }, []);

  useEffect(() => {
    let active = true;
    fetchAll('plans/')
      .then((rows) => {
        if (active) setData(rows);
      })
      .catch((err) => {
        if (active) setError(errorText(err, 'Failed to fetch membership plans.'));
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
    await loadPlans();
    setRefreshing(false);
  }, [loadPlans]);

  const openCreateModal = (tierKey = 'gold') => {
    setEditingPlan(null);
    setForm({ ...TIER_PRESETS[tierKey], active: true });
    setNewBenefit('');
    setFormError('');
    setModalVisible(true);
  };

  const openEditModal = (plan) => {
    setEditingPlan(plan);
    setForm({
      name: plan.name || '',
      tier: plan.tier || 'silver',
      price: plan.price != null ? String(plan.price) : '',
      duration_months: plan.duration_months != null ? String(plan.duration_months) : '1',
      description: plan.description || '',
      benefits: Array.isArray(plan.benefits) ? [...plan.benefits] : [],
      active: plan.active !== false,
    });
    setNewBenefit('');
    setFormError('');
    setModalVisible(true);
  };

  const applyPreset = (tierKey) => {
    const preset = TIER_PRESETS[tierKey];
    setForm((prev) => ({
      ...prev,
      ...preset,
      benefits: [...preset.benefits],
    }));
  };

  const addBenefit = () => {
    const text = newBenefit.trim();
    if (!text) return;
    setForm((prev) => ({ ...prev, benefits: [...prev.benefits, text] }));
    setNewBenefit('');
  };

  const removeBenefit = (index) => {
    setForm((prev) => ({
      ...prev,
      benefits: prev.benefits.filter((_, i) => i !== index),
    }));
  };

  const handleSave = async () => {
    setFormError('');
    if (!form.name.trim()) {
      setFormError('Plan name is required.');
      return;
    }
    const price = Number(form.price);
    const duration = parseInt(form.duration_months, 10);
    if (!price || price < 1) {
      setFormError('Price must be at least ₹1.');
      return;
    }
    if (!duration || duration < 1) {
      setFormError('Duration must be at least 1 month.');
      return;
    }

    const payload = {
      name: form.name.trim(),
      tier: form.tier || 'silver',
      price: price.toFixed(2),
      duration_months: duration,
      description: form.description.trim(),
      benefits: (form.benefits || []).map((b) => b.trim()).filter(Boolean),
      active: Boolean(form.active),
    };

    setSaving(true);
    setError('');
    setMessage('');
    try {
      if (editingPlan) {
        const { data: updated } = await api.patch(`plans/${editingPlan.id}/`, payload);
        setData((prev) => prev.map((p) => (p.id === editingPlan.id ? updated : p)));
        setMessage(`Updated "${updated.name}".`);
      } else {
        const { data: created } = await api.post('plans/', payload);
        setData((prev) => [...prev, created]);
        setMessage(`Created "${created.name}" (${titleCase(created.tier)} tier).`);
      }
      setModalVisible(false);
    } catch (err) {
      setFormError(errorText(err, 'Could not save plan.'));
    } finally {
      setSaving(false);
    }
  };

  const confirmDelete = (plan) => {
    RNAlert.alert(
      'Delete plan',
      `Delete "${plan.name}"? Existing enrollments using this plan will also be removed.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            try {
              await api.delete(`plans/${plan.id}/`);
              setData((prev) => prev.filter((p) => p.id !== plan.id));
              setMessage(`Deleted "${plan.name}".`);
            } catch (err) {
              setError(errorText(err, 'Could not delete plan.'));
            }
          },
        },
      ]
    );
  };

  const renderPlanCard = ({ item }) => {
    const isActive = item.active !== false;
    const benefits = Array.isArray(item.benefits) ? item.benefits : [];

    return (
      <View style={[styles.card, Shadow.card]}>
        <View style={styles.cardHeader}>
          <View style={styles.titleArea}>
            <View style={styles.titleBadgeRow}>
              <Badge variant={tierBadgeVariant(item.tier)}>
                {titleCase(item.tier || 'silver')}
              </Badge>
              <Badge variant={isActive ? 'green' : 'slate'}>
                {isActive ? 'Active' : 'Inactive'}
              </Badge>
            </View>
            <Text style={styles.planName}>{item.name}</Text>
            <View style={styles.durationTag}>
              <Feather name="clock" size={12} color={Colors.primary} />
              <Text style={styles.durationText}>
                {item.duration_months} {item.duration_months === 1 ? 'Month' : 'Months'}
              </Text>
            </View>
          </View>
        </View>

        <View style={styles.priceContainer}>
          <Text style={styles.currencySymbol}>₹</Text>
          <Text style={styles.priceAmount}>
            {Number(item.price || 0).toLocaleString('en-IN')}
          </Text>
          <Text style={styles.priceDuration}>
            / {item.duration_months} {item.duration_months === 1 ? 'mo' : 'mos'}
          </Text>
        </View>

        {item.description ? (
          <Text style={styles.descriptionText}>{item.description}</Text>
        ) : null}

        {benefits.length > 0 ? (
          <View style={styles.benefitsBox}>
            <Text style={styles.benefitsHeading}>Included Benefits</Text>
            {benefits.map((b, idx) => (
              <View key={idx} style={styles.benefitRow}>
                <Feather name="check-circle" size={13} color={Colors.primary} />
                <Text style={styles.benefitText}>{b}</Text>
              </View>
            ))}
          </View>
        ) : null}

        <View style={styles.cardActions}>
          <Pressable
            onPress={() => openEditModal(item)}
            style={({ pressed }) => [styles.actionEditBtn, pressed && styles.pressed]}
          >
            <Feather name="edit-2" size={13} color={Colors.primaryDark} />
            <Text style={styles.actionEditText}>Edit Tier</Text>
          </Pressable>
          <Pressable
            onPress={() => confirmDelete(item)}
            style={({ pressed }) => [styles.actionDeleteBtn, pressed && styles.pressed]}
          >
            <Feather name="trash-2" size={13} color={Colors.rose} />
          </Pressable>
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
              eyebrow="Tiers & Benefits"
              title="Membership Plans"
              description="Silver, Gold, and Platinum gym subscriptions with tier benefits."
            />
          </View>
          <Pressable
            onPress={() => openCreateModal('gold')}
            style={({ pressed }) => [styles.addFab, pressed && styles.pressed]}
          >
            <Feather name="plus" size={16} color="#fff" />
            <Text style={styles.addFabText}>Add</Text>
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
          <Text style={styles.loadingText}>Loading membership plans...</Text>
        </View>
      ) : (
        <FlatList
          data={data}
          keyExtractor={(item) => String(item.id)}
          renderItem={renderPlanCard}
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
              icon={(props) => <Feather name="bar-chart-2" {...props} />}
              title="No plans found"
              description="Tap + Add above to create Silver, Gold, or Platinum subscription tiers."
            />
          }
        />
      )}

      {/* Add / Edit Plan Modal */}
      <Modal
        visible={modalVisible}
        title={editingPlan ? `Edit ${editingPlan.name}` : 'Create Membership Tier'}
        eyebrow="Subscription Package"
        onClose={() => setModalVisible(false)}
      >
        <View style={styles.modalBody}>
          {formError ? <Alert variant="error">{formError}</Alert> : null}

          <View style={styles.fieldBlock}>
            <Text style={styles.fieldLabel}>Subscription Tier</Text>
            <View style={styles.chipRow}>
              {['silver', 'gold', 'platinum'].map((tierKey) => (
                <Pressable
                  key={tierKey}
                  onPress={() =>
                    editingPlan
                      ? setForm((p) => ({ ...p, tier: tierKey }))
                      : applyPreset(tierKey)
                  }
                  style={[styles.chip, form.tier === tierKey && styles.chipActive]}
                >
                  <Text style={[styles.chipText, form.tier === tierKey && styles.chipTextActive]}>
                    {titleCase(tierKey)}
                  </Text>
                </Pressable>
              ))}
            </View>
            {!editingPlan ? (
              <Text style={styles.hintText}>
                Selecting a tier pre-fills real-life gym pricing & benefits you can customize.
              </Text>
            ) : null}
          </View>

          <Field
            label="Plan Name *"
            value={form.name}
            onChangeText={(v) => setForm((p) => ({ ...p, name: v }))}
            placeholder="e.g. Gold Performance"
          />

          <View style={styles.rowTwo}>
            <Field
              label="Price (₹) *"
              value={form.price}
              onChangeText={(v) => setForm((p) => ({ ...p, price: v }))}
              keyboardType="numeric"
              placeholder="3999"
              style={{ flex: 1 }}
            />
            <Field
              label="Duration (months) *"
              value={form.duration_months}
              onChangeText={(v) => setForm((p) => ({ ...p, duration_months: v }))}
              keyboardType="numeric"
              placeholder="3"
              style={{ flex: 1 }}
            />
          </View>

          <Field
            label="Description"
            value={form.description}
            onChangeText={(v) => setForm((p) => ({ ...p, description: v }))}
            multiline
            numberOfLines={2}
            inputStyle={{ minHeight: 56, textAlignVertical: 'top' }}
          />

          <View style={styles.fieldBlock}>
            <Text style={styles.fieldLabel}>Benefits ({form.benefits.length})</Text>
            {form.benefits.map((b, idx) => (
              <View key={idx} style={styles.benefitEditRow}>
                <Feather name="check" size={14} color={Colors.primary} />
                <Text style={styles.benefitEditText}>{b}</Text>
                <Pressable onPress={() => removeBenefit(idx)} hitSlop={8}>
                  <Feather name="x" size={15} color={Colors.rose} />
                </Pressable>
              </View>
            ))}

            <View style={styles.addBenefitRow}>
              <Field
                value={newBenefit}
                onChangeText={setNewBenefit}
                placeholder="Add benefit (e.g. Sauna access)"
                style={{ flex: 1 }}
              />
              <Pressable onPress={addBenefit} style={styles.addBenefitBtn}>
                <Feather name="plus" size={16} color="#fff" />
              </Pressable>
            </View>
          </View>

          <View style={styles.toggleRow}>
            <Text style={styles.toggleTitle}>Plan Active (available for enrollment)</Text>
            <Switch
              value={form.active}
              onValueChange={(val) => setForm((p) => ({ ...p, active: val }))}
              trackColor={{ false: Colors.border, true: Colors.primary }}
              thumbColor="#ffffff"
            />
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
              {editingPlan ? 'Update Plan' : 'Save Plan'}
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
    paddingBottom: 8,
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
    padding: 18,
    marginBottom: 14,
  },
  cardHeader: {
    marginBottom: 12,
  },
  titleArea: {
    gap: 4,
  },
  titleBadgeRow: {
    flexDirection: 'row',
    gap: 6,
    marginBottom: 4,
  },
  planName: {
    fontSize: 18,
    fontWeight: '800',
    color: Colors.text,
    letterSpacing: -0.3,
  },
  durationTag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  durationText: {
    fontSize: 12,
    fontWeight: '600',
    color: Colors.primaryDark,
  },
  priceContainer: {
    flexDirection: 'row',
    alignItems: 'baseline',
    backgroundColor: Colors.surfaceAlt,
    borderRadius: Radius.md,
    paddingVertical: 10,
    paddingHorizontal: 14,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: Colors.borderLight,
  },
  currencySymbol: {
    fontSize: 18,
    fontWeight: '700',
    color: Colors.primary,
    marginRight: 2,
  },
  priceAmount: {
    fontSize: 26,
    fontWeight: '800',
    color: Colors.text,
    letterSpacing: -0.5,
  },
  priceDuration: {
    fontSize: 13,
    color: Colors.textMuted,
    marginLeft: 6,
    fontWeight: '500',
  },
  descriptionText: {
    fontSize: 13,
    color: Colors.textSub,
    lineHeight: 20,
    marginBottom: 12,
  },
  benefitsBox: {
    backgroundColor: Colors.surfaceAlt,
    borderRadius: Radius.md,
    borderWidth: 1,
    borderColor: Colors.borderLight,
    padding: 12,
    gap: 6,
    marginBottom: 12,
  },
  benefitsHeading: {
    fontSize: 11,
    fontWeight: '800',
    textTransform: 'uppercase',
    letterSpacing: 1,
    color: Colors.primaryDark,
    marginBottom: 2,
  },
  benefitRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
  },
  benefitText: {
    flex: 1,
    fontSize: 12,
    color: Colors.textSub,
    lineHeight: 17,
  },
  cardActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 8,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: Colors.borderLight,
  },
  actionEditBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: Colors.primaryLight,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: Radius.sm,
  },
  actionEditText: {
    fontSize: 12,
    fontWeight: '700',
    color: Colors.primaryDark,
  },
  actionDeleteBtn: {
    backgroundColor: Colors.roseBg,
    padding: 8,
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
    gap: 14,
    paddingBottom: 24,
  },
  fieldBlock: {
    gap: 6,
  },
  fieldLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: Colors.textSub,
  },
  hintText: {
    fontSize: 11,
    color: Colors.textMuted,
  },
  chipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  chip: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: Radius.pill,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.surfaceAlt,
  },
  chipActive: {
    backgroundColor: Colors.primary,
    borderColor: Colors.primary,
  },
  chipText: {
    fontSize: 12,
    fontWeight: '700',
    color: Colors.textSub,
  },
  chipTextActive: {
    color: '#fff',
  },
  rowTwo: {
    flexDirection: 'row',
    gap: 8,
  },
  benefitEditRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: Colors.surfaceAlt,
    borderRadius: Radius.md,
    borderWidth: 1,
    borderColor: Colors.borderLight,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  benefitEditText: {
    flex: 1,
    fontSize: 12,
    color: Colors.text,
  },
  addBenefitRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 4,
  },
  addBenefitBtn: {
    width: 42,
    height: 42,
    borderRadius: Radius.md,
    backgroundColor: Colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  toggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: Colors.surfaceAlt,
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
  modalActions: {
    flexDirection: 'row',
    gap: 10,
  },
  pressed: {
    opacity: 0.75,
  },
});

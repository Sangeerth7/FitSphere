import { useCallback, useEffect, useMemo, useState } from 'react';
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
import Field from '../../components/ui/Field';
import Modal from '../../components/ui/Modal';
import PageHeader from '../../components/ui/PageHeader';
import EmptyState from '../../components/ui/EmptyState';
import Alert from '../../components/ui/Alert';
import { fetchAll } from '../../services/lists';
import api from '../../services/api';
import { errorText, formatDate, titleCase } from '../../utils/response';

const STATUS_OPTIONS = ['pending_payment', 'active', 'expired', 'cancelled'];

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

function statusBadgeVariant(status) {
  switch ((status || '').toLowerCase()) {
    case 'active':
      return 'green';
    case 'expired':
      return 'slate';
    case 'cancelled':
      return 'rose';
    default:
      return 'amber';
  }
}

export default function EnrollmentsScreen() {
  const router = useRouter();
  const [data, setData] = useState([]);
  const [members, setMembers] = useState([]);
  const [plans, setPlans] = useState([]);
  const [filter, setFilter] = useState('all');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  // Create modal
  const [modalVisible, setModalVisible] = useState(false);
  const [selectedMemberId, setSelectedMemberId] = useState('');
  const [selectedPlanId, setSelectedPlanId] = useState('');
  const [startDate, setStartDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [discountAmount, setDiscountAmount] = useState('0');
  const [gstRate, setGstRate] = useState('18');
  const [status, setStatus] = useState('pending_payment');
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');

  const loadAll = useCallback(async () => {
    try {
      const [enrRows, memRows, planRows] = await Promise.all([
        fetchAll('enrollments/'),
        fetchAll('members/'),
        fetchAll('plans/'),
      ]);
      setData(enrRows);
      setMembers(memRows);
      setPlans(planRows);
      setError('');
    } catch (err) {
      setError(errorText(err, 'Failed to fetch enrollments.'));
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

  const visibleData = useMemo(() => {
    if (filter === 'all') return data;
    return data.filter((item) => (item.status || '').toLowerCase() === filter);
  }, [data, filter]);

  const selectedPlan = useMemo(
    () => plans.find((p) => String(p.id) === String(selectedPlanId)),
    [plans, selectedPlanId]
  );

  const estimatedEndDate = useMemo(() => {
    if (!startDate || !selectedPlan) return '';
    const d = new Date(`${startDate}T00:00:00`);
    if (Number.isNaN(d.getTime())) return '';
    d.setMonth(d.getMonth() + Number(selectedPlan.duration_months || 1));
    return d.toISOString().slice(0, 10);
  }, [startDate, selectedPlan]);

  const openCreateModal = () => {
    setFormError('');
    setSelectedMemberId(members[0] ? String(members[0].id) : '');
    const activePlans = plans.filter((p) => p.active !== false);
    setSelectedPlanId(activePlans[0] ? String(activePlans[0].id) : plans[0] ? String(plans[0].id) : '');
    setStartDate(new Date().toISOString().slice(0, 10));
    setDiscountAmount('0');
    setGstRate('18');
    setStatus('pending_payment');
    setModalVisible(true);
  };

  const billingPreview = useMemo(() => {
    if (!selectedPlan) return null;
    const subtotal = Number(selectedPlan.price || 0);
    const discount = Math.max(0, parseFloat(discountAmount) || 0);
    const taxable = Math.max(0, subtotal - discount);
    const rate = Math.max(0, parseFloat(gstRate) || 0);
    const gst = +(taxable * (rate / 100)).toFixed(2);
    return { subtotal, discount, rate, gst, total: +(taxable + gst).toFixed(2) };
  }, [selectedPlan, discountAmount, gstRate]);

  const handleEnroll = async () => {
    setFormError('');
    if (!selectedMemberId) {
      setFormError('Select a member.');
      return;
    }
    if (!selectedPlanId) {
      setFormError('Select a subscription plan.');
      return;
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(startDate.trim())) {
      setFormError('Enter start date as YYYY-MM-DD.');
      return;
    }

    setSaving(true);
    setError('');
    setMessage('');
    try {
      const { data: created } = await api.post('enrollments/', {
        member: Number(selectedMemberId),
        plan: Number(selectedPlanId),
        start_date: startDate.trim(),
        discount_amount: (parseFloat(discountAmount) || 0).toFixed(2),
        gst_rate: (parseFloat(gstRate) || 0).toFixed(2),
        status,
      });
      setData((prev) => [created, ...prev]);
      setMessage(`Enrolled ${created.member_name || 'member'} into ${created.plan_name}.`);
      setModalVisible(false);
    } catch (err) {
      setFormError(errorText(err, 'Could not create enrollment.'));
    } finally {
      setSaving(false);
    }
  };

  const handleRenew = async (item) => {
    setError('');
    setMessage('');
    try {
      const { data: renewed } = await api.post(`enrollments/${item.id}/renew/`);
      setData((prev) => [renewed, ...prev]);
      setMessage(`Renewed ${item.member_name} starting ${formatDate(renewed.start_date)}.`);
    } catch (err) {
      setError(errorText(err, 'Could not renew enrollment.'));
    }
  };

  const cycleStatus = async (item, nextStatus) => {
    try {
      const { data: updated } = await api.patch(`enrollments/${item.id}/`, { status: nextStatus });
      setData((prev) => prev.map((e) => (e.id === item.id ? updated : e)));
      setMessage(`Updated ${item.member_name}'s enrollment to ${titleCase(nextStatus)}.`);
    } catch (err) {
      setError(errorText(err, 'Could not update enrollment status.'));
    }
  };

  const confirmDelete = (item) => {
    RNAlert.alert(
      'Delete enrollment',
      `Remove ${item.plan_name} enrollment for ${item.member_name}?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            try {
              await api.delete(`enrollments/${item.id}/`);
              setData((prev) => prev.filter((e) => e.id !== item.id));
              setMessage('Enrollment deleted.');
            } catch (err) {
              setError(errorText(err, 'Could not delete enrollment.'));
            }
          },
        },
      ]
    );
  };

  const renderCard = ({ item }) => (
    <View style={[styles.card, Shadow.card]}>
      <View style={styles.cardHeader}>
        <View style={{ flex: 1 }}>
          <Text style={styles.memberName}>{item.member_name || `Member #${item.member}`}</Text>
          <View style={styles.planTitleRow}>
            {item.plan_tier ? (
              <Badge variant={tierBadgeVariant(item.plan_tier)}>
                {titleCase(item.plan_tier)}
              </Badge>
            ) : null}
            <Text style={styles.planName}>{item.plan_name || 'Membership'}</Text>
          </View>
        </View>
        <Badge variant={statusBadgeVariant(item.status)}>
          {titleCase(item.status || 'active')}
        </Badge>
      </View>

      <View style={styles.metaStrip}>
        <View style={styles.metaCell}>
          <Text style={styles.metaLabel}>Start → End</Text>
          <Text style={styles.metaVal}>
            {formatDate(item.start_date)} – {formatDate(item.end_date)}
          </Text>
        </View>
        <View style={styles.metaCell}>
          <Text style={styles.metaLabel}>Total (GST)</Text>
          <Text style={styles.metaValPrice}>
            ₹{Number(item.total_amount ?? item.plan_price ?? 0).toLocaleString('en-IN')}
          </Text>
        </View>
        <View style={styles.metaCell}>
          <Text style={styles.metaLabel}>Due</Text>
          <Text
            style={[
              styles.metaVal,
              Number(item.due_amount || 0) > 0 && { color: Colors.amber },
            ]}
          >
            ₹{Number(item.due_amount || 0).toLocaleString('en-IN')}
          </Text>
        </View>
      </View>

      <View style={styles.cardFooter}>
        <View style={styles.statusBtnsRow}>
          <Pressable
            onPress={() => handleRenew(item)}
            style={({ pressed }) => [
              styles.statusChipBtn,
              { borderColor: Colors.primary, backgroundColor: Colors.primaryLight },
              pressed && styles.pressed,
            ]}
          >
            <Text style={[styles.statusChipText, { color: Colors.primaryDark }]}>Renew</Text>
          </Pressable>
          {STATUS_OPTIONS.filter((s) => s !== item.status).map((s) => (
            <Pressable
              key={s}
              onPress={() => cycleStatus(item, s)}
              style={({ pressed }) => [styles.statusChipBtn, pressed && styles.pressed]}
            >
              <Text style={styles.statusChipText}>Set {titleCase(s)}</Text>
            </Pressable>
          ))}
        </View>
        <Pressable
          onPress={() => confirmDelete(item)}
          style={({ pressed }) => [styles.deleteBtn, pressed && styles.pressed]}
        >
          <Feather name="trash-2" size={14} color={Colors.rose} />
        </Pressable>
      </View>
    </View>
  );

  return (
    <SafeAreaView edges={['top']} style={styles.safeArea}>
      <View style={styles.headerContainer}>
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
              eyebrow="Subscriptions"
              title="Enrollments"
              description="Enroll members into Silver, Gold, or Platinum plans."
            />
          </View>
          <Pressable
            onPress={openCreateModal}
            style={({ pressed }) => [styles.addFab, pressed && styles.pressed]}
          >
            <Feather name="plus" size={16} color="#fff" />
            <Text style={styles.addFabText}>Enroll</Text>
          </Pressable>
        </View>

        <View style={styles.filterRow}>
          {['all', ...STATUS_OPTIONS].map((f) => (
            <Pressable
              key={f}
              onPress={() => setFilter(f)}
              style={[styles.filterChip, filter === f && styles.filterChipActive]}
            >
              <Text style={[styles.filterText, filter === f && styles.filterTextActive]}>
                {titleCase(f)}
              </Text>
            </Pressable>
          ))}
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
          <Text style={styles.loadingText}>Loading enrollments...</Text>
        </View>
      ) : (
        <FlatList
          data={visibleData}
          keyExtractor={(item) => String(item.id)}
          renderItem={renderCard}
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
              icon={(props) => <Feather name="clipboard" {...props} />}
              title="No enrollments found"
              description="Tap + Enroll above to assign a Silver, Gold, or Platinum plan to a member."
            />
          }
        />
      )}

      {/* Enroll Modal */}
      <Modal
        visible={modalVisible}
        title="New Enrollment"
        eyebrow="Membership Subscription"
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
                  onPress={() => setSelectedMemberId(String(m.id))}
                  style={[
                    styles.selectChip,
                    String(selectedMemberId) === String(m.id) && styles.selectChipActive,
                  ]}
                >
                  <Text
                    style={[
                      styles.selectChipText,
                      String(selectedMemberId) === String(m.id) && styles.selectChipTextActive,
                    ]}
                  >
                    {m.username || `Member #${m.id}`}
                  </Text>
                </Pressable>
              ))}
            </View>
          </View>

          <View style={styles.fieldBlock}>
            <Text style={styles.fieldLabel}>Select Subscription Plan *</Text>
            <View style={styles.plansStack}>
              {plans.map((p) => {
                const active = String(selectedPlanId) === String(p.id);
                return (
                  <Pressable
                    key={p.id}
                    onPress={() => setSelectedPlanId(String(p.id))}
                    style={[styles.planOption, active && styles.planOptionActive]}
                  >
                    <View style={{ flex: 1 }}>
                      <View style={styles.planOptionTop}>
                        <Badge variant={tierBadgeVariant(p.tier)}>{titleCase(p.tier || 'silver')}</Badge>
                        <Text style={styles.planOptionTitle}>{p.name}</Text>
                      </View>
                      <Text style={styles.planOptionSub}>
                        ₹{Number(p.price).toLocaleString('en-IN')} · {p.duration_months} mo
                      </Text>
                    </View>
                    {active ? <Feather name="check-circle" size={18} color={Colors.primary} /> : null}
                  </Pressable>
                );
              })}
            </View>
          </View>

          <Field
            label="Start Date (YYYY-MM-DD) *"
            value={startDate}
            onChangeText={setStartDate}
            placeholder="2026-11-25"
          />

          <View style={{ flexDirection: 'row', gap: 10 }}>
            <Field
              label="Discount (₹)"
              value={discountAmount}
              onChangeText={setDiscountAmount}
              keyboardType="numeric"
              style={{ flex: 1 }}
            />
            <Field
              label="GST (%)"
              value={gstRate}
              onChangeText={setGstRate}
              keyboardType="numeric"
              style={{ flex: 1 }}
            />
          </View>

          <View style={styles.fieldBlock}>
            <Text style={styles.fieldLabel}>Initial Status</Text>
            <View style={styles.chipRow}>
              {['pending_payment', 'active'].map((s) => (
                <Pressable
                  key={s}
                  onPress={() => setStatus(s)}
                  style={[styles.selectChip, status === s && styles.selectChipActive]}
                >
                  <Text style={[styles.selectChipText, status === s && styles.selectChipTextActive]}>
                    {titleCase(s)}
                  </Text>
                </Pressable>
              ))}
            </View>
          </View>

          {billingPreview ? (
            <View style={styles.endPreview}>
              <Feather name="file-text" size={14} color={Colors.primaryDark} />
              <Text style={styles.endPreviewText}>
                Subtotal ₹{billingPreview.subtotal} − ₹{billingPreview.discount} + GST ({billingPreview.rate}%) = ₹{billingPreview.total}
              </Text>
            </View>
          ) : null}

          {estimatedEndDate ? (
            <View style={styles.endPreview}>
              <Feather name="calendar" size={14} color={Colors.primaryDark} />
              <Text style={styles.endPreviewText}>
                Calculated End Date: {formatDate(estimatedEndDate)}
              </Text>
            </View>
          ) : null}

          <View style={styles.modalActions}>
            <Button variant="secondary" onPress={() => setModalVisible(false)} style={{ flex: 1 }}>
              Cancel
            </Button>
            <Button onPress={handleEnroll} loading={saving} style={{ flex: 1 }}>
              Confirm Enroll
            </Button>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: Colors.bg },
  headerContainer: { paddingHorizontal: 18, paddingTop: 16, paddingBottom: 8 },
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
  filterRow: { flexDirection: 'row', gap: 8, marginTop: 12 },
  filterChip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: Radius.pill,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  filterChipActive: { backgroundColor: Colors.primary, borderColor: Colors.primary },
  filterText: { fontSize: 12, fontWeight: '700', color: Colors.textSub },
  filterTextActive: { color: '#fff' },
  alertContainer: { paddingHorizontal: 18, marginBottom: 8 },
  listContent: { paddingHorizontal: 18, paddingTop: 8, paddingBottom: 36 },
  card: {
    backgroundColor: Colors.surface,
    borderRadius: Radius.lg,
    borderWidth: 1,
    borderColor: Colors.border,
    padding: 16,
    marginBottom: 12,
    gap: 12,
  },
  cardHeader: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 10 },
  memberName: { fontSize: 16, fontWeight: '800', color: Colors.text },
  planTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 4 },
  planName: { fontSize: 13, fontWeight: '600', color: Colors.textSub },
  metaStrip: {
    flexDirection: 'row',
    backgroundColor: Colors.surfaceAlt,
    borderRadius: Radius.md,
    borderWidth: 1,
    borderColor: Colors.borderLight,
    paddingVertical: 10,
    paddingHorizontal: 8,
  },
  metaCell: { flex: 1, alignItems: 'center' },
  metaLabel: { fontSize: 10, fontWeight: '700', textTransform: 'uppercase', color: Colors.textFaint },
  metaVal: { fontSize: 12, fontWeight: '700', color: Colors.text, marginTop: 2 },
  metaValPrice: { fontSize: 13, fontWeight: '800', color: Colors.primaryDark, marginTop: 2 },
  cardFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: Colors.borderLight,
  },
  statusBtnsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, flex: 1 },
  statusChipBtn: {
    backgroundColor: Colors.surfaceAlt,
    borderWidth: 1,
    borderColor: Colors.border,
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: Radius.sm,
  },
  statusChipText: { fontSize: 11, fontWeight: '700', color: Colors.textSub },
  deleteBtn: { backgroundColor: Colors.roseBg, padding: 8, borderRadius: Radius.sm, marginLeft: 8 },
  centerContainer: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 32 },
  loadingText: { marginTop: 12, fontSize: 13, color: Colors.textMuted },
  modalBody: { gap: 14, paddingBottom: 24 },
  fieldBlock: { gap: 6 },
  fieldLabel: { fontSize: 12, fontWeight: '700', color: Colors.textSub },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  selectChip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: Radius.pill,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.surfaceAlt,
  },
  selectChipActive: { backgroundColor: Colors.primary, borderColor: Colors.primary },
  selectChipText: { fontSize: 12, fontWeight: '700', color: Colors.textSub },
  selectChipTextActive: { color: '#fff' },
  plansStack: { gap: 8 },
  planOption: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.surfaceAlt,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: Radius.md,
    padding: 12,
  },
  planOptionActive: { borderColor: Colors.primary, backgroundColor: Colors.primaryLight },
  planOptionTop: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  planOptionTitle: { fontSize: 14, fontWeight: '700', color: Colors.text },
  planOptionSub: { fontSize: 12, color: Colors.textMuted, marginTop: 4 },
  endPreview: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: Colors.primaryLight,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: Radius.md,
  },
  endPreviewText: { fontSize: 12, fontWeight: '700', color: Colors.primaryDark },
  modalActions: { flexDirection: 'row', gap: 10 },
  pressed: { opacity: 0.75 },
});

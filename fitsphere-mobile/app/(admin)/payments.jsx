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

const METHODS = ['upi', 'card', 'cash'];
const STATUSES = ['paid', 'pending', 'failed'];

function statusBadgeVariant(status) {
  switch ((status || '').toLowerCase()) {
    case 'paid':
      return 'green';
    case 'pending':
      return 'amber';
    case 'failed':
      return 'rose';
    default:
      return 'slate';
  }
}

export default function PaymentsScreen() {
  const router = useRouter();
  const [data, setData] = useState([]);
  const [enrollments, setEnrollments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  // Create modal state
  const [modalVisible, setModalVisible] = useState(false);
  const [enrollmentId, setEnrollmentId] = useState('');
  const [amount, setAmount] = useState('');
  const [method, setMethod] = useState('upi');
  const [status, setStatus] = useState('paid');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');

  // Receipt modal
  const [receipt, setReceipt] = useState(null);

  const loadAll = useCallback(async () => {
    try {
      const [payRows, enrRows] = await Promise.all([
        fetchAll('payments/'),
        fetchAll('enrollments/'),
      ]);
      setData(payRows);
      setEnrollments(enrRows);
      setError('');
    } catch (err) {
      setError(errorText(err, 'Failed to fetch payments.'));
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

  const totals = useMemo(() => {
    const paid = data
      .filter((p) => p.status === 'paid')
      .reduce((sum, p) => sum + (parseFloat(p.amount) || 0), 0);
    const pending = data
      .filter((p) => p.status === 'pending')
      .reduce((sum, p) => sum + (parseFloat(p.amount) || 0), 0);
    return { paid, pending };
  }, [data]);

  const selectedEnrollment = useMemo(
    () => enrollments.find((e) => String(e.id) === String(enrollmentId)),
    [enrollments, enrollmentId]
  );

  const openCreateModal = () => {
    setFormError('');
    const target = enrollments.find((e) => Number(e.due_amount || 0) > 0) || enrollments[0];
    setEnrollmentId(target ? String(target.id) : '');
    setAmount(target?.due_amount ? String(target.due_amount) : '');
    setMethod('upi');
    setStatus('paid');
    setNotes('');
    setModalVisible(true);
  };

  const handleSelectEnrollment = (enr) => {
    setEnrollmentId(String(enr.id));
    setAmount(enr.due_amount ? String(enr.due_amount) : '');
  };

  const handleCreate = async () => {
    setFormError('');
    if (!enrollmentId) {
      setFormError('Choose an enrollment first.');
      return;
    }
    setSaving(true);
    setError('');
    setMessage('');
    try {
      const payload = {
        enrollment: Number(enrollmentId),
        payment_method: method,
        status,
        notes: notes.trim(),
      };
      if (amount.trim() && parseFloat(amount) > 0) {
        payload.amount = parseFloat(amount).toFixed(2);
      }
      const { data: created } = await api.post('payments/', payload);
      setMessage(`Recorded ₹${created.amount} payment for ${created.member_name}.`);
      setModalVisible(false);
      await loadAll();
    } catch (err) {
      setFormError(errorText(err, 'Could not record payment.'));
    } finally {
      setSaving(false);
    }
  };

  const updatePaymentStatus = async (item, nextStatus) => {
    try {
      if (nextStatus === 'paid') {
        const { data: approved } = await api.post(`payments/${item.id}/mark-paid/`);
        setMessage(`Approved ₹${approved.amount} (${approved.receipt_number || 'Paid'}).`);
      } else {
        await api.patch(`payments/${item.id}/`, { status: nextStatus });
        setMessage(`Marked ${item.member_name}'s payment as ${titleCase(nextStatus)}.`);
      }
      await loadAll();
    } catch (err) {
      setError(errorText(err, 'Could not update payment status.'));
    }
  };

  const openReceipt = async (item) => {
    setError('');
    try {
      const { data: rec } = await api.get(`payments/${item.id}/receipt/`);
      setReceipt(rec);
    } catch (err) {
      setError(errorText(err, 'Could not load receipt.'));
    }
  };

  const confirmDelete = (item) => {
    RNAlert.alert('Delete payment', `Remove ₹${item.amount} record for ${item.member_name}?`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          try {
            await api.delete(`payments/${item.id}/`);
            setData((prev) => prev.filter((p) => p.id !== item.id));
            setMessage('Payment record removed.');
          } catch (err) {
            setError(errorText(err, 'Could not delete payment.'));
          }
        },
      },
    ]);
  };

  const renderCard = ({ item }) => (
    <View style={[styles.card, Shadow.card]}>
      <View style={styles.cardHeader}>
        <View style={{ flex: 1 }}>
          <Text style={styles.memberName}>{item.member_name || `Enrollment #${item.enrollment}`}</Text>
          <Text style={styles.planName}>
            {item.plan_name || 'Membership'}
            {item.receipt_number ? ` · ${item.receipt_number}` : ''}
          </Text>
        </View>
        <Badge variant={statusBadgeVariant(item.status)}>
          {titleCase(item.status || 'paid')}
        </Badge>
      </View>

      <View style={styles.metaRow}>
        <View>
          <Text style={styles.amountText}>
            ₹{Number(item.amount || 0).toLocaleString('en-IN')}
          </Text>
          {Number(item.enrollment_due || 0) > 0 ? (
            <Text style={styles.dueText}>
              Due: ₹{Number(item.enrollment_due).toLocaleString('en-IN')}
            </Text>
          ) : null}
        </View>
        <View style={styles.methodDateRow}>
          <Badge variant="sky">{(item.payment_method || 'UPI').toUpperCase()}</Badge>
          <Text style={styles.dateText}>{formatDate(item.payment_date || item.created_at)}</Text>
        </View>
      </View>

      <View style={styles.cardFooter}>
        <View style={styles.statusActions}>
          {STATUSES.filter((s) => s !== item.status).map((s) => (
            <Pressable
              key={s}
              onPress={() => updatePaymentStatus(item, s)}
              style={({ pressed }) => [
                styles.smallBtn,
                s === 'paid' && { borderColor: Colors.primary, backgroundColor: Colors.primaryLight },
                pressed && styles.pressed,
              ]}
            >
              <Text style={[styles.smallBtnText, s === 'paid' && { color: Colors.primaryDark }]}>
                {s === 'paid' ? 'Approve Paid' : `Mark ${titleCase(s)}`}
              </Text>
            </Pressable>
          ))}
          <Pressable
            onPress={() => openReceipt(item)}
            style={({ pressed }) => [styles.smallBtn, pressed && styles.pressed]}
          >
            <Text style={styles.smallBtnText}>Receipt</Text>
          </Pressable>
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
              eyebrow="Financials"
              title="Payments"
              description="Approve member payments, record partial dues, and view GST receipts."
            />
          </View>
          <Pressable
            onPress={openCreateModal}
            style={({ pressed }) => [styles.addFab, pressed && styles.pressed]}
          >
            <Feather name="plus" size={16} color="#fff" />
            <Text style={styles.addFabText}>Record</Text>
          </Pressable>
        </View>

        <View style={styles.summaryRow}>
          <View style={styles.summaryBox}>
            <Text style={styles.summaryLabel}>Collected</Text>
            <Text style={styles.summaryPaid}>₹{Math.round(totals.paid).toLocaleString('en-IN')}</Text>
          </View>
          <View style={styles.summaryBox}>
            <Text style={styles.summaryLabel}>Pending Approval</Text>
            <Text style={styles.summaryPending}>₹{Math.round(totals.pending).toLocaleString('en-IN')}</Text>
          </View>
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
          <Text style={styles.loadingText}>Loading payments...</Text>
        </View>
      ) : (
        <FlatList
          data={data}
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
              icon={(props) => <Feather name="credit-card" {...props} />}
              title="No payments recorded"
              description="Tap + Record above to log a payment for an enrolled member."
            />
          }
        />
      )}

      {/* Record Payment Modal */}
      <Modal
        visible={modalVisible}
        title="Record Payment"
        eyebrow="Billing Ledger"
        onClose={() => setModalVisible(false)}
      >
        <View style={styles.modalBody}>
          {formError ? <Alert variant="error">{formError}</Alert> : null}

          <View style={styles.fieldBlock}>
            <Text style={styles.fieldLabel}>Select Enrollment *</Text>
            {enrollments.length === 0 ? (
              <Text style={styles.emptyHint}>Create an enrollment first before recording payment.</Text>
            ) : (
              <View style={styles.optionsStack}>
                {enrollments.map((enr) => {
                  const active = String(enrollmentId) === String(enr.id);
                  return (
                    <Pressable
                      key={enr.id}
                      onPress={() => handleSelectEnrollment(enr)}
                      style={[styles.enrOption, active && styles.enrOptionActive]}
                    >
                      <View style={{ flex: 1 }}>
                        <Text style={styles.enrTitle}>{enr.member_name}</Text>
                        <Text style={styles.enrSub}>
                          {enr.plan_name} · Total ₹{Number(enr.total_amount ?? enr.plan_price ?? 0).toLocaleString('en-IN')} · Due ₹{Number(enr.due_amount ?? 0).toLocaleString('en-IN')}
                        </Text>
                      </View>
                      {active ? <Feather name="check-circle" size={18} color={Colors.primary} /> : null}
                    </Pressable>
                  );
                })}
              </View>
            )}
          </View>

          {selectedEnrollment ? (
            <Field
              label={`Amount (₹, Due ₹${Number(selectedEnrollment.due_amount || 0).toLocaleString('en-IN')})`}
              value={amount}
              onChangeText={setAmount}
              keyboardType="numeric"
              placeholder="Partial or full amount"
            />
          ) : null}

          <View style={styles.fieldBlock}>
            <Text style={styles.fieldLabel}>Payment Method</Text>
            <View style={styles.chipRow}>
              {METHODS.map((m) => (
                <Pressable
                  key={m}
                  onPress={() => setMethod(m)}
                  style={[styles.chip, method === m && styles.chipActive]}
                >
                  <Text style={[styles.chipText, method === m && styles.chipTextActive]}>
                    {m.toUpperCase()}
                  </Text>
                </Pressable>
              ))}
            </View>
          </View>

          <View style={styles.fieldBlock}>
            <Text style={styles.fieldLabel}>Status</Text>
            <View style={styles.chipRow}>
              {STATUSES.map((s) => (
                <Pressable
                  key={s}
                  onPress={() => setStatus(s)}
                  style={[styles.chip, status === s && styles.chipActive]}
                >
                  <Text style={[styles.chipText, status === s && styles.chipTextActive]}>
                    {titleCase(s)}
                  </Text>
                </Pressable>
              ))}
            </View>
          </View>

          <Field
            label="Notes (optional)"
            value={notes}
            onChangeText={setNotes}
            placeholder="Installment / UPI ref"
          />

          <View style={styles.modalActions}>
            <Button variant="secondary" onPress={() => setModalVisible(false)} style={{ flex: 1 }}>
              Cancel
            </Button>
            <Button onPress={handleCreate} loading={saving} style={{ flex: 1 }}>
              Save Payment
            </Button>
          </View>
        </View>
      </Modal>

      {/* Receipt Modal */}
      <Modal
        visible={Boolean(receipt)}
        title={receipt?.receipt_number || 'Payment Receipt'}
        eyebrow={receipt?.transaction_id || 'Invoice Details'}
        onClose={() => setReceipt(null)}
      >
        {receipt ? (
          <View style={styles.modalBody}>
            <View style={styles.receiptBox}>
              <View style={styles.receiptRow}><Text style={styles.receiptKey}>Member</Text><Text style={styles.receiptVal}>{receipt.member}</Text></View>
              <View style={styles.receiptRow}><Text style={styles.receiptKey}>Plan</Text><Text style={styles.receiptVal}>{receipt.plan} ({titleCase(receipt.plan_tier)})</Text></View>
              <View style={styles.receiptRow}><Text style={styles.receiptKey}>Subtotal</Text><Text style={styles.receiptVal}>₹{Number(receipt.subtotal_amount).toLocaleString('en-IN')}</Text></View>
              <View style={styles.receiptRow}><Text style={styles.receiptKey}>Discount</Text><Text style={styles.receiptVal}>−₹{Number(receipt.discount_amount).toLocaleString('en-IN')}</Text></View>
              <View style={styles.receiptRow}><Text style={styles.receiptKey}>GST ({receipt.gst_rate}%)</Text><Text style={styles.receiptVal}>+₹{Number(receipt.gst_amount).toLocaleString('en-IN')}</Text></View>
              <View style={styles.receiptRow}><Text style={styles.receiptKey}>Invoice Total</Text><Text style={styles.receiptVal}>₹{Number(receipt.total_amount).toLocaleString('en-IN')}</Text></View>
              <View style={styles.receiptRow}><Text style={styles.receiptKey}>Amount Paid</Text><Text style={[styles.receiptVal, { color: Colors.primaryDark }]}>₹{Number(receipt.amount_paid).toLocaleString('en-IN')}</Text></View>
              <View style={styles.receiptRow}><Text style={styles.receiptKey}>Due Remaining</Text><Text style={[styles.receiptVal, { color: Colors.amber }]}>₹{Number(receipt.due_remaining).toLocaleString('en-IN')}</Text></View>
            </View>
            <Button onPress={() => setReceipt(null)}>Close</Button>
          </View>
        ) : null}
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
  summaryRow: { flexDirection: 'row', gap: 10, marginTop: 12 },
  summaryBox: {
    flex: 1,
    backgroundColor: Colors.surface,
    borderRadius: Radius.md,
    borderWidth: 1,
    borderColor: Colors.border,
    padding: 12,
  },
  summaryLabel: { fontSize: 11, fontWeight: '700', color: Colors.textFaint, textTransform: 'uppercase' },
  summaryPaid: { fontSize: 18, fontWeight: '800', color: Colors.primaryDark, marginTop: 2 },
  summaryPending: { fontSize: 18, fontWeight: '800', color: Colors.amber, marginTop: 2 },
  alertContainer: { paddingHorizontal: 18, marginBottom: 8 },
  listContent: { paddingHorizontal: 18, paddingTop: 8, paddingBottom: 36 },
  card: {
    backgroundColor: Colors.surface,
    borderRadius: Radius.lg,
    borderWidth: 1,
    borderColor: Colors.border,
    padding: 16,
    marginBottom: 12,
    gap: 10,
  },
  cardHeader: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 8 },
  memberName: { fontSize: 16, fontWeight: '800', color: Colors.text },
  planName: { fontSize: 12, color: Colors.textMuted, marginTop: 2 },
  metaRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  amountText: { fontSize: 18, fontWeight: '800', color: Colors.primaryDark },
  dueText: { fontSize: 11, fontWeight: '700', color: Colors.amber, marginTop: 2 },
  methodDateRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  dateText: { fontSize: 12, color: Colors.textMuted },
  cardFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: Colors.borderLight,
  },
  statusActions: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, flex: 1 },
  smallBtn: {
    backgroundColor: Colors.surfaceAlt,
    borderWidth: 1,
    borderColor: Colors.border,
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: Radius.sm,
  },
  smallBtnText: { fontSize: 11, fontWeight: '700', color: Colors.textSub },
  deleteBtn: { backgroundColor: Colors.roseBg, padding: 8, borderRadius: Radius.sm },
  centerContainer: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 32 },
  loadingText: { marginTop: 12, fontSize: 13, color: Colors.textMuted },
  modalBody: { gap: 14, paddingBottom: 24 },
  fieldBlock: { gap: 6 },
  fieldLabel: { fontSize: 12, fontWeight: '700', color: Colors.textSub },
  emptyHint: { fontSize: 12, color: Colors.amber },
  optionsStack: { gap: 8 },
  enrOption: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.surfaceAlt,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: Radius.md,
    padding: 12,
  },
  enrOptionActive: { borderColor: Colors.primary, backgroundColor: Colors.primaryLight },
  enrTitle: { fontSize: 14, fontWeight: '700', color: Colors.text },
  enrSub: { fontSize: 12, color: Colors.textMuted, marginTop: 2 },
  chipRow: { flexDirection: 'row', gap: 8 },
  chip: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 8,
    borderRadius: Radius.md,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.surfaceAlt,
  },
  chipActive: { backgroundColor: Colors.primary, borderColor: Colors.primary },
  chipText: { fontSize: 12, fontWeight: '700', color: Colors.textSub },
  chipTextActive: { color: '#fff' },
  modalActions: { flexDirection: 'row', gap: 10 },
  receiptBox: {
    backgroundColor: Colors.surfaceAlt,
    borderRadius: Radius.md,
    borderWidth: 1,
    borderColor: Colors.borderLight,
    padding: 14,
    gap: 8,
  },
  receiptRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  receiptKey: { fontSize: 12, color: Colors.textMuted },
  receiptVal: { fontSize: 13, fontWeight: '700', color: Colors.text },
  pressed: { opacity: 0.75 },
});

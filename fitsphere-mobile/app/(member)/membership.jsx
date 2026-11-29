import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Feather } from '@expo/vector-icons';
import PageHeader from '../../components/ui/PageHeader';
import Badge from '../../components/ui/Badge';
import Button from '../../components/ui/Button';
import Field from '../../components/ui/Field';
import Alert from '../../components/ui/Alert';
import Modal from '../../components/ui/Modal';
import EmptyState from '../../components/ui/EmptyState';
import api from '../../services/api';
import { fetchAll } from '../../services/lists';
import { getMemberId } from '../../utils/auth';
import { errorText, formatDate, titleCase } from '../../utils/response';
import { Colors, Radius, Shadow } from '../../constants/theme';

const PAYMENT_METHODS = ['upi', 'card', 'cash'];

function getTierVariant(tier) {
  const t = String(tier || '').toLowerCase();
  if (t === 'platinum') return 'violet';
  if (t === 'gold') return 'amber';
  return 'slate';
}

function getBadgeVariant(status) {
  const s = String(status || '').toLowerCase();
  if (s === 'active' || s === 'paid') return 'green';
  if (s === 'expired' || s === 'failed' || s === 'cancelled') return 'rose';
  if (s === 'pending' || s === 'pending_payment') return 'amber';
  return 'slate';
}

function computeProgress(startDate, endDate) {
  if (!startDate || !endDate) return null;
  const start = new Date(`${String(startDate).slice(0, 10)}T00:00:00`);
  const end = new Date(`${String(endDate).slice(0, 10)}T00:00:00`);
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) return null;

  const totalDays = Math.max(1, Math.round((end - start) / 86400000));
  const remainingDays = Math.max(0, Math.round((end - today) / 86400000));
  const elapsedDays = Math.min(totalDays, Math.max(0, Math.round((today - start) / 86400000)));
  const pct = Math.min(100, Math.max(0, Math.round((elapsedDays / totalDays) * 100)));

  return { totalDays, remainingDays, pct };
}

export default function Membership() {
  const router = useRouter();
  const [enrollments, setEnrollments] = useState([]);
  const [payments, setPayments] = useState([]);
  const [availablePlans, setAvailablePlans] = useState([]);
  const [memberId, setMemberId] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  // Self-enroll / payment modal
  const [selectedPlan, setSelectedPlan] = useState(null);
  const [payEnrollment, setPayEnrollment] = useState(null);
  const [payAmount, setPayAmount] = useState('');
  const [paymentMethod, setPaymentMethod] = useState('upi');
  const [submitting, setSubmitting] = useState(false);
  const [renewing, setRenewing] = useState(false);
  const [modalError, setModalError] = useState('');
  const [receipt, setReceipt] = useState(null);

  const loadData = useCallback(async () => {
    setError('');
    try {
      const [enrollmentRows, paymentRows, planRows, storedMemberId] = await Promise.all([
        fetchAll('enrollments/'),
        fetchAll('payments/'),
        fetchAll('plans/'),
        getMemberId(),
      ]);
      setEnrollments(enrollmentRows || []);
      setPayments(paymentRows || []);
      setAvailablePlans((planRows || []).filter((p) => p.active !== false));

      if (storedMemberId) {
        setMemberId(storedMemberId);
      } else {
        const { data: me } = await api.get('me/');
        if (me?.member?.id) setMemberId(me.member.id);
      }
    } catch (err) {
      setError(errorText(err, 'Failed to load membership details.'));
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const onRefresh = () => {
    setRefreshing(true);
    loadData();
  };

  const currentEnrollment = useMemo(
    () =>
      enrollments.find((e) => e.status === 'active') ||
      enrollments.find((e) => e.status === 'pending_payment') ||
      enrollments[0] ||
      null,
    [enrollments]
  );

  const progress = useMemo(
    () => computeProgress(currentEnrollment?.start_date, currentEnrollment?.end_date),
    [currentEnrollment]
  );

  const totalPaid = useMemo(
    () =>
      payments
        .filter((p) => p.status === 'paid')
        .reduce((sum, p) => sum + (parseFloat(p.amount) || 0), 0),
    [payments]
  );

  const handleConfirmEnroll = async () => {
    if (!selectedPlan || !memberId) {
      setModalError('Your member profile is not linked yet. Ask the gym admin to set it up.');
      return;
    }
    setSubmitting(true);
    setModalError('');
    setMessage('');
    try {
      const today = new Date().toISOString().slice(0, 10);
      const { data: enrollment } = await api.post('enrollments/', {
        member: memberId,
        plan: selectedPlan.id,
        start_date: today,
      });
      await api.post('payments/', {
        enrollment: enrollment.id,
        payment_method: paymentMethod,
      });
      setMessage(
        `Submitted ${selectedPlan.name} enrollment & payment for admin approval.`
      );
      setSelectedPlan(null);
      await loadData();
    } catch (err) {
      setModalError(errorText(err, 'Could not complete enrollment. Please try again.'));
    } finally {
      setSubmitting(false);
    }
  };

  const handlePayDue = async () => {
    if (!payEnrollment) return;
    setSubmitting(true);
    setModalError('');
    setMessage('');
    try {
      const payload = {
        enrollment: payEnrollment.id,
        payment_method: paymentMethod,
      };
      if (payAmount.trim() && parseFloat(payAmount) > 0) {
        payload.amount = parseFloat(payAmount).toFixed(2);
      }
      await api.post('payments/', payload);
      setMessage('Payment submitted as Pending for admin verification.');
      setPayEnrollment(null);
      await loadData();
    } catch (err) {
      setModalError(errorText(err, 'Could not submit payment.'));
    } finally {
      setSubmitting(false);
    }
  };

  const handleRenew = async () => {
    if (!currentEnrollment) return;
    setRenewing(true);
    setError('');
    setMessage('');
    try {
      const { data: renewed } = await api.post(`enrollments/${currentEnrollment.id}/renew/`);
      setMessage(
        `Renewal created (${formatDate(renewed.start_date)} – ${formatDate(renewed.end_date)}). Submit payment to activate.`
      );
      await loadData();
      setPayEnrollment(renewed);
      setPayAmount(String(renewed.due_amount || renewed.total_amount || ''));
    } catch (err) {
      setError(errorText(err, 'Could not renew membership.'));
    } finally {
      setRenewing(false);
    }
  };

  const openReceipt = async (payment) => {
    setError('');
    try {
      const { data: rec } = await api.get(`payments/${payment.id}/receipt/`);
      setReceipt(rec);
    } catch (err) {
      setError(errorText(err, 'Unable to load receipt.'));
    }
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <ScrollView
        contentContainerStyle={styles.scroll}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={[Colors.primary]} />
        }
      >
        <View style={styles.navRow}>
          <Pressable onPress={() => router.back()} style={styles.backBtn} hitSlop={8}>
            <Feather name="arrow-left" size={20} color={Colors.text} />
            <Text style={styles.backText}>Dashboard</Text>
          </Pressable>
        </View>

        <PageHeader
          eyebrow="MEMBERSHIP"
          title="My Membership"
          description="Track your tier, GST billing & due balance, renewals, and receipts"
        />

        {message ? <Alert variant="success">{message}</Alert> : null}
        {error ? <Alert variant="error">{error}</Alert> : null}

        {loading && !refreshing ? (
          <View style={styles.center}>
            <ActivityIndicator size="large" color={Colors.primary} />
            <Text style={styles.loadingText}>Loading membership details...</Text>
          </View>
        ) : (
          <>
            {/* Active / Pending Subscription Card */}
            <View style={styles.section}>
              <Text style={styles.sectionTitle}>Current Subscription</Text>
              {currentEnrollment ? (
                <View style={[styles.planCard, Shadow.card]}>
                  <View style={styles.planHeader}>
                    <View style={styles.planHeaderLeft}>
                      <View style={styles.planIconBox}>
                        <Feather name="award" size={22} color={Colors.primary} />
                      </View>
                      <View style={{ flex: 1 }}>
                        <View style={styles.tierRow}>
                          {currentEnrollment.plan_tier ? (
                            <Badge variant={getTierVariant(currentEnrollment.plan_tier)}>
                              {titleCase(currentEnrollment.plan_tier)}
                            </Badge>
                          ) : null}
                          <Badge variant={getBadgeVariant(currentEnrollment.status)}>
                            {titleCase(currentEnrollment.status)}
                          </Badge>
                        </View>
                        <Text style={styles.planTitle}>{currentEnrollment.plan_name}</Text>
                        <Text style={styles.planDuration}>
                          {formatDate(currentEnrollment.start_date)} – {formatDate(currentEnrollment.end_date)}
                        </Text>
                      </View>
                    </View>
                  </View>

                  {currentEnrollment.status === 'pending_payment' ? (
                    <Alert variant="warning">
                      Awaiting payment confirmation by admin before check-in activates.
                    </Alert>
                  ) : null}

                  {/* Validity Progress Bar */}
                  {progress && currentEnrollment.status === 'active' ? (
                    <View style={styles.validityBox}>
                      <View style={styles.validityTop}>
                        <Text style={styles.validityLabel}>Membership Validity</Text>
                        <Text
                          style={[
                            styles.daysLeftText,
                            progress.remainingDays <= 7 && { color: Colors.amber },
                          ]}
                        >
                          {progress.remainingDays === 0
                            ? 'Expires today'
                            : `${progress.remainingDays} days left`}
                        </Text>
                      </View>
                      <View style={styles.progressTrack}>
                        <View
                          style={[
                            styles.progressFill,
                            { width: `${Math.max(6, 100 - progress.pct)}%` },
                            progress.remainingDays <= 7 && { backgroundColor: Colors.amber },
                          ]}
                        />
                      </View>
                    </View>
                  ) : null}

                  {/* Billing Breakdown */}
                  <View style={styles.billingCard}>
                    <View style={styles.billingRow}>
                      <Text style={styles.billingKey}>Plan Price</Text>
                      <Text style={styles.billingVal}>₹{Number(currentEnrollment.subtotal_amount ?? currentEnrollment.plan_price ?? 0).toLocaleString('en-IN')}</Text>
                    </View>
                    <View style={styles.billingRow}>
                      <Text style={styles.billingKey}>Discount</Text>
                      <Text style={styles.billingVal}>−₹{Number(currentEnrollment.discount_amount ?? 0).toLocaleString('en-IN')}</Text>
                    </View>
                    <View style={styles.billingRow}>
                      <Text style={styles.billingKey}>GST ({currentEnrollment.gst_rate ?? 18}%)</Text>
                      <Text style={styles.billingVal}>+₹{Number(currentEnrollment.gst_amount ?? 0).toLocaleString('en-IN')}</Text>
                    </View>
                    <View style={[styles.billingRow, styles.billingTotalRow]}>
                      <Text style={styles.billingTotalLabel}>Paid / Total</Text>
                      <Text style={styles.billingTotalVal}>
                        ₹{Number(currentEnrollment.paid_amount ?? 0).toLocaleString('en-IN')} / ₹{Number(currentEnrollment.total_amount ?? currentEnrollment.plan_price ?? 0).toLocaleString('en-IN')}
                      </Text>
                    </View>
                    {Number(currentEnrollment.due_amount || 0) > 0 ? (
                      <View style={styles.billingRow}>
                        <Text style={[styles.billingKey, { color: Colors.amber, fontWeight: '700' }]}>Due Remaining</Text>
                        <Text style={[styles.billingVal, { color: Colors.amber }]}>₹{Number(currentEnrollment.due_amount).toLocaleString('en-IN')}</Text>
                      </View>
                    ) : null}
                  </View>

                  <View style={styles.actionRow}>
                    {Number(currentEnrollment.due_amount || 0) > 0 ? (
                      <Button
                        onPress={() => {
                          setModalError('');
                          setPaymentMethod('upi');
                          setPayAmount(String(currentEnrollment.due_amount));
                          setPayEnrollment(currentEnrollment);
                        }}
                        style={{ flex: 1 }}
                      >
                        Pay Due ₹{Number(currentEnrollment.due_amount).toLocaleString('en-IN')}
                      </Button>
                    ) : null}
                    <Button
                      variant="secondary"
                      loading={renewing}
                      onPress={handleRenew}
                      style={{ flex: 1 }}
                    >
                      Renew Plan
                    </Button>
                  </View>

                  {Array.isArray(currentEnrollment.plan_benefits) &&
                  currentEnrollment.plan_benefits.length > 0 ? (
                    <View style={styles.benefitsBox}>
                      <Text style={styles.benefitsLabel}>Your Tier Benefits</Text>
                      {currentEnrollment.plan_benefits.map((b, idx) => (
                        <View key={idx} style={styles.benefitItem}>
                          <Feather name="check-circle" size={13} color={Colors.primary} />
                          <Text style={styles.benefitText}>{b}</Text>
                        </View>
                      ))}
                    </View>
                  ) : null}
                </View>
              ) : (
                <EmptyState
                  icon={(props) => <Feather name="credit-card" {...props} />}
                  title="No Active Membership"
                  description="Choose a Silver, Gold, or Platinum tier below to request enrollment."
                />
              )}
            </View>

            {/* Available Subscription Tiers */}
            {!currentEnrollment && availablePlans.length > 0 ? (
              <View style={styles.section}>
                <View style={styles.sectionTitleRow}>
                  <Text style={styles.sectionTitle}>Gym Subscription Tiers</Text>
                  <Badge variant="green">{availablePlans.length} Plans</Badge>
                </View>

                {availablePlans.map((plan) => (
                  <View key={plan.id} style={[styles.tierCard, Shadow.card]}>
                    <View style={styles.tierCardHeader}>
                      <View style={{ flex: 1 }}>
                        <Badge variant={getTierVariant(plan.tier)}>
                          {titleCase(plan.tier || 'silver')}
                        </Badge>
                        <Text style={styles.tierCardName}>{plan.name}</Text>
                      </View>
                      <View style={{ alignItems: 'flex-end' }}>
                        <Text style={styles.tierCardPrice}>
                          ₹{Number(plan.price || 0).toLocaleString('en-IN')}
                        </Text>
                        <Text style={styles.tierCardDuration}>
                          {plan.duration_months} mo · +18% GST
                        </Text>
                      </View>
                    </View>
                    {plan.description ? (
                      <Text style={styles.tierDesc}>{plan.description}</Text>
                    ) : null}
                    <Button
                      variant={plan.tier === 'platinum' || plan.tier === 'gold' ? 'primary' : 'secondary'}
                      onPress={() => {
                        setModalError('');
                        setPaymentMethod('upi');
                        setSelectedPlan(plan);
                      }}
                    >
                      Enroll Now
                    </Button>
                  </View>
                ))}
              </View>
            ) : null}

            {/* Payment History */}
            <View style={styles.section}>
              <View style={styles.sectionTitleRow}>
                <Text style={styles.sectionTitle}>Payment History</Text>
                {payments.length > 0 ? (
                  <Badge variant="slate">
                    Paid ₹{Math.round(totalPaid).toLocaleString('en-IN')}
                  </Badge>
                ) : null}
              </View>

              {payments.length === 0 ? (
                <EmptyState
                  icon={(props) => <Feather name="file-text" {...props} />}
                  title="No Payments Yet"
                  description="Your membership payment receipts will appear here."
                />
              ) : (
                <View style={styles.paymentsList}>
                  {payments.map((p, idx) => (
                    <Pressable
                      key={p.id ?? idx}
                      onPress={() => openReceipt(p)}
                      style={[styles.paymentCard, Shadow.card]}
                    >
                      <View style={styles.paymentLeft}>
                        <View style={styles.paymentIcon}>
                          <Feather name="file-text" size={16} color={Colors.primaryDark} />
                        </View>
                        <View style={{ flex: 1 }}>
                          <Text style={styles.paymentPlan}>
                            {p.plan_name || 'Membership'} {p.receipt_number ? `· ${p.receipt_number}` : ''}
                          </Text>
                          <Text style={styles.paymentMeta}>
                            {titleCase(p.payment_method)} · {formatDate(p.payment_date || p.created_at)} · Tap for receipt
                          </Text>
                        </View>
                      </View>
                      <View style={styles.paymentRight}>
                        <Text style={styles.paymentAmount}>
                          ₹{Number(p.amount || 0).toLocaleString('en-IN')}
                        </Text>
                        <Badge variant={getBadgeVariant(p.status)}>{titleCase(p.status)}</Badge>
                      </View>
                    </Pressable>
                  ))}
                </View>
              )}
            </View>
          </>
        )}
      </ScrollView>

      {/* New Enrollment Modal */}
      <Modal
        visible={Boolean(selectedPlan)}
        title={selectedPlan ? `Enroll in ${selectedPlan.name}` : 'Confirm Plan'}
        eyebrow={selectedPlan ? `${titleCase(selectedPlan.tier || 'silver')} Tier` : 'Membership'}
        onClose={() => setSelectedPlan(null)}
      >
        <View style={styles.modalBody}>
          {modalError ? <Alert variant="error">{modalError}</Alert> : null}

          {selectedPlan ? (
            <View style={styles.summaryBox}>
              <Text style={styles.summaryPlan}>{selectedPlan.name}</Text>
              <Text style={styles.summaryPrice}>
                ₹{Number(selectedPlan.price || 0).toLocaleString('en-IN')} + 18% GST = ₹
                {(Number(selectedPlan.price || 0) * 1.18).toFixed(2)}
              </Text>
              <Text style={styles.paymentMeta}>
                Enrollment becomes active once admin verifies payment.
              </Text>
            </View>
          ) : null}

          <View style={styles.fieldBlock}>
            <Text style={styles.fieldLabel}>Payment Method</Text>
            <View style={styles.methodRow}>
              {PAYMENT_METHODS.map((m) => (
                <Pressable
                  key={m}
                  onPress={() => setPaymentMethod(m)}
                  style={[styles.methodChip, paymentMethod === m && styles.methodChipActive]}
                >
                  <Text
                    style={[
                      styles.methodChipText,
                      paymentMethod === m && styles.methodChipTextActive,
                    ]}
                  >
                    {m.toUpperCase()}
                  </Text>
                </Pressable>
              ))}
            </View>
          </View>

          <View style={styles.modalActions}>
            <Button variant="secondary" onPress={() => setSelectedPlan(null)} style={{ flex: 1 }}>
              Cancel
            </Button>
            <Button onPress={handleConfirmEnroll} loading={submitting} style={{ flex: 1 }}>
              Submit Enrollment
            </Button>
          </View>
        </View>
      </Modal>

      {/* Pay Remaining Due Modal */}
      <Modal
        visible={Boolean(payEnrollment)}
        title="Submit Payment"
        eyebrow={payEnrollment?.plan_name || 'Due Payment'}
        onClose={() => setPayEnrollment(null)}
      >
        <View style={styles.modalBody}>
          {modalError ? <Alert variant="error">{modalError}</Alert> : null}
          <Field
            label={`Amount (₹, Due ₹${Number(payEnrollment?.due_amount || 0).toLocaleString('en-IN')})`}
            value={payAmount}
            onChangeText={setPayAmount}
            keyboardType="numeric"
          />
          <View style={styles.fieldBlock}>
            <Text style={styles.fieldLabel}>Payment Method</Text>
            <View style={styles.methodRow}>
              {PAYMENT_METHODS.map((m) => (
                <Pressable
                  key={m}
                  onPress={() => setPaymentMethod(m)}
                  style={[styles.methodChip, paymentMethod === m && styles.methodChipActive]}
                >
                  <Text
                    style={[
                      styles.methodChipText,
                      paymentMethod === m && styles.methodChipTextActive,
                    ]}
                  >
                    {m.toUpperCase()}
                  </Text>
                </Pressable>
              ))}
            </View>
          </View>
          <View style={styles.modalActions}>
            <Button variant="secondary" onPress={() => setPayEnrollment(null)} style={{ flex: 1 }}>
              Cancel
            </Button>
            <Button onPress={handlePayDue} loading={submitting} style={{ flex: 1 }}>
              Submit Payment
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
            <View style={styles.billingCard}>
              <View style={styles.billingRow}><Text style={styles.billingKey}>Plan</Text><Text style={styles.billingVal}>{receipt.plan} ({titleCase(receipt.plan_tier)})</Text></View>
              <View style={styles.billingRow}><Text style={styles.billingKey}>Subtotal</Text><Text style={styles.billingVal}>₹{Number(receipt.subtotal_amount).toLocaleString('en-IN')}</Text></View>
              <View style={styles.billingRow}><Text style={styles.billingKey}>Discount</Text><Text style={styles.billingVal}>−₹{Number(receipt.discount_amount).toLocaleString('en-IN')}</Text></View>
              <View style={styles.billingRow}><Text style={styles.billingKey}>GST ({receipt.gst_rate}%)</Text><Text style={styles.billingVal}>+₹{Number(receipt.gst_amount).toLocaleString('en-IN')}</Text></View>
              <View style={styles.billingRow}><Text style={styles.billingKey}>Paid</Text><Text style={[styles.billingVal, { color: Colors.primaryDark }]}>₹{Number(receipt.amount_paid).toLocaleString('en-IN')}</Text></View>
              <View style={styles.billingRow}><Text style={styles.billingKey}>Due Remaining</Text><Text style={[styles.billingVal, { color: Colors.amber }]}>₹{Number(receipt.due_remaining).toLocaleString('en-IN')}</Text></View>
              <View style={styles.billingRow}><Text style={styles.billingKey}>Status</Text><Text style={styles.billingVal}>{titleCase(receipt.status)}</Text></View>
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
  scroll: { paddingHorizontal: 20, paddingTop: 12, paddingBottom: 36, gap: 20 },
  navRow: { flexDirection: 'row', alignItems: 'center' },
  backBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 6, paddingRight: 12 },
  backText: { fontSize: 14, fontWeight: '600', color: Colors.text },
  center: { paddingVertical: 56, alignItems: 'center', gap: 12 },
  loadingText: { fontSize: 13, color: Colors.textMuted },
  section: { gap: 12 },
  sectionTitleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  sectionTitle: { fontSize: 16, fontWeight: '800', color: Colors.text, letterSpacing: -0.2 },
  planCard: {
    backgroundColor: Colors.surface,
    borderRadius: Radius.xl,
    borderWidth: 1,
    borderColor: Colors.border,
    padding: 18,
    gap: 14,
  },
  planHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  planHeaderLeft: { flexDirection: 'row', alignItems: 'center', gap: 12, flex: 1 },
  planIconBox: {
    width: 46,
    height: 46,
    borderRadius: Radius.md,
    backgroundColor: Colors.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tierRow: { flexDirection: 'row', gap: 6, marginBottom: 4 },
  planTitle: { fontSize: 17, fontWeight: '800', color: Colors.text },
  planDuration: { fontSize: 12, color: Colors.textMuted, marginTop: 2 },
  validityBox: {
    backgroundColor: Colors.surfaceAlt,
    borderRadius: Radius.md,
    borderWidth: 1,
    borderColor: Colors.borderLight,
    padding: 12,
    gap: 8,
  },
  validityTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  validityLabel: { fontSize: 11, fontWeight: '700', color: Colors.textMuted },
  daysLeftText: { fontSize: 12, fontWeight: '800', color: Colors.primaryDark },
  progressTrack: {
    height: 8,
    borderRadius: Radius.pill,
    backgroundColor: Colors.border,
    overflow: 'hidden',
  },
  progressFill: { height: '100%', backgroundColor: Colors.primary, borderRadius: Radius.pill },
  billingCard: {
    backgroundColor: Colors.surfaceAlt,
    borderRadius: Radius.md,
    borderWidth: 1,
    borderColor: Colors.borderLight,
    padding: 12,
    gap: 6,
  },
  billingRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  billingKey: { fontSize: 12, color: Colors.textMuted },
  billingVal: { fontSize: 12, fontWeight: '700', color: Colors.text },
  billingTotalRow: { borderTopWidth: 1, borderTopColor: Colors.border, paddingTop: 6, marginTop: 2 },
  billingTotalLabel: { fontSize: 13, fontWeight: '700', color: Colors.text },
  billingTotalVal: { fontSize: 13, fontWeight: '800', color: Colors.primaryDark },
  actionRow: { flexDirection: 'row', gap: 10 },
  benefitsBox: {
    backgroundColor: Colors.surfaceAlt,
    borderRadius: Radius.md,
    borderWidth: 1,
    borderColor: Colors.borderLight,
    padding: 12,
    gap: 6,
  },
  benefitsLabel: {
    fontSize: 11,
    fontWeight: '800',
    textTransform: 'uppercase',
    letterSpacing: 0.8,
    color: Colors.primaryDark,
    marginBottom: 2,
  },
  benefitItem: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  benefitText: { flex: 1, fontSize: 12, color: Colors.textSub, lineHeight: 17 },
  tierCard: {
    backgroundColor: Colors.surface,
    borderRadius: Radius.xl,
    borderWidth: 1,
    borderColor: Colors.border,
    padding: 16,
    gap: 12,
  },
  tierCardHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10 },
  tierCardName: { fontSize: 15, fontWeight: '800', color: Colors.text, marginTop: 6 },
  tierCardPrice: { fontSize: 18, fontWeight: '800', color: Colors.primaryDark },
  tierCardDuration: { fontSize: 11, color: Colors.textMuted },
  tierDesc: { fontSize: 12, color: Colors.textMuted, lineHeight: 18 },
  paymentsList: { gap: 10 },
  paymentCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: Colors.surface,
    borderRadius: Radius.lg,
    borderWidth: 1,
    borderColor: Colors.border,
    padding: 14,
    gap: 10,
  },
  paymentLeft: { flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 },
  paymentIcon: {
    width: 36,
    height: 36,
    borderRadius: Radius.md,
    backgroundColor: Colors.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  paymentPlan: { fontSize: 14, fontWeight: '700', color: Colors.text },
  paymentMeta: { fontSize: 11, color: Colors.textMuted, marginTop: 2 },
  paymentRight: { alignItems: 'flex-end', gap: 4 },
  paymentAmount: { fontSize: 14, fontWeight: '800', color: Colors.text },
  modalBody: { gap: 14, paddingBottom: 20 },
  summaryBox: {
    backgroundColor: Colors.surfaceAlt,
    borderRadius: Radius.md,
    borderWidth: 1,
    borderColor: Colors.borderLight,
    padding: 14,
    gap: 4,
  },
  summaryPlan: { fontSize: 16, fontWeight: '800', color: Colors.text },
  summaryPrice: { fontSize: 13, fontWeight: '700', color: Colors.primaryDark },
  fieldBlock: { gap: 6 },
  fieldLabel: { fontSize: 12, fontWeight: '700', color: Colors.textSub },
  methodRow: { flexDirection: 'row', gap: 8 },
  methodChip: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 10,
    borderRadius: Radius.md,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.surfaceAlt,
  },
  methodChipActive: { backgroundColor: Colors.primary, borderColor: Colors.primary },
  methodChipText: { fontSize: 12, fontWeight: '700', color: Colors.textSub },
  methodChipTextActive: { color: '#fff' },
  modalActions: { flexDirection: 'row', gap: 10 },
});

import { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert as RNAlert,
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
import Modal from '../../components/ui/Modal';
import Alert from '../../components/ui/Alert';
import StatCard from '../../components/ui/StatCard';
import api from '../../services/api';
import { fetchAll } from '../../services/lists';
import { errorText, formatDate, titleCase } from '../../utils/response';
import { Colors, Radius, Shadow } from '../../constants/theme';

const emptyLogForm = (profile) => ({
  recorded_at: new Date().toISOString().slice(0, 10),
  weight: profile?.weight ? String(profile.weight) : '',
  height: profile?.height ? String(profile.height) : '',
  body_fat_pct: '',
  waist_cm: '',
  chest_cm: '',
  arms_cm: '',
  notes: '',
});

export default function Progress() {
  const router = useRouter();
  const [profile, setProfile] = useState(null);
  const [attendance, setAttendance] = useState([]);
  const [workouts, setWorkouts] = useState([]);
  const [dietPlans, setDietPlans] = useState([]);
  const [summary, setSummary] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  // Measurement log modal
  const [logOpen, setLogOpen] = useState(false);
  const [form, setForm] = useState(() => emptyLogForm(null));
  const [saving, setSaving] = useState(false);
  const [modalError, setModalError] = useState('');

  const loadData = useCallback(async () => {
    setError('');
    try {
      const [meRes, attendanceRows, workoutRows, dietRows, progRes] = await Promise.all([
        api.get('me/'),
        fetchAll('attendance/'),
        fetchAll('workouts/'),
        fetchAll('diet-plans/'),
        api.get('progress/summary/'),
      ]);
      setProfile(meRes.data?.member || null);
      setAttendance(attendanceRows || []);
      setWorkouts(workoutRows || []);
      setDietPlans(dietRows || []);
      setSummary(progRes.data || null);
    } catch (err) {
      setError(errorText(err, 'Failed to load progress records.'));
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

  const openLogModal = () => {
    setForm(emptyLogForm(profile));
    setModalError('');
    setLogOpen(true);
  };

  const handleSaveLog = async () => {
    setModalError('');
    if (!profile?.id) {
      setModalError('Member profile is not linked yet.');
      return;
    }
    if (!form.weight.trim() || Number(form.weight) <= 0) {
      setModalError('Enter a valid weight in kg.');
      return;
    }
    setSaving(true);
    setMessage('');
    try {
      const payload = {
        member: profile.id,
        recorded_at: form.recorded_at.trim(),
        weight: Number(form.weight),
        notes: form.notes.trim(),
      };
      ['height', 'body_fat_pct', 'waist_cm', 'chest_cm', 'arms_cm'].forEach((k) => {
        if (form[k].trim()) payload[k] = Number(form[k]);
      });
      await api.post('progress/', payload);
      setLogOpen(false);
      setMessage('Progress measurement logged!');
      await loadData();
    } catch (err) {
      setModalError(errorText(err, 'Could not log measurement.'));
    } finally {
      setSaving(false);
    }
  };

  const confirmDeleteLog = (log) => {
    RNAlert.alert('Delete entry', `Remove ${log.weight} kg record from ${formatDate(log.recorded_at)}?`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          try {
            await api.delete(`progress/${log.id}/`);
            setMessage('Entry deleted.');
            await loadData();
          } catch (err) {
            setError(errorText(err, 'Could not delete entry.'));
          }
        },
      },
    ]);
  };

  // BMI calculation
  const heightCm = Number(profile?.height);
  const weightKg = Number(profile?.weight);
  let bmi = null;
  let bmiCategory = 'Not calculated';
  let bmiVariant = 'slate';

  if (heightCm > 0 && weightKg > 0) {
    const heightM = heightCm / 100;
    const bmiVal = weightKg / (heightM * heightM);
    bmi = bmiVal.toFixed(1);
    if (bmiVal < 18.5) { bmiCategory = 'Underweight'; bmiVariant = 'amber'; }
    else if (bmiVal < 25) { bmiCategory = 'Normal Weight'; bmiVariant = 'green'; }
    else if (bmiVal < 30) { bmiCategory = 'Overweight'; bmiVariant = 'amber'; }
    else { bmiCategory = 'Obese'; bmiVariant = 'rose'; }
  }

  const calculateStreak = (records) => {
    const presents = records
      .filter((a) => a.status === 'present' && a.date)
      .map((a) => a.date.slice(0, 10))
      .sort()
      .reverse();
    if (presents.length === 0) return 0;
    const uniqueDates = Array.from(new Set(presents));
    const now = new Date();
    const todayStr = now.toISOString().slice(0, 10);
    let streak = 0;
    let currentDate = new Date(uniqueDates[0]);
    const diffDaysFromToday = Math.floor((new Date(todayStr) - currentDate) / 86400000);
    if (diffDaysFromToday <= 1) {
      streak = 1;
      for (let i = 1; i < uniqueDates.length; i++) {
        const prevDate = new Date(uniqueDates[i]);
        const diff = Math.floor((currentDate - prevDate) / 86400000);
        if (diff === 1) { streak += 1; currentDate = prevDate; }
        else break;
      }
    }
    return streak;
  };

  const sessionsAttended = attendance.filter((a) => a.status === 'present').length;
  const streakDays = calculateStreak(attendance);
  const series = summary?.series || [];
  const weights = series.map((s) => Number(s.weight));
  const minW = weights.length ? Math.min(...weights) : 0;
  const maxW = weights.length ? Math.max(...weights) : 1;
  const spanW = Math.max(1, maxW - minW);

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
          <Button size="sm" onPress={openLogModal}>+ Log Weight</Button>
        </View>

        <PageHeader
          eyebrow="ANALYTICS"
          title="My Progress"
          description="Weight & BMI trend history, body metrics, and gym consistency"
        />

        {message ? <Alert variant="success">{message}</Alert> : null}
        {error ? <Alert variant="error">{error}</Alert> : null}

        {loading && !refreshing ? (
          <View style={styles.center}>
            <ActivityIndicator size="large" color={Colors.primary} />
            <Text style={styles.loadingText}>Loading progress analytics...</Text>
          </View>
        ) : (
          <View style={styles.container}>
            <View style={styles.statsSection}>
              <Text style={styles.sectionTitle}>Performance Stats</Text>
              <View style={styles.statsGrid}>
                <StatCard
                  icon={(props) => <Feather name="activity" {...props} />}
                  label="Workouts"
                  value={workouts.length}
                  iconColor={Colors.sky}
                  iconBg={Colors.skyBg}
                />
                <StatCard
                  icon={(props) => <Feather name="zap" {...props} />}
                  label="Diet Plans"
                  value={dietPlans.length}
                  iconColor={Colors.amber}
                  iconBg={Colors.amberBg}
                />
                <StatCard
                  icon={(props) => <Feather name="check-circle" {...props} />}
                  label="Sessions Done"
                  value={sessionsAttended}
                  iconColor={Colors.primary}
                  iconBg={Colors.primaryLight}
                />
                <StatCard
                  icon={(props) => <Feather name="award" {...props} />}
                  label="Day Streak"
                  value={`${streakDays}d`}
                  iconColor={Colors.violet}
                  iconBg={Colors.violetBg}
                />
              </View>
            </View>

            {/* Weight & BMI Trend Chart Card */}
            <View style={styles.section}>
              <View style={styles.sectionHeaderRow}>
                <Text style={styles.sectionTitle}>Weight Trend Chart</Text>
                {summary?.weight_change != null ? (
                  <Badge variant={Number(summary.weight_change) <= 0 ? 'green' : 'amber'}>
                    {Number(summary.weight_change) > 0 ? `+${summary.weight_change}` : summary.weight_change} kg
                  </Badge>
                ) : null}
              </View>
              <View style={[styles.card, Shadow.card]}>
                {series.length === 0 ? (
                  <Text style={styles.emptyChartText}>
                    Tap "+ Log Weight" above to track your weight &amp; BMI progression over time.
                  </Text>
                ) : (
                  <View style={styles.chartContainer}>
                    <View style={styles.barsRow}>
                      {series.slice(-7).map((pt) => {
                        const pct = Math.max(18, Math.round(((Number(pt.weight) - minW) / spanW) * 82 + 18));
                        return (
                          <View key={pt.id} style={styles.barCol}>
                            <Text style={styles.barVal}>{pt.weight}</Text>
                            <View style={styles.barTrack}>
                              <View style={[styles.barFill, { height: `${pct}%` }]} />
                            </View>
                            <Text style={styles.barDate}>{String(pt.recorded_at).slice(5)}</Text>
                          </View>
                        );
                      })}
                    </View>
                    <Text style={styles.chartCaption}>
                      Showing last {Math.min(7, series.length)} log(s) · Start {summary?.starting_weight} kg → Now {summary?.current_weight} kg
                    </Text>
                  </View>
                )}
              </View>
            </View>

            {/* Body Metrics Card */}
            <View style={styles.section}>
              <Text style={styles.sectionTitle}>Body Metrics</Text>
              <View style={[styles.card, Shadow.card]}>
                <View style={styles.metricsRow}>
                  <View style={styles.metricItem}>
                    <Text style={styles.metricLabel}>HEIGHT</Text>
                    <Text style={styles.metricValue}>
                      {profile?.height ? `${profile.height} cm` : '—'}
                    </Text>
                  </View>
                  <View style={styles.metricDivider} />
                  <View style={styles.metricItem}>
                    <Text style={styles.metricLabel}>WEIGHT</Text>
                    <Text style={styles.metricValue}>
                      {profile?.weight ? `${profile.weight} kg` : '—'}
                    </Text>
                  </View>
                  <View style={styles.metricDivider} />
                  <View style={styles.metricItem}>
                    <Text style={styles.metricLabel}>AGE</Text>
                    <Text style={styles.metricValue}>
                      {profile?.age ? `${profile.age} yrs` : '—'}
                    </Text>
                  </View>
                  <View style={styles.metricDivider} />
                  <View style={styles.metricItem}>
                    <Text style={styles.metricLabel}>GENDER</Text>
                    <Text style={styles.metricValue}>
                      {profile?.gender ? titleCase(profile.gender) : '—'}
                    </Text>
                  </View>
                </View>

                <View style={styles.bmiSection}>
                  <View style={styles.bmiHeader}>
                    <View>
                      <Text style={styles.bmiTitle}>Body Mass Index (BMI)</Text>
                      <Text style={styles.bmiSub}>
                        {bmi ? `Calculated from ${profile.height}cm & ${profile.weight}kg` : 'Provide height & weight to calculate'}
                      </Text>
                    </View>
                    <Badge variant={bmiVariant}>{bmiCategory}</Badge>
                  </View>
                  <View style={styles.bmiValueBox}>
                    <Text style={styles.bmiNumber}>{bmi || '—'}</Text>
                    <Text style={styles.bmiUnit}>kg/m²</Text>
                  </View>
                </View>
              </View>
            </View>

            {/* Measurement History */}
            {series.length > 0 ? (
              <View style={styles.section}>
                <Text style={styles.sectionTitle}>Measurement History</Text>
                {[...series].reverse().map((log) => (
                  <View key={log.id} style={[styles.historyRow, Shadow.card]}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.historyWeight}>
                        {log.weight} kg {log.bmi ? `· BMI ${log.bmi}` : ''}
                      </Text>
                      <Text style={styles.historyMeta}>
                        {formatDate(log.recorded_at)}
                        {log.body_fat_pct ? ` · ${log.body_fat_pct}% BF` : ''}
                        {log.waist_cm ? ` · Waist ${log.waist_cm}cm` : ''}
                      </Text>
                    </View>
                    <Pressable onPress={() => confirmDeleteLog(log)} style={styles.delIcon}>
                      <Feather name="trash-2" size={14} color={Colors.rose} />
                    </Pressable>
                  </View>
                ))}
              </View>
            ) : null}
          </View>
        )}
      </ScrollView>

      {/* Log Measurements Modal */}
      <Modal
        visible={logOpen}
        title="Log Measurements"
        eyebrow="Progress History"
        onClose={() => setLogOpen(false)}
      >
        <View style={styles.modalBody}>
          {modalError ? <Alert variant="error">{modalError}</Alert> : null}
          <Field
            label="Date (YYYY-MM-DD)"
            value={form.recorded_at}
            onChangeText={(v) => setForm((p) => ({ ...p, recorded_at: v }))}
          />
          <View style={styles.rowTwo}>
            <Field
              label="Weight (kg) *"
              value={form.weight}
              onChangeText={(v) => setForm((p) => ({ ...p, weight: v }))}
              keyboardType="numeric"
              style={{ flex: 1 }}
            />
            <Field
              label="Height (cm)"
              value={form.height}
              onChangeText={(v) => setForm((p) => ({ ...p, height: v }))}
              keyboardType="numeric"
              style={{ flex: 1 }}
            />
          </View>
          <View style={styles.rowTwo}>
            <Field
              label="Body Fat (%)"
              value={form.body_fat_pct}
              onChangeText={(v) => setForm((p) => ({ ...p, body_fat_pct: v }))}
              keyboardType="numeric"
              style={{ flex: 1 }}
            />
            <Field
              label="Waist (cm)"
              value={form.waist_cm}
              onChangeText={(v) => setForm((p) => ({ ...p, waist_cm: v }))}
              keyboardType="numeric"
              style={{ flex: 1 }}
            />
          </View>
          <View style={styles.rowTwo}>
            <Field
              label="Chest (cm)"
              value={form.chest_cm}
              onChangeText={(v) => setForm((p) => ({ ...p, chest_cm: v }))}
              keyboardType="numeric"
              style={{ flex: 1 }}
            />
            <Field
              label="Arms (cm)"
              value={form.arms_cm}
              onChangeText={(v) => setForm((p) => ({ ...p, arms_cm: v }))}
              keyboardType="numeric"
              style={{ flex: 1 }}
            />
          </View>
          <Field
            label="Notes"
            value={form.notes}
            onChangeText={(v) => setForm((p) => ({ ...p, notes: v }))}
            placeholder="Morning weigh-in"
          />
          <View style={styles.modalActions}>
            <Button variant="secondary" onPress={() => setLogOpen(false)} style={{ flex: 1 }}>
              Cancel
            </Button>
            <Button onPress={handleSaveLog} loading={saving} style={{ flex: 1 }}>
              Save Entry
            </Button>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: Colors.bg },
  scroll: { paddingHorizontal: 20, paddingTop: 12, paddingBottom: 36, gap: 20 },
  navRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  backBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 6, paddingRight: 12 },
  backText: { fontSize: 14, fontWeight: '600', color: Colors.text },
  center: { paddingVertical: 48, alignItems: 'center', gap: 12 },
  loadingText: { fontSize: 13, color: Colors.textMuted },
  container: { gap: 22 },
  statsSection: { gap: 12 },
  sectionHeaderRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  sectionTitle: { fontSize: 16, fontWeight: '800', color: Colors.text, letterSpacing: -0.2 },
  statsGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  section: { gap: 12 },
  card: {
    backgroundColor: Colors.surface,
    borderRadius: Radius.xl,
    borderWidth: 1,
    borderColor: Colors.border,
    padding: 18,
    gap: 16,
  },
  emptyChartText: { fontSize: 13, color: Colors.textMuted, textAlign: 'center', paddingVertical: 12 },
  chartContainer: { gap: 10 },
  barsRow: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-around', height: 135, gap: 6 },
  barCol: { flex: 1, alignItems: 'center', gap: 4, height: '100%', justifyContent: 'flex-end' },
  barVal: { fontSize: 10, fontWeight: '700', color: Colors.text },
  barTrack: {
    width: '72%',
    maxWidth: 28,
    height: 92,
    borderRadius: Radius.sm,
    backgroundColor: Colors.surfaceAlt,
    justifyContent: 'flex-end',
    overflow: 'hidden',
  },
  barFill: { width: '100%', backgroundColor: Colors.primary, borderRadius: Radius.sm },
  barDate: { fontSize: 10, color: Colors.textMuted },
  chartCaption: { fontSize: 11, color: Colors.textMuted, textAlign: 'center' },
  metricsRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  metricItem: { flex: 1, alignItems: 'center', gap: 4 },
  metricDivider: { width: 1, height: 32, backgroundColor: Colors.borderLight },
  metricLabel: { fontSize: 10, fontWeight: '800', letterSpacing: 1, color: Colors.textFaint },
  metricValue: { fontSize: 15, fontWeight: '800', color: Colors.text },
  bmiSection: {
    backgroundColor: Colors.surfaceAlt,
    borderRadius: Radius.lg,
    borderWidth: 1,
    borderColor: Colors.borderLight,
    padding: 16,
    gap: 12,
  },
  bmiHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  bmiTitle: { fontSize: 14, fontWeight: '800', color: Colors.text },
  bmiSub: { fontSize: 11, color: Colors.textMuted, marginTop: 2 },
  bmiValueBox: { flexDirection: 'row', alignItems: 'baseline', gap: 6 },
  bmiNumber: { fontSize: 32, fontWeight: '900', color: Colors.text, letterSpacing: -1 },
  bmiUnit: { fontSize: 13, fontWeight: '700', color: Colors.textMuted },
  historyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.surface,
    borderRadius: Radius.lg,
    borderWidth: 1,
    borderColor: Colors.border,
    padding: 14,
  },
  historyWeight: { fontSize: 14, fontWeight: '700', color: Colors.text },
  historyMeta: { fontSize: 11, color: Colors.textMuted, marginTop: 2 },
  delIcon: { padding: 8, backgroundColor: Colors.roseBg, borderRadius: Radius.sm },
  modalBody: { gap: 12, paddingBottom: 20 },
  rowTwo: { flexDirection: 'row', gap: 10 },
  modalActions: { flexDirection: 'row', gap: 10 },
});

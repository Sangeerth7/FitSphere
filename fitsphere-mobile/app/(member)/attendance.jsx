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
import Alert from '../../components/ui/Alert';
import EmptyState from '../../components/ui/EmptyState';
import api from '../../services/api';
import { fetchAll } from '../../services/lists';
import { getMemberId } from '../../utils/auth';
import { errorText, formatDate, titleCase } from '../../utils/response';
import { Colors, Radius, Shadow } from '../../constants/theme';

function nowHHMM() {
  const d = new Date();
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

export default function Attendance() {
  const router = useRouter();
  const [attendance, setAttendance] = useState([]);
  const [memberId, setMemberId] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [marking, setMarking] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  const loadData = useCallback(async () => {
    setError('');
    try {
      const [rows, storedId] = await Promise.all([
        fetchAll('attendance/'),
        getMemberId(),
      ]);
      setAttendance(rows || []);
      if (storedId) {
        setMemberId(storedId);
      } else {
        const { data: me } = await api.get('me/');
        if (me?.member?.id) setMemberId(me.member.id);
      }
    } catch (err) {
      setError(errorText(err, 'Failed to load attendance records.'));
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

  const todayStr = new Date().toISOString().slice(0, 10);
  const todayRecord = useMemo(
    () => attendance.find((a) => String(a.date).slice(0, 10) === todayStr) || null,
    [attendance, todayStr]
  );

  const handleMarkToday = async (status = 'present') => {
    if (!memberId) {
      setError('No member profile linked to this account yet.');
      return;
    }
    setMarking(true);
    setError('');
    setMessage('');
    try {
      const { data: created } = await api.post('attendance/', {
        member: memberId,
        check_in: nowHHMM(),
        status,
      });
      setAttendance((prev) => [created, ...prev.filter((r) => r.id !== created.id)]);
      setMessage(
        status === 'present'
          ? 'Checked in for today! Have a great workout.'
          : 'Marked absent for today.'
      );
    } catch (err) {
      setError(errorText(err, 'Could not mark attendance for today.'));
    } finally {
      setMarking(false);
    }
  };

  const handleCheckOutToday = async () => {
    if (!todayRecord) return;
    setMarking(true);
    setError('');
    setMessage('');
    try {
      const { data: updated } = await api.patch(`attendance/${todayRecord.id}/`, {
        check_out: nowHHMM(),
      });
      setAttendance((prev) => prev.map((r) => (r.id === todayRecord.id ? updated : r)));
      setMessage('Checked out! Great session today.');
    } catch (err) {
      setError(errorText(err, 'Could not record check-out time.'));
    } finally {
      setMarking(false);
    }
  };

  const formatTime = (timeStr) => {
    if (!timeStr) return '—';
    const parts = String(timeStr).split(':');
    if (parts.length >= 2) {
      let hours = parseInt(parts[0], 10);
      const minutes = parts[1];
      const ampm = hours >= 12 ? 'PM' : 'AM';
      hours = hours % 12 || 12;
      return `${hours}:${minutes} ${ampm}`;
    }
    return timeStr;
  };

  const totalVisits = attendance.length;
  const presentCount = attendance.filter((a) => a.status === 'present').length;
  const absentCount = attendance.filter((a) => a.status === 'absent').length;
  const attendanceRate = totalVisits > 0 ? Math.round((presentCount / totalVisits) * 100) : 0;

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
          eyebrow="CHECK-IN LOGS"
          title="My Attendance"
          description="Check in for today’s session and track your gym consistency"
        />

        {message ? <Alert variant="success">{message}</Alert> : null}
        {error ? <Alert variant="error">{error}</Alert> : null}

        {/* Today's Self Check-In / Check-Out Section */}
        <View style={[styles.todayCard, Shadow.card]}>
          <View style={styles.todayTop}>
            <View style={styles.todayIconBox}>
              <Feather name="clock" size={20} color={Colors.primaryDark} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.todayEyebrow}>TODAY · {formatDate(todayStr)}</Text>
              <Text style={styles.todayTitle}>
                {!todayRecord
                  ? 'Ready to train today?'
                  : todayRecord.status === 'absent'
                  ? 'Marked Absent Today'
                  : todayRecord.check_out
                  ? 'Session Completed'
                  : 'Currently Checked In'}
              </Text>
            </View>
            {todayRecord ? (
              <Badge variant={todayRecord.status === 'present' ? 'green' : 'rose'}>
                {titleCase(todayRecord.status)}
              </Badge>
            ) : (
              <Badge variant="slate">Not Logged</Badge>
            )}
          </View>

          {!todayRecord ? (
            <View style={styles.todayActions}>
              <Button
                onPress={() => handleMarkToday('present')}
                loading={marking}
                style={{ flex: 1 }}
              >
                <Feather name="log-in" size={16} color="#fff" />
                <Text style={styles.primaryBtnText}>Check In Now</Text>
              </Button>
              <Button
                variant="secondary"
                onPress={() => handleMarkToday('absent')}
                disabled={marking}
              >
                Rest Day
              </Button>
            </View>
          ) : todayRecord.status === 'present' && !todayRecord.check_out ? (
            <View style={styles.activeSessionBox}>
              <Text style={styles.activeSessionTime}>
                Checked in at {formatTime(todayRecord.check_in)}
              </Text>
              <Button onPress={handleCheckOutToday} loading={marking}>
                <Feather name="log-out" size={16} color="#fff" />
                <Text style={styles.primaryBtnText}>Check Out Now</Text>
              </Button>
            </View>
          ) : (
            <View style={styles.completedBox}>
              <Text style={styles.completedText}>
                {todayRecord.status === 'present'
                  ? `In: ${formatTime(todayRecord.check_in)}  ·  Out: ${formatTime(todayRecord.check_out)}`
                  : 'Logged as rest day / absent for today.'}
              </Text>
            </View>
          )}
        </View>

        {/* Stats Row */}
        <View style={[styles.statsRowCard, Shadow.card]}>
          <View style={styles.statBox}>
            <Text style={styles.statVal}>{loading ? '—' : totalVisits}</Text>
            <Text style={styles.statLbl}>TOTAL</Text>
          </View>
          <View style={styles.statDivider} />
          <View style={styles.statBox}>
            <Text style={[styles.statVal, { color: Colors.primary }]}>
              {loading ? '—' : presentCount}
            </Text>
            <Text style={styles.statLbl}>PRESENT</Text>
          </View>
          <View style={styles.statDivider} />
          <View style={styles.statBox}>
            <Text style={[styles.statVal, { color: Colors.rose }]}>
              {loading ? '—' : absentCount}
            </Text>
            <Text style={styles.statLbl}>ABSENT</Text>
          </View>
          <View style={styles.statDivider} />
          <View style={styles.statBox}>
            <Text style={[styles.statVal, { color: Colors.amber }]}>
              {loading ? '—' : `${attendanceRate}%`}
            </Text>
            <Text style={styles.statLbl}>RATE</Text>
          </View>
        </View>

        {/* Attendance Records List */}
        <View style={styles.listSection}>
          <View style={styles.sectionTitleRow}>
            <Text style={styles.sectionTitle}>Attendance History</Text>
            {attendance.length > 0 ? (
              <Badge variant="slate">{attendance.length} Sessions</Badge>
            ) : null}
          </View>

          {loading ? (
            <View style={styles.center}>
              <ActivityIndicator size="large" color={Colors.primary} />
              <Text style={styles.loadingText}>Loading attendance records...</Text>
            </View>
          ) : attendance.length === 0 ? (
            <EmptyState
              icon={(props) => <Feather name="calendar" {...props} />}
              title="No Attendance Records"
              description="Tap Check In Now above to log your first gym session."
            />
          ) : (
            <View style={styles.cardsList}>
              {attendance.map((item, index) => {
                const isPresent = item.status === 'present';
                return (
                  <View key={item.id ?? index} style={[styles.recordCard, Shadow.card]}>
                    <View style={styles.recordHeader}>
                      <View style={styles.recordDateRow}>
                        <View
                          style={[
                            styles.recordIconBox,
                            { backgroundColor: isPresent ? Colors.primaryLight : Colors.roseBg },
                          ]}
                        >
                          <Feather
                            name={isPresent ? 'check-circle' : 'x-circle'}
                            size={18}
                            color={isPresent ? Colors.primary : Colors.rose}
                          />
                        </View>
                        <View>
                          <Text style={styles.dateText}>{formatDate(item.date)}</Text>
                          <Text style={styles.statusSub}>
                            {isPresent ? 'Gym session logged' : 'Rest / absent'}
                          </Text>
                        </View>
                      </View>
                      <Badge variant={isPresent ? 'green' : 'rose'}>
                        {titleCase(item.status)}
                      </Badge>
                    </View>

                    {isPresent ? (
                      <View style={styles.timesContainer}>
                        <View style={styles.timeItem}>
                          <Feather name="log-in" size={13} color={Colors.primary} />
                          <Text style={styles.timeLabel}>Check In:</Text>
                          <Text style={styles.timeValue}>{formatTime(item.check_in)}</Text>
                        </View>

                        <View style={styles.timeDivider} />

                        <View style={styles.timeItem}>
                          <Feather name="log-out" size={13} color={Colors.textMuted} />
                          <Text style={styles.timeLabel}>Check Out:</Text>
                          <Text style={styles.timeValue}>
                            {item.check_out ? formatTime(item.check_out) : 'In Session'}
                          </Text>
                        </View>
                      </View>
                    ) : null}
                  </View>
                );
              })}
            </View>
          )}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: Colors.bg },
  scroll: { paddingHorizontal: 20, paddingTop: 12, paddingBottom: 36, gap: 20 },
  navRow: { flexDirection: 'row', alignItems: 'center' },
  backBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 6, paddingRight: 12 },
  backText: { fontSize: 14, fontWeight: '600', color: Colors.text },
  todayCard: {
    backgroundColor: Colors.surface,
    borderRadius: Radius.xl,
    borderWidth: 1,
    borderColor: Colors.border,
    padding: 18,
    gap: 14,
  },
  todayTop: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  todayIconBox: {
    width: 42,
    height: 42,
    borderRadius: Radius.md,
    backgroundColor: Colors.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  todayEyebrow: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 1,
    color: Colors.primary,
    textTransform: 'uppercase',
  },
  todayTitle: { fontSize: 16, fontWeight: '800', color: Colors.text, marginTop: 2 },
  todayActions: { flexDirection: 'row', gap: 10 },
  primaryBtnText: { color: '#fff', fontWeight: '700', fontSize: 14 },
  activeSessionBox: { gap: 10 },
  activeSessionTime: { fontSize: 13, fontWeight: '600', color: Colors.primaryDark },
  completedBox: {
    backgroundColor: Colors.surfaceAlt,
    borderRadius: Radius.md,
    padding: 12,
    borderWidth: 1,
    borderColor: Colors.borderLight,
  },
  completedText: { fontSize: 13, fontWeight: '600', color: Colors.textSub },
  statsRowCard: {
    flexDirection: 'row',
    backgroundColor: Colors.surface,
    borderRadius: Radius.xl,
    borderWidth: 1,
    borderColor: Colors.border,
    paddingVertical: 16,
    paddingHorizontal: 12,
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  statBox: { flex: 1, alignItems: 'center', gap: 4 },
  statVal: { fontSize: 20, fontWeight: '800', color: Colors.text, letterSpacing: -0.3 },
  statLbl: { fontSize: 10, fontWeight: '800', letterSpacing: 1, color: Colors.textFaint },
  statDivider: { width: 1, height: 32, backgroundColor: Colors.borderLight },
  listSection: { gap: 12 },
  sectionTitleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  sectionTitle: { fontSize: 16, fontWeight: '800', color: Colors.text, letterSpacing: -0.2 },
  center: { paddingVertical: 48, alignItems: 'center', gap: 12 },
  loadingText: { fontSize: 13, color: Colors.textMuted },
  cardsList: { gap: 12 },
  recordCard: {
    backgroundColor: Colors.surface,
    borderRadius: Radius.xl,
    borderWidth: 1,
    borderColor: Colors.border,
    padding: 16,
    gap: 12,
  },
  recordHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  recordDateRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  recordIconBox: {
    width: 38,
    height: 38,
    borderRadius: Radius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dateText: { fontSize: 14, fontWeight: '800', color: Colors.text },
  statusSub: { fontSize: 11, color: Colors.textMuted, marginTop: 1 },
  timesContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.surfaceAlt,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: Radius.md,
    borderWidth: 1,
    borderColor: Colors.borderLight,
  },
  timeItem: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 6 },
  timeLabel: { fontSize: 11, fontWeight: '600', color: Colors.textFaint },
  timeValue: { fontSize: 12, fontWeight: '700', color: Colors.textSub },
  timeDivider: { width: 1, height: 20, backgroundColor: Colors.border, marginHorizontal: 8 },
});

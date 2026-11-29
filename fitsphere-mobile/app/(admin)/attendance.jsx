import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  TextInput,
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

function nowHHMM() {
  const d = new Date();
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

export default function AttendanceScreen() {
  const router = useRouter();
  const [data, setData] = useState([]);
  const [members, setMembers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [search, setSearch] = useState('');

  // Mark / Edit modal
  const [modalVisible, setModalVisible] = useState(false);
  const [editingRecord, setEditingRecord] = useState(null);
  const [memberId, setMemberId] = useState('');
  const [checkIn, setCheckIn] = useState(nowHHMM);
  const [checkOut, setCheckOut] = useState('');
  const [status, setStatus] = useState('present');
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');

  const loadAll = useCallback(async () => {
    try {
      const [attRows, memRows] = await Promise.all([
        fetchAll('attendance/'),
        fetchAll('members/'),
      ]);
      setData(attRows);
      setMembers(memRows);
      setError('');
    } catch (err) {
      setError(errorText(err, 'Failed to fetch attendance records.'));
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

  const filteredData = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return data;
    return data.filter(
      (a) =>
        a.member_name?.toLowerCase().includes(q) ||
        String(a.date)?.toLowerCase().includes(q) ||
        a.status?.toLowerCase().includes(q)
    );
  }, [data, search]);

  const formatTime = (timeString) => {
    if (!timeString) return '—';
    return String(timeString).slice(0, 5);
  };

  const openMarkModal = () => {
    setEditingRecord(null);
    setMemberId(members[0] ? String(members[0].id) : '');
    setCheckIn(nowHHMM());
    setCheckOut('');
    setStatus('present');
    setFormError('');
    setModalVisible(true);
  };

  const openEditModal = (record) => {
    setEditingRecord(record);
    setMemberId(String(record.member));
    setCheckIn(formatTime(record.check_in));
    setCheckOut(record.check_out ? formatTime(record.check_out) : '');
    setStatus(record.status || 'present');
    setFormError('');
    setModalVisible(true);
  };

  const quickCheckout = async (record) => {
    try {
      const { data: updated } = await api.patch(`attendance/${record.id}/`, {
        check_out: nowHHMM(),
      });
      setData((prev) => prev.map((r) => (r.id === record.id ? updated : r)));
      setMessage(`Checked out ${record.member_name || 'member'}.`);
    } catch (err) {
      setError(errorText(err, 'Could not update check-out time.'));
    }
  };

  const handleSave = async () => {
    setFormError('');
    if (!memberId) {
      setFormError('Select a member.');
      return;
    }
    if (!checkIn.trim()) {
      setFormError('Check-in time (HH:MM) is required.');
      return;
    }

    setSaving(true);
    setError('');
    setMessage('');
    const payload = {
      member: Number(memberId),
      check_in: checkIn.trim(),
      check_out: checkOut.trim() || null,
      status,
    };

    try {
      if (editingRecord) {
        const { data: updated } = await api.patch(`attendance/${editingRecord.id}/`, payload);
        setData((prev) => prev.map((r) => (r.id === editingRecord.id ? updated : r)));
        setMessage(`Updated attendance for ${updated.member_name}.`);
      } else {
        const { data: created } = await api.post('attendance/', payload);
        setData((prev) => [created, ...prev]);
        setMessage(`Marked ${titleCase(created.status)} for ${created.member_name}.`);
      }
      setModalVisible(false);
    } catch (err) {
      setFormError(
        errorText(err, 'Could not save attendance. A member can only have one record per day.')
      );
    } finally {
      setSaving(false);
    }
  };

  const renderAttendanceCard = ({ item }) => {
    const isPresent = item.status === 'present' || !item.status;

    return (
      <View style={[styles.card, Shadow.card]}>
        <View style={styles.cardHeader}>
          <View style={styles.memberAvatar}>
            <Feather name="user" size={16} color={Colors.primary} />
          </View>
          <View style={styles.headerInfo}>
            <Text style={styles.memberName}>
              {item.member_name || `Member #${item.member}`}
            </Text>
            <View style={styles.dateRow}>
              <Feather name="calendar" size={12} color={Colors.textMuted} />
              <Text style={styles.dateText}>{formatDate(item.date)}</Text>
            </View>
          </View>
          <Badge variant={isPresent ? 'green' : 'rose'}>
            {titleCase(item.status || 'Present')}
          </Badge>
        </View>

        <View style={styles.timeBox}>
          <View style={styles.timeCol}>
            <View style={styles.timeLabelRow}>
              <Feather name="log-in" size={12} color={Colors.primaryDark} />
              <Text style={styles.timeLabel}>Check-In</Text>
            </View>
            <Text style={styles.timeValue}>{formatTime(item.check_in)}</Text>
          </View>

          <View style={styles.divider} />

          <View style={styles.timeCol}>
            <View style={styles.timeLabelRow}>
              <Feather name="log-out" size={12} color={Colors.rose} />
              <Text style={styles.timeLabel}>Check-Out</Text>
            </View>
            <Text style={styles.timeValue}>
              {item.check_out ? formatTime(item.check_out) : 'In Session'}
            </Text>
          </View>
        </View>

        <View style={styles.cardFooter}>
          {!item.check_out && isPresent ? (
            <Pressable
              onPress={() => quickCheckout(item)}
              style={({ pressed }) => [styles.checkoutBtn, pressed && styles.pressed]}
            >
              <Feather name="log-out" size={13} color={Colors.primaryDark} />
              <Text style={styles.checkoutText}>Check Out Now</Text>
            </Pressable>
          ) : (
            <View />
          )}
          <Pressable
            onPress={() => openEditModal(item)}
            style={({ pressed }) => [styles.editBtn, pressed && styles.pressed]}
          >
            <Feather name="edit-2" size={13} color={Colors.textSub} />
            <Text style={styles.editText}>Edit</Text>
          </Pressable>
        </View>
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
              eyebrow="Activity Tracking"
              title="Attendance"
              description="Log daily check-ins, check-outs, and presence."
            />
          </View>
          <Pressable
            onPress={openMarkModal}
            style={({ pressed }) => [styles.addFab, pressed && styles.pressed]}
          >
            <Feather name="plus" size={16} color="#fff" />
            <Text style={styles.addFabText}>Mark</Text>
          </Pressable>
        </View>

        <View style={styles.searchBox}>
          <Feather name="search" size={18} color={Colors.textFaint} style={styles.searchIcon} />
          <TextInput
            style={styles.searchInput}
            placeholder="Search by member name or date (YYYY-MM-DD)..."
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
          <Text style={styles.loadingText}>Loading attendance records...</Text>
        </View>
      ) : (
        <FlatList
          data={filteredData}
          keyExtractor={(item) => String(item.id)}
          renderItem={renderAttendanceCard}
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
              icon={(props) => <Feather name="check-square" {...props} />}
              title={search ? 'No matching logs' : 'No attendance logs'}
              description={
                search
                  ? `No check-ins match "${search}".`
                  : 'Tap + Mark above to record today’s gym attendance.'
              }
            />
          }
        />
      )}

      <Modal
        visible={modalVisible}
        title={editingRecord ? 'Update Attendance' : 'Mark Attendance'}
        eyebrow="Today’s Floor Log"
        onClose={() => setModalVisible(false)}
      >
        <View style={styles.modalBody}>
          {formError ? <Alert variant="error">{formError}</Alert> : null}

          <View style={styles.fieldBlock}>
            <Text style={styles.fieldLabel}>Member *</Text>
            <View style={styles.chipRow}>
              {members.map((m) => (
                <Pressable
                  key={m.id}
                  onPress={() => setMemberId(String(m.id))}
                  style={[
                    styles.selectChip,
                    String(memberId) === String(m.id) && styles.selectChipActive,
                  ]}
                >
                  <Text
                    style={[
                      styles.selectChipText,
                      String(memberId) === String(m.id) && styles.selectChipTextActive,
                    ]}
                  >
                    {m.username || `Member #${m.id}`}
                  </Text>
                </Pressable>
              ))}
            </View>
          </View>

          <View style={styles.rowTwo}>
            <Field
              label="Check-In (HH:MM) *"
              value={checkIn}
              onChangeText={setCheckIn}
              placeholder="09:00"
              style={{ flex: 1 }}
            />
            <Field
              label="Check-Out (HH:MM)"
              value={checkOut}
              onChangeText={setCheckOut}
              placeholder="10:15"
              style={{ flex: 1 }}
            />
          </View>

          <View style={styles.fieldBlock}>
            <Text style={styles.fieldLabel}>Status</Text>
            <View style={styles.rowTwo}>
              {['present', 'absent'].map((s) => (
                <Pressable
                  key={s}
                  onPress={() => setStatus(s)}
                  style={[styles.statusOpt, status === s && styles.statusOptActive]}
                >
                  <Text style={[styles.statusOptText, status === s && styles.statusOptTextActive]}>
                    {titleCase(s)}
                  </Text>
                </Pressable>
              ))}
            </View>
          </View>

          <View style={styles.modalActions}>
            <Button variant="secondary" onPress={() => setModalVisible(false)} style={{ flex: 1 }}>
              Cancel
            </Button>
            <Button onPress={handleSave} loading={saving} style={{ flex: 1 }}>
              Save Log
            </Button>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: Colors.bg },
  headerWrapper: { paddingHorizontal: 18, paddingTop: 16, paddingBottom: 10, backgroundColor: Colors.bg },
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
  searchIcon: { marginRight: 8 },
  searchInput: { flex: 1, fontSize: 14, color: Colors.text, height: '100%' },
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
  cardHeader: { flexDirection: 'row', alignItems: 'center' },
  memberAvatar: {
    width: 38,
    height: 38,
    borderRadius: Radius.md,
    backgroundColor: Colors.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  headerInfo: { flex: 1 },
  memberName: { fontSize: 15, fontWeight: '700', color: Colors.text },
  dateRow: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 2 },
  dateText: { fontSize: 12, color: Colors.textMuted },
  timeBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.surfaceAlt,
    borderRadius: Radius.md,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderWidth: 1,
    borderColor: Colors.borderLight,
  },
  timeCol: { flex: 1, alignItems: 'center' },
  divider: { width: 1, height: 24, backgroundColor: Colors.border },
  timeLabelRow: { flexDirection: 'row', alignItems: 'center', gap: 4, marginBottom: 4 },
  timeLabel: { fontSize: 11, color: Colors.textFaint, textTransform: 'uppercase', fontWeight: '600' },
  timeValue: { fontSize: 14, fontWeight: '700', color: Colors.text },
  cardFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: Colors.borderLight,
  },
  checkoutBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: Colors.primaryLight,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: Radius.sm,
  },
  checkoutText: { fontSize: 12, fontWeight: '700', color: Colors.primaryDark },
  editBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: Colors.surfaceAlt,
    borderWidth: 1,
    borderColor: Colors.border,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: Radius.sm,
  },
  editText: { fontSize: 12, fontWeight: '700', color: Colors.textSub },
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
  rowTwo: { flexDirection: 'row', gap: 8 },
  statusOpt: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 10,
    borderRadius: Radius.md,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.surfaceAlt,
  },
  statusOptActive: { backgroundColor: Colors.primary, borderColor: Colors.primary },
  statusOptText: { fontSize: 13, fontWeight: '700', color: Colors.textSub },
  statusOptTextActive: { color: '#fff' },
  modalActions: { flexDirection: 'row', gap: 10 },
  pressed: { opacity: 0.75 },
});

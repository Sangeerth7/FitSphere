import { useCallback, useEffect, useState } from 'react';
import {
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
import PageHeader from '../../components/ui/PageHeader';
import Button from '../../components/ui/Button';
import Badge from '../../components/ui/Badge';
import Alert from '../../components/ui/Alert';
import Modal from '../../components/ui/Modal';
import Field from '../../components/ui/Field';
import EmptyState from '../../components/ui/EmptyState';
import { Colors, Radius, Shadow } from '../../constants/theme';
import api from '../../services/api';
import { fetchAll } from '../../services/lists';
import { errorText, formatDate, titleCase } from '../../utils/response';

const emptyForm = {
  member: '',
  check_in: '09:00',
  check_out: '',
  status: 'present',
};

export default function TrainerAttendance() {
  const [records, setRecords] = useState([]);
  const [members, setMembers] = useState([]);
  const [form, setForm] = useState(emptyForm);
  const [modalOpen, setModalOpen] = useState(false);
  const [memberSubPickerOpen, setMemberSubPickerOpen] = useState(false);
  const [memberSearch, setMemberSearch] = useState('');
  const [editingId, setEditingId] = useState(null);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  const loadData = useCallback(async () => {
    setError('');
    try {
      const [attendanceRows, memberRows] = await Promise.all([
        fetchAll('attendance/'),
        fetchAll('members/'),
      ]);
      setRecords(attendanceRows || []);
      setMembers(memberRows || []);
    } catch (err) {
      setError(errorText(err, 'Attendance could not be loaded.'));
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    Promise.all([fetchAll('attendance/'), fetchAll('members/')])
      .then(([attendanceRows, memberRows]) => {
        if (!active) return;
        setRecords(attendanceRows || []);
        setMembers(memberRows || []);
      })
      .catch((err) => active && setError(errorText(err, 'Attendance could not be loaded.')))
      .finally(() => active && setLoading(false));
    return () => {
      active = false;
    };
  }, []);

  const onRefresh = () => {
    setRefreshing(true);
    loadData();
  };

  const openCreateModal = () => {
    setEditingId(null);
    setForm(emptyForm);
    setError('');
    setMessage('');
    setModalOpen(true);
  };

  const openEditModal = (row) => {
    setEditingId(row.id);
    setForm({
      member: String(row.member),
      check_in: String(row.check_in || '').slice(0, 5),
      check_out: row.check_out ? String(row.check_out).slice(0, 5) : '',
      status: row.status || 'present',
    });
    setError('');
    setMessage('');
    setModalOpen(true);
  };

  const handleSave = async () => {
    if (!form.member) {
      setError('Please select a member.');
      return;
    }
    if (!form.check_in.trim()) {
      setError('Check in time is required.');
      return;
    }

    setSaving(true);
    setError('');
    setMessage('');

    const payload = {
      member: Number(form.member),
      check_in: form.check_in.trim(),
      check_out: form.check_out.trim() ? form.check_out.trim() : null,
      status: form.status,
    };

    try {
      if (editingId) {
        await api.patch(`attendance/${editingId}/`, payload);
        setMessage('Attendance record updated successfully.');
      } else {
        await api.post('attendance/', payload);
        setMessage('Attendance marked for today.');
      }
      setModalOpen(false);
      await loadData();
    } catch (err) {
      setError(
        errorText(
          err,
          'Could not save attendance. Note: a member can only have one record per day.'
        )
      );
    } finally {
      setSaving(false);
    }
  };

  const selectedMemberObj = members.find((m) => String(m.id) === String(form.member));

  const filteredMembers = members.filter((m) => {
    const q = memberSearch.trim().toLowerCase();
    if (!q) return true;
    return (m.username || '').toLowerCase().includes(q);
  });

  const renderAttendanceCard = ({ item }) => (
    <View style={[styles.card, Shadow.card]}>
      <View style={styles.cardHeader}>
        <View style={styles.memberInfo}>
          <Text style={styles.memberName}>{item.member_name || `Member #${item.member}`}</Text>
          <Text style={styles.dateText}>{formatDate(item.date)}</Text>
        </View>
        <Badge variant={item.status === 'present' ? 'green' : 'rose'}>
          {titleCase(item.status)}
        </Badge>
      </View>

      <View style={styles.timeRow}>
        <View style={styles.timeBox}>
          <Feather name="log-in" size={14} color={Colors.primary} />
          <Text style={styles.timeLabel}>In:</Text>
          <Text style={styles.timeValue}>{String(item.check_in || '—').slice(0, 5)}</Text>
        </View>
        <View style={styles.timeDivider} />
        <View style={styles.timeBox}>
          <Feather name="log-out" size={14} color={Colors.textMuted} />
          <Text style={styles.timeLabel}>Out:</Text>
          <Text style={styles.timeValue}>
            {item.check_out ? String(item.check_out).slice(0, 5) : '—'}
          </Text>
        </View>
      </View>

      <View style={styles.cardFooter}>
        <Pressable
          onPress={() => openEditModal(item)}
          style={({ pressed }) => [styles.editBtn, pressed && styles.pressed]}
        >
          <Feather name="edit-2" size={13} color={Colors.primary} />
          <Text style={styles.editBtnText}>Edit Record</Text>
        </Pressable>
      </View>
    </View>
  );

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'left', 'right']}>
      <FlatList
        data={records}
        keyExtractor={(item) => String(item.id)}
        renderItem={renderAttendanceCard}
        contentContainerStyle={styles.listContainer}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            colors={[Colors.primary]}
            tintColor={Colors.primary}
          />
        }
        ListHeaderComponent={
          <View style={styles.headerBlock}>
            <PageHeader
              eyebrow="Floor"
              title="Attendance"
              description="Mark who is in the gym today. The date is set by the server, and each member can appear once per day."
            />

            <Button onPress={openCreateModal} style={styles.markBtn}>
              <Feather name="plus-circle" size={16} color="#fff" />
              <Text style={styles.btnText}>Mark attendance</Text>
            </Button>

            {message ? <Alert variant="success">{message}</Alert> : null}
            {error ? <Alert variant="error">{error}</Alert> : null}
          </View>
        }
        ListEmptyComponent={
          !loading ? (
            <EmptyState
              icon={({ size, color }) => <Feather name="calendar" size={size} color={color} />}
              title="No attendance records"
              description="Tap 'Mark attendance' above to log a check-in for today."
            />
          ) : null
        }
      />

      {/* Main Attendance Modal */}
      <Modal
        visible={modalOpen}
        title={editingId ? 'Update Attendance' : 'Mark Attendance'}
        eyebrow="Gym Floor"
        onClose={() => setModalOpen(false)}
      >
        <View style={styles.modalForm}>
          {/* Member Selection */}
          <View style={styles.fieldWrapper}>
            <Text style={styles.fieldLabel}>Member *</Text>
            <Pressable
              onPress={() => {
                setMemberSearch('');
                setMemberSubPickerOpen(true);
              }}
              style={({ pressed }) => [styles.pickerTrigger, pressed && styles.pressed]}
            >
              <View style={styles.pickerTriggerContent}>
                <Feather
                  name="user"
                  size={16}
                  color={selectedMemberObj ? Colors.primary : Colors.textFaint}
                />
                <Text
                  style={[
                    styles.pickerTriggerText,
                    !selectedMemberObj && styles.pickerTriggerPlaceholder,
                  ]}
                  numberOfLines={1}
                >
                  {selectedMemberObj
                    ? selectedMemberObj.username || `Member #${selectedMemberObj.id}`
                    : 'Choose a member…'}
                </Text>
              </View>
              <Feather name="chevron-down" size={18} color={Colors.textFaint} />
            </Pressable>
          </View>

          {/* Time Fields */}
          <View style={styles.timesContainer}>
            <Field
              label="Check in time (HH:MM) *"
              placeholder="09:00"
              value={form.check_in}
              onChangeText={(text) => setForm({ ...form, check_in: text })}
              style={{ flex: 1 }}
            />
            <Field
              label="Check out time (HH:MM)"
              placeholder="10:30 (optional)"
              value={form.check_out}
              onChangeText={(text) => setForm({ ...form, check_out: text })}
              style={{ flex: 1 }}
            />
          </View>

          {/* Status Selection */}
          <View style={styles.fieldWrapper}>
            <Text style={styles.fieldLabel}>Status</Text>
            <View style={styles.statusButtonsRow}>
              <Pressable
                onPress={() => setForm({ ...form, status: 'present' })}
                style={[
                  styles.statusButton,
                  form.status === 'present' && styles.statusButtonActivePresent,
                ]}
              >
                <Feather
                  name="check-circle"
                  size={16}
                  color={form.status === 'present' ? Colors.primaryDark : Colors.textMuted}
                />
                <Text
                  style={[
                    styles.statusButtonText,
                    form.status === 'present' && styles.statusButtonTextActivePresent,
                  ]}
                >
                  Present
                </Text>
              </Pressable>

              <Pressable
                onPress={() => setForm({ ...form, status: 'absent' })}
                style={[
                  styles.statusButton,
                  form.status === 'absent' && styles.statusButtonActiveAbsent,
                ]}
              >
                <Feather
                  name="x-circle"
                  size={16}
                  color={form.status === 'absent' ? Colors.rose : Colors.textMuted}
                />
                <Text
                  style={[
                    styles.statusButtonText,
                    form.status === 'absent' && styles.statusButtonTextActiveAbsent,
                  ]}
                >
                  Absent
                </Text>
              </Pressable>
            </View>
          </View>

          {/* Modal Actions */}
          <View style={styles.modalActionButtons}>
            <Button
              variant="secondary"
              onPress={() => setModalOpen(false)}
              style={{ flex: 1 }}
            >
              Cancel
            </Button>
            <Button onPress={handleSave} loading={saving} style={{ flex: 1 }}>
              Save Record
            </Button>
          </View>
        </View>
      </Modal>

      {/* Member Sub-Picker Modal */}
      <Modal
        visible={memberSubPickerOpen}
        title="Select Member"
        eyebrow="Attendance"
        onClose={() => setMemberSubPickerOpen(false)}
      >
        <View style={styles.subModalContent}>
          <View style={styles.modalSearchBox}>
            <Feather name="search" size={16} color={Colors.textFaint} />
            <TextInput
              value={memberSearch}
              onChangeText={setMemberSearch}
              placeholder="Search member..."
              placeholderTextColor={Colors.textFaint}
              style={styles.modalSearchInput}
              autoCapitalize="none"
              autoCorrect={false}
            />
          </View>

          <View style={styles.subMembersList}>
            {filteredMembers.length === 0 ? (
              <Text style={styles.noMembersFound}>No members found</Text>
            ) : (
              filteredMembers.map((m) => {
                const isSelected = String(m.id) === String(form.member);
                return (
                  <Pressable
                    key={m.id}
                    onPress={() => {
                      setForm({ ...form, member: String(m.id) });
                      setMemberSubPickerOpen(false);
                    }}
                    style={({ pressed }) => [
                      styles.subMemberItem,
                      isSelected && styles.subMemberItemSelected,
                      pressed && styles.pressed,
                    ]}
                  >
                    <View style={styles.subMemberLeft}>
                      <View
                        style={[
                          styles.subMemberAvatar,
                          isSelected && { backgroundColor: Colors.primaryDark },
                        ]}
                      >
                        <Text style={styles.subMemberAvatarText}>
                          {(m.username || 'M').charAt(0).toUpperCase()}
                        </Text>
                      </View>
                      <Text
                        style={[
                          styles.subMemberName,
                          isSelected && { color: Colors.primaryDark, fontWeight: '800' },
                        ]}
                      >
                        {m.username || `Member #${m.id}`}
                      </Text>
                    </View>
                    {isSelected ? (
                      <Feather name="check" size={18} color={Colors.primary} />
                    ) : null}
                  </Pressable>
                );
              })
            )}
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
  listContainer: {
    padding: 20,
    paddingBottom: 32,
    gap: 12,
  },
  headerBlock: {
    gap: 14,
    marginBottom: 6,
  },
  markBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  btnText: {
    color: '#fff',
    fontWeight: '700',
    fontSize: 14,
  },
  card: {
    backgroundColor: Colors.surface,
    borderRadius: Radius.xl,
    borderWidth: 1,
    borderColor: Colors.border,
    padding: 16,
    gap: 12,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  memberInfo: {
    gap: 2,
    flex: 1,
    paddingRight: 8,
  },
  memberName: {
    fontSize: 15,
    fontWeight: '800',
    color: Colors.text,
  },
  dateText: {
    fontSize: 12,
    color: Colors.textMuted,
  },
  timeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.surfaceAlt,
    borderRadius: Radius.md,
    paddingVertical: 8,
    paddingHorizontal: 12,
  },
  timeBox: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  timeLabel: {
    fontSize: 11,
    color: Colors.textFaint,
    fontWeight: '700',
  },
  timeValue: {
    fontSize: 13,
    fontWeight: '700',
    color: Colors.text,
  },
  timeDivider: {
    width: 1,
    height: 18,
    backgroundColor: Colors.border,
  },
  cardFooter: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    paddingTop: 4,
    borderTopWidth: 1,
    borderTopColor: Colors.borderLight,
  },
  editBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 4,
    paddingHorizontal: 8,
  },
  editBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: Colors.primary,
  },
  modalForm: {
    gap: 16,
    paddingBottom: 10,
  },
  fieldWrapper: {
    gap: 6,
  },
  fieldLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: Colors.textSub,
    letterSpacing: 0.1,
  },
  pickerTrigger: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: Radius.md,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  pickerTriggerContent: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
  },
  pickerTriggerText: {
    fontSize: 14,
    color: Colors.text,
    fontWeight: '600',
  },
  pickerTriggerPlaceholder: {
    color: Colors.textFaint,
    fontWeight: '400',
  },
  timesContainer: {
    gap: 12,
  },
  statusButtonsRow: {
    flexDirection: 'row',
    gap: 12,
  },
  statusButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 12,
    borderRadius: Radius.md,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.surfaceAlt,
  },
  statusButtonActivePresent: {
    backgroundColor: Colors.primaryLight,
    borderColor: Colors.primary,
  },
  statusButtonTextActivePresent: {
    color: Colors.primaryDark,
    fontWeight: '700',
  },
  statusButtonActiveAbsent: {
    backgroundColor: Colors.roseBg,
    borderColor: Colors.rose,
  },
  statusButtonTextActiveAbsent: {
    color: Colors.rose,
    fontWeight: '700',
  },
  statusButtonText: {
    fontSize: 13,
    fontWeight: '600',
    color: Colors.textSub,
  },
  modalActionButtons: {
    flexDirection: 'row',
    gap: 12,
    marginTop: 8,
  },
  subModalContent: {
    gap: 12,
    paddingBottom: 8,
  },
  modalSearchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.surfaceAlt,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: Radius.md,
    paddingHorizontal: 12,
    height: 42,
    gap: 8,
  },
  modalSearchInput: {
    flex: 1,
    fontSize: 13,
    color: Colors.text,
    paddingVertical: 0,
  },
  subMembersList: {
    gap: 6,
  },
  subMemberItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 10,
    paddingHorizontal: 10,
    borderRadius: Radius.md,
  },
  subMemberItemSelected: {
    backgroundColor: Colors.primaryLight,
  },
  subMemberLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
  },
  subMemberAvatar: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: Colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  subMemberAvatarText: {
    fontSize: 12,
    fontWeight: '800',
    color: '#fff',
  },
  subMemberName: {
    fontSize: 14,
    fontWeight: '600',
    color: Colors.text,
  },
  noMembersFound: {
    fontSize: 13,
    color: Colors.textFaint,
    textAlign: 'center',
    paddingVertical: 16,
  },
  pressed: {
    opacity: 0.75,
  },
});

import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import Alert from './ui/Alert';
import Button from './ui/Button';
import Field from './ui/Field';
import Modal from './ui/Modal';
import api from '../services/api';
import { errorText } from '../utils/response';
import { Colors, Radius, Shadow } from '../constants/theme';

export default function ChangePasswordSection() {
  const [open, setOpen] = useState(false);
  const [oldPassword, setOldPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const handleOpen = () => {
    setError('');
    setSuccess('');
    setOldPassword('');
    setNewPassword('');
    setConfirmPassword('');
    setOpen(true);
  };

  const handleSubmit = async () => {
    setError('');
    setSuccess('');
    if (!oldPassword || !newPassword) {
      setError('Enter your current and new password.');
      return;
    }
    if (newPassword.length < 6) {
      setError('New password must be at least 6 characters.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setError('New passwords do not match.');
      return;
    }
    setSaving(true);
    try {
      const { data } = await api.post('change-password/', {
        old_password: oldPassword,
        new_password: newPassword,
      });
      setSuccess(data?.message || 'Password updated successfully.');
      setOldPassword('');
      setNewPassword('');
      setConfirmPassword('');
    } catch (err) {
      setError(errorText(err, 'Could not update password.'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <View style={[styles.card, Shadow.card]}>
        <View style={styles.row}>
          <View style={styles.iconBox}>
            <Feather name="key" size={18} color={Colors.primaryDark} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.title}>Account Security</Text>
            <Text style={styles.sub}>Update your login password anytime.</Text>
          </View>
        </View>
        <Button variant="secondary" onPress={handleOpen}>
          Change Password
        </Button>
      </View>

      <Modal
        visible={open}
        title="Change Password"
        eyebrow="Account Security"
        onClose={() => setOpen(false)}
      >
        <View style={styles.modalBody}>
          {success ? <Alert variant="success">{success}</Alert> : null}
          {error ? <Alert variant="error">{error}</Alert> : null}

          <Field
            label="Current Password"
            value={oldPassword}
            onChangeText={setOldPassword}
            secureTextEntry
            placeholder="••••••••"
          />
          <Field
            label="New Password"
            value={newPassword}
            onChangeText={setNewPassword}
            secureTextEntry
            placeholder="Min 6 characters"
          />
          <Field
            label="Confirm New Password"
            value={confirmPassword}
            onChangeText={setConfirmPassword}
            secureTextEntry
            placeholder="Re-enter new password"
          />

          <View style={styles.modalActions}>
            <Button variant="secondary" onPress={() => setOpen(false)} style={{ flex: 1 }}>
              Close
            </Button>
            <Button onPress={handleSubmit} loading={saving} style={{ flex: 1 }}>
              Update
            </Button>
          </View>
        </View>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: Colors.surface,
    borderRadius: Radius.lg,
    borderWidth: 1,
    borderColor: Colors.border,
    padding: 16,
    gap: 12,
  },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  iconBox: {
    width: 40,
    height: 40,
    borderRadius: Radius.md,
    backgroundColor: Colors.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: { fontSize: 15, fontWeight: '700', color: Colors.text },
  sub: { fontSize: 12, color: Colors.textMuted, marginTop: 2 },
  modalBody: { gap: 12, paddingBottom: 20 },
  modalActions: { flexDirection: 'row', gap: 10 },
});

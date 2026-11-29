import { useCallback, useEffect, useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Feather } from '@expo/vector-icons';
import PageHeader from '../../components/ui/PageHeader';
import Button from '../../components/ui/Button';
import Alert from '../../components/ui/Alert';
import Badge from '../../components/ui/Badge';
import Field from '../../components/ui/Field';
import ChangePasswordSection from '../../components/ChangePasswordSection';
import { Colors, Radius, Shadow } from '../../constants/theme';
import api from '../../services/api';
import { logout } from '../../utils/auth';
import { errorText } from '../../utils/response';

export default function TrainerProfile() {
  const router = useRouter();
  const [profile, setProfile] = useState(null);
  const [form, setForm] = useState(null);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  const loadData = useCallback(async () => {
    setError('');
    try {
      const { data } = await api.get('me/');
      setProfile(data);
      const trainer = data.trainer || {};
      setForm({
        email: data.email || '',
        phone: data.phone || trainer.phone || '',
        specialization: trainer.specialization || '',
        qualification: trainer.qualification || '',
        experience: trainer.experience != null ? String(trainer.experience) : '',
        availability: Boolean(trainer.availability),
        hasProfile: Boolean(data.trainer),
      });
    } catch (err) {
      setError(errorText(err, 'Profile could not be loaded.'));
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    api.get('me/')
      .then(({ data }) => {
        if (!active) return;
        setProfile(data);
        const trainer = data.trainer || {};
        setForm({
          email: data.email || '',
          phone: data.phone || trainer.phone || '',
          specialization: trainer.specialization || '',
          qualification: trainer.qualification || '',
          experience: trainer.experience != null ? String(trainer.experience) : '',
          availability: Boolean(trainer.availability),
          hasProfile: Boolean(data.trainer),
        });
      })
      .catch((err) => active && setError(errorText(err, 'Profile could not be loaded.')))
      .finally(() => active && setLoading(false));
    return () => {
      active = false;
    };
  }, []);

  const onRefresh = () => {
    setRefreshing(true);
    loadData();
  };

  const handleSave = async () => {
    if (!form.specialization.trim()) {
      setError('Specialization is required.');
      return;
    }
    if (!form.qualification.trim()) {
      setError('Qualification is required.');
      return;
    }

    setSaving(true);
    setError('');
    setMessage('');

    try {
      await api.patch('me/', {
        email: form.email.trim(),
        phone: form.phone.trim(),
        specialization: form.specialization.trim(),
        qualification: form.qualification.trim(),
        experience: Number(form.experience) || 0,
        availability: form.availability,
      });
      setMessage('Profile saved successfully.');
      await loadData();
    } catch (err) {
      setError(errorText(err, 'Profile could not be saved.'));
    } finally {
      setSaving(false);
    }
  };

  const handleLogout = async () => {
    setLoggingOut(true);
    try {
      await logout();
    } finally {
      setLoggingOut(false);
      router.replace('/login');
    }
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'left', 'right']}>
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          contentContainerStyle={styles.container}
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={onRefresh}
              colors={[Colors.primary]}
              tintColor={Colors.primary}
            />
          }
        >
          <PageHeader
            eyebrow="Account"
            title="Trainer profile"
            description="Your specialization is shown to gym admins and members. Compensation is managed by gym admin."
          />

          {message ? <Alert variant="success">{message}</Alert> : null}
          {error ? <Alert variant="error">{error}</Alert> : null}

          {/* User info banner */}
          {profile ? (
            <View style={[styles.bannerCard, Shadow.card]}>
              <View style={styles.avatar}>
                <Text style={styles.avatarText}>
                  {(profile.username || 'T').charAt(0).toUpperCase()}
                </Text>
              </View>
              <View style={styles.bannerInfo}>
                <Text style={styles.bannerUsername}>{profile.username || 'Trainer'}</Text>
                <Text style={styles.bannerEmail}>{profile.email || 'No email registered'}</Text>
                <View style={styles.badgeRow}>
                  <Badge variant="green">Role: Trainer</Badge>
                  {form?.hasProfile ? (
                    <Badge variant={form.availability ? 'emerald' : 'slate'}>
                      {form.availability ? 'Available' : 'Unavailable'}
                    </Badge>
                  ) : null}
                </View>
              </View>
            </View>
          ) : null}

          {/* Warning if no trainer profile exists */}
          {form && !form.hasProfile && !loading ? (
            <Alert variant="warning">
              This login has the trainer role, but an admin still needs to create your trainer profile record.
            </Alert>
          ) : null}

          {/* Form fields */}
          {form && form.hasProfile ? (
            <View style={[styles.formCard, Shadow.card]}>
              <Text style={styles.sectionTitle}>Profile Details</Text>

              <Field
                label="Email"
                value={form.email}
                onChangeText={(text) => setForm({ ...form, email: text })}
                placeholder="your.email@example.com"
                keyboardType="email-address"
                autoCapitalize="none"
              />

              <Field
                label="Phone Number"
                value={form.phone}
                onChangeText={(text) => setForm({ ...form, phone: text })}
                placeholder="e.g. 9876543210"
                keyboardType="phone-pad"
              />

              <Field
                label="Specialization *"
                value={form.specialization}
                onChangeText={(text) => setForm({ ...form, specialization: text })}
                placeholder="e.g. Strength & Conditioning, HIIT"
              />

              <Field
                label="Qualification *"
                value={form.qualification}
                onChangeText={(text) => setForm({ ...form, qualification: text })}
                placeholder="e.g. CSCS, ACE Certified, B.Sc Sports Science"
              />

              <Field
                label="Years of Experience *"
                value={form.experience}
                onChangeText={(text) => setForm({ ...form, experience: text })}
                placeholder="e.g. 5"
                keyboardType="numeric"
              />

              {/* Availability Toggle */}
              <View style={styles.toggleRow}>
                <View style={styles.toggleTextContainer}>
                  <Text style={styles.toggleTitle}>Available for new members</Text>
                  <Text style={styles.toggleSubtitle}>
                    When active, members can be assigned to your roster.
                  </Text>
                </View>
                <Switch
                  value={form.availability}
                  onValueChange={(val) => setForm({ ...form, availability: val })}
                  trackColor={{ false: Colors.border, true: Colors.primary }}
                  thumbColor="#ffffff"
                />
              </View>

              <Button onPress={handleSave} loading={saving} style={styles.saveBtn}>
                <Feather name="save" size={16} color="#fff" />
                <Text style={styles.btnText}>Save profile</Text>
              </Button>
            </View>
          ) : null}

          <ChangePasswordSection />

          <View style={[styles.logoutCard, Shadow.card]}>
            <View style={styles.logoutHeader}>
              <View style={styles.logoutIconBox}>
                <Feather name="shield" size={18} color={Colors.primary} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.logoutTitle}>Coach Session</Text>
                <Text style={styles.logoutSub}>Sign out to switch to another account or role.</Text>
              </View>
            </View>
            <Button
              variant="secondary"
              onPress={handleLogout}
              loading={loggingOut}
              style={styles.logoutBtn}
            >
              <Feather name="log-out" size={16} color={Colors.rose} />
              <Text style={styles.logoutText}>Sign Out</Text>
            </Button>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: Colors.bg,
  },
  container: {
    padding: 20,
    paddingBottom: 36,
    gap: 16,
  },
  bannerCard: {
    backgroundColor: Colors.surface,
    borderRadius: Radius.xl,
    borderWidth: 1,
    borderColor: Colors.border,
    padding: 16,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  avatar: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: Colors.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: {
    fontSize: 20,
    fontWeight: '800',
    color: Colors.primaryDark,
  },
  bannerInfo: {
    flex: 1,
    gap: 3,
  },
  bannerUsername: {
    fontSize: 17,
    fontWeight: '800',
    color: Colors.text,
  },
  bannerEmail: {
    fontSize: 12,
    color: Colors.textMuted,
  },
  badgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 4,
  },
  formCard: {
    backgroundColor: Colors.surface,
    borderRadius: Radius.xl,
    borderWidth: 1,
    borderColor: Colors.border,
    padding: 20,
    gap: 16,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: Colors.text,
    marginBottom: 4,
  },
  toggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 12,
    paddingHorizontal: 14,
    backgroundColor: Colors.surfaceAlt,
    borderRadius: Radius.lg,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  toggleTextContainer: {
    flex: 1,
    paddingRight: 12,
    gap: 2,
  },
  toggleTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: Colors.text,
  },
  toggleSubtitle: {
    fontSize: 11,
    color: Colors.textMuted,
    lineHeight: 16,
  },
  saveBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 6,
  },
  btnText: {
    color: '#fff',
    fontWeight: '700',
    fontSize: 14,
  },
  logoutCard: {
    backgroundColor: Colors.surface,
    borderRadius: Radius.xl,
    borderWidth: 1,
    borderColor: Colors.border,
    padding: 18,
    gap: 14,
  },
  logoutHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  logoutIconBox: {
    width: 38,
    height: 38,
    borderRadius: Radius.md,
    backgroundColor: Colors.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  logoutTitle: {
    fontSize: 14,
    fontWeight: '800',
    color: Colors.text,
  },
  logoutSub: {
    fontSize: 12,
    color: Colors.textMuted,
    marginTop: 1,
  },
  logoutBtn: {
    borderColor: '#fecdd3',
    backgroundColor: '#fff1f2',
  },
  logoutText: {
    color: Colors.rose,
    fontWeight: '700',
    fontSize: 14,
  },
});

import { useState } from 'react';
import {
  Image, KeyboardAvoidingView, Platform, Pressable,
  ScrollView, StyleSheet, Text, View,
} from 'react-native';
import { useRouter } from 'expo-router';
import { LinearGradient } from 'expo-linear-gradient';
import { Feather } from '@expo/vector-icons';
import Button from '../components/ui/Button';
import { Field } from '../components/ui/Field';
import Alert from '../components/ui/Alert';
import Modal from '../components/ui/Modal';
import api from '../services/api';
import { saveTokens, homeForRole } from '../utils/auth';
import { errorText } from '../utils/response';
import { Colors, Radius } from '../constants/theme';

export default function Login() {
  const router = useRouter();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPw, setShowPw] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  // Forgot/Reset Password modal state
  const [resetOpen, setResetOpen] = useState(false);
  const [resetStep, setResetStep] = useState(1);
  const [resetId, setResetId] = useState('');
  const [resetUid, setResetUid] = useState('');
  const [resetToken, setResetToken] = useState('');
  const [resetNewPw, setResetNewPw] = useState('');
  const [resetBusy, setResetBusy] = useState(false);
  const [resetError, setResetError] = useState('');
  const [resetMsg, setResetMsg] = useState('');

  const handleLogin = async () => {
    if (!username.trim() || !password) {
      setError('Enter your username and password.');
      return;
    }
    setLoading(true);
    setError('');
    try {
      const { data } = await api.post('login/', { username: username.trim(), password });
      await saveTokens(data);
      router.replace(homeForRole(data.role));
    } catch (err) {
      setError(errorText(err, 'Invalid username or password.'));
    } finally {
      setLoading(false);
    }
  };

  const handleRequestReset = async () => {
    setResetError('');
    setResetMsg('');
    const id = resetId.trim();
    if (!id) {
      setResetError('Enter your username or email.');
      return;
    }
    setResetBusy(true);
    try {
      const payload = id.includes('@') ? { email: id } : { username: id };
      const { data } = await api.post('password-reset/', payload);
      setResetMsg(data?.message || 'Reset instructions sent. Enter your UID & token.');
      setResetStep(2);
    } catch (err) {
      setResetError(errorText(err, 'Could not request password reset.'));
    } finally {
      setResetBusy(false);
    }
  };

  const handleConfirmReset = async () => {
    setResetError('');
    setResetMsg('');
    if (!resetUid.trim() || !resetToken.trim() || resetNewPw.length < 6) {
      setResetError('Enter UID, token, and a new password (min 6 chars).');
      return;
    }
    setResetBusy(true);
    try {
      const { data } = await api.post('password-reset/confirm/', {
        uid: resetUid.trim(),
        token: resetToken.trim(),
        new_password: resetNewPw,
      });
      setResetMsg(data?.message || 'Password updated! You can now sign in.');
      setResetStep(1);
      setResetUid('');
      setResetToken('');
      setResetNewPw('');
    } catch (err) {
      setResetError(errorText(err, 'Invalid or expired reset token.'));
    } finally {
      setResetBusy(false);
    }
  };

  return (
    <KeyboardAvoidingView
      style={{ flex: 1 }}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView
        contentContainerStyle={styles.scroll}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        {/* Header gradient */}
        <LinearGradient
          colors={['#2d6347', '#3a7c59', '#4a9870']}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={styles.header}
        >
          <View style={styles.logoBox}>
            <Text style={styles.logoLetter}>F</Text>
          </View>
          <Text style={styles.appName}>FitSphere</Text>
          <Text style={styles.tagline}>Gym Management System</Text>
        </LinearGradient>

        {/* Form card */}
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Sign in to your account</Text>
          <Text style={styles.cardSub}>
            Admin, Trainer, and Member — same login.
          </Text>

          <View style={styles.form}>
            <Alert>{error}</Alert>

            <Field
              label="Username"
              value={username}
              onChangeText={setUsername}
              autoCapitalize="none"
              autoCorrect={false}
              returnKeyType="next"
              placeholder="your username"
            />

            <View style={{ gap: 5 }}>
              <Text style={styles.fieldLabel}>Password</Text>
              <View style={styles.passwordRow}>
                <Field
                  value={password}
                  onChangeText={setPassword}
                  secureTextEntry={!showPw}
                  returnKeyType="go"
                  onSubmitEditing={handleLogin}
                  placeholder="••••••••"
                  style={{ flex: 1 }}
                  inputStyle={{ borderTopRightRadius: 0, borderBottomRightRadius: 0 }}
                />
                <Pressable
                  onPress={() => setShowPw((v) => !v)}
                  style={styles.eyeBtn}
                  hitSlop={8}
                >
                  <Feather name={showPw ? 'eye-off' : 'eye'} size={18} color={Colors.textFaint} />
                </Pressable>
              </View>
            </View>

            <Button onPress={handleLogin} loading={loading}>
              Sign in
            </Button>

            <View style={{ flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 4 }}>
              <Pressable
                onPress={() => {
                  setResetError('');
                  setResetMsg('');
                  setResetStep(1);
                  setResetOpen(true);
                }}
              >
                <Text style={{ fontSize: 13, fontWeight: '700', color: Colors.primary }}>
                  Forgot password?
                </Text>
              </Pressable>
              <Pressable onPress={() => router.push('/register')}>
                <Text style={{ fontSize: 13, fontWeight: '700', color: Colors.primary }}>
                  Create member account
                </Text>
              </Pressable>
            </View>
          </View>

          <Text style={styles.hint}>
            Your role (admin / trainer / member) is detected automatically.
          </Text>
        </View>
      </ScrollView>

      <Modal
        visible={resetOpen}
        title="Reset Password"
        eyebrow={resetStep === 1 ? 'Step 1 · Request Reset' : 'Step 2 · Confirm Token'}
        onClose={() => setResetOpen(false)}
      >
        <View style={{ gap: 12, paddingBottom: 20 }}>
          {resetMsg ? <Alert variant="success">{resetMsg}</Alert> : null}
          {resetError ? <Alert variant="error">{resetError}</Alert> : null}

          {resetStep === 1 ? (
            <>
              <Field
                label="Username or Email"
                value={resetId}
                onChangeText={setResetId}
                autoCapitalize="none"
                placeholder="member@email.com or username"
              />
              <Button onPress={handleRequestReset} loading={resetBusy}>
                Send Reset Token
              </Button>
              <Pressable onPress={() => setResetStep(2)} style={{ alignSelf: 'center', paddingVertical: 4 }}>
                <Text style={{ fontSize: 12, fontWeight: '700', color: Colors.primary }}>
                  Already have UID &amp; token?
                </Text>
              </Pressable>
            </>
          ) : (
            <>
              <Field label="UID" value={resetUid} onChangeText={setResetUid} autoCapitalize="none" />
              <Field label="Reset Token" value={resetToken} onChangeText={setResetToken} autoCapitalize="none" />
              <Field label="New Password" value={resetNewPw} onChangeText={setResetNewPw} secureTextEntry />
              <View style={{ flexDirection: 'row', gap: 10 }}>
                <Button variant="secondary" onPress={() => setResetStep(1)} style={{ flex: 1 }}>
                  Back
                </Button>
                <Button onPress={handleConfirmReset} loading={resetBusy} style={{ flex: 1 }}>
                  Reset Password
                </Button>
              </View>
            </>
          )}
        </View>
      </Modal>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  scroll: { flexGrow: 1, backgroundColor: Colors.bg },
  header: {
    paddingTop: 72,
    paddingBottom: 48,
    alignItems: 'center',
    gap: 10,
  },
  logoBox: {
    width: 56,
    height: 56,
    borderRadius: 16,
    backgroundColor: 'rgba(255,255,255,0.2)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  logoLetter: { fontSize: 28, fontWeight: '900', color: '#fff' },
  appName: { fontSize: 26, fontWeight: '900', color: '#fff', letterSpacing: -0.5 },
  tagline: { fontSize: 11, fontWeight: '700', color: 'rgba(255,255,255,0.65)', letterSpacing: 2, textTransform: 'uppercase' },
  card: {
    margin: 20,
    backgroundColor: Colors.surface,
    borderRadius: Radius.xl,
    borderWidth: 1,
    borderColor: Colors.border,
    padding: 24,
    shadowColor: '#1a2e1f',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.08,
    shadowRadius: 12,
    elevation: 4,
  },
  cardTitle: { fontSize: 18, fontWeight: '800', color: Colors.text, marginBottom: 4 },
  cardSub: { fontSize: 13, color: Colors.textMuted, marginBottom: 20 },
  form: { gap: 14 },
  fieldLabel: { fontSize: 12, fontWeight: '700', color: Colors.textSub, letterSpacing: 0.1 },
  passwordRow: { flexDirection: 'row' },
  eyeBtn: {
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderLeftWidth: 0,
    borderColor: Colors.border,
    borderTopRightRadius: Radius.md,
    borderBottomRightRadius: Radius.md,
    paddingHorizontal: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  hint: { fontSize: 11, color: Colors.textFaint, textAlign: 'center', marginTop: 20 },
});

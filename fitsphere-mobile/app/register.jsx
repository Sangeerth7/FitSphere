import { useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import { LinearGradient } from 'expo-linear-gradient';
import { Feather } from '@expo/vector-icons';
import Button from '../components/ui/Button';
import { Field } from '../components/ui/Field';
import Alert from '../components/ui/Alert';
import api from '../services/api';
import { homeForRole, saveTokens } from '../utils/auth';
import { errorText } from '../utils/response';
import { Colors, Radius } from '../constants/theme';

export default function Register() {
  const router = useRouter();
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPw, setConfirmPw] = useState('');
  const [showPw, setShowPw] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleRegister = async () => {
    setError('');
    if (!username.trim() || !password) {
      setError('Enter a username and password.');
      return;
    }
    if (password.length < 6) {
      setError('Password must be at least 6 characters.');
      return;
    }
    if (password !== confirmPw) {
      setError('Passwords do not match.');
      return;
    }

    setLoading(true);
    try {
      await api.post('register/', {
        username: username.trim(),
        email: email.trim(),
        password,
      });
      const { data } = await api.post('login/', {
        username: username.trim(),
        password,
      });
      await saveTokens(data);
      router.replace(homeForRole(data.role));
    } catch (err) {
      setError(errorText(err, 'Registration failed. Please check your details.'));
    } finally {
      setLoading(false);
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
          <Text style={styles.tagline}>Member Self-Registration</Text>
        </LinearGradient>

        <View style={styles.card}>
          <Text style={styles.cardTitle}>Create member account</Text>
          <Text style={styles.cardSub}>
            Sign up to enroll in a membership plan and track your progress.
          </Text>

          <View style={styles.form}>
            {error ? <Alert variant="error">{error}</Alert> : null}

            <Field
              label="Username *"
              value={username}
              onChangeText={setUsername}
              autoCapitalize="none"
              autoCorrect={false}
              placeholder="choose a username"
            />

            <Field
              label="Email"
              value={email}
              onChangeText={setEmail}
              keyboardType="email-address"
              autoCapitalize="none"
              placeholder="you@example.com"
            />

            <View style={{ gap: 5 }}>
              <Text style={styles.fieldLabel}>Password *</Text>
              <View style={styles.passwordRow}>
                <Field
                  value={password}
                  onChangeText={setPassword}
                  secureTextEntry={!showPw}
                  placeholder="Min 6 characters"
                  style={{ flex: 1 }}
                  inputStyle={{ borderTopRightRadius: 0, borderBottomRightRadius: 0 }}
                />
                <Pressable onPress={() => setShowPw((v) => !v)} style={styles.eyeBtn} hitSlop={8}>
                  <Feather name={showPw ? 'eye-off' : 'eye'} size={18} color={Colors.textFaint} />
                </Pressable>
              </View>
            </View>

            <Field
              label="Confirm Password *"
              value={confirmPw}
              onChangeText={setConfirmPw}
              secureTextEntry={!showPw}
              placeholder="Re-enter password"
            />

            <Button onPress={handleRegister} loading={loading}>
              Create Member Account
            </Button>

            <Pressable onPress={() => router.replace('/login')} style={styles.linkBtn}>
              <Text style={styles.linkText}>Already have an account? Sign in</Text>
            </Pressable>
          </View>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  scroll: { flexGrow: 1, backgroundColor: Colors.bg },
  header: {
    paddingTop: 64,
    paddingBottom: 40,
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
  tagline: {
    fontSize: 11,
    fontWeight: '700',
    color: 'rgba(255,255,255,0.65)',
    letterSpacing: 2,
    textTransform: 'uppercase',
  },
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
  linkBtn: { alignSelf: 'center', paddingVertical: 6 },
  linkText: { fontSize: 13, fontWeight: '700', color: Colors.primary },
});

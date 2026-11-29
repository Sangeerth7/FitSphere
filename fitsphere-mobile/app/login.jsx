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
          </View>

          <Text style={styles.hint}>
            Your role (admin / trainer / member) is detected automatically.
          </Text>
        </View>
      </ScrollView>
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

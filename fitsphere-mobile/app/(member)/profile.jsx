import { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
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
import Button from '../../components/ui/Button';
import Alert from '../../components/ui/Alert';
import Field from '../../components/ui/Field';
import ChangePasswordSection from '../../components/ChangePasswordSection';
import api from '../../services/api';
import { logout } from '../../utils/auth';
import { errorText } from '../../utils/response';
import { Colors, Radius, Shadow } from '../../constants/theme';

const GENDER_OPTIONS = [
  { label: 'Male', value: 'male' },
  { label: 'Female', value: 'female' },
  { label: 'Other', value: 'other' },
];

const FITNESS_LEVEL_OPTIONS = [
  { label: 'Beginner', value: 'beginner' },
  { label: 'Intermediate', value: 'intermediate' },
  { label: 'Advanced', value: 'advanced' },
];

const ACTIVITY_LEVEL_OPTIONS = [
  { label: 'Sedentary', value: 'sedentary' },
  { label: 'Light', value: 'light' },
  { label: 'Moderate', value: 'moderate' },
  { label: 'High', value: 'high' },
  { label: 'Very High', value: 'very_high' },
];

const DIET_PREF_OPTIONS = [
  { label: 'Vegetarian', value: 'vegetarian' },
  { label: 'Non-Veg', value: 'non_vegetarian' },
  { label: 'Vegan', value: 'vegan' },
  { label: 'Eggetarian', value: 'eggetarian' },
];

export default function Profile() {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [successMsg, setSuccessMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  // Personal fields
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [age, setAge] = useState('');
  const [gender, setGender] = useState('male');

  // Body fields
  const [height, setHeight] = useState('');
  const [weight, setWeight] = useState('');

  // Fitness fields
  const [goal, setGoal] = useState('');
  const [activityLevel, setActivityLevel] = useState('moderate');
  const [fitnessLevel, setFitnessLevel] = useState('beginner');
  const [dietPref, setDietPref] = useState('non_vegetarian');
  const [dietaryRestrictions, setDietaryRestrictions] = useState('');

  const loadProfile = useCallback(() => {
    let active = true;
    setErrorMsg('');

    api
      .get('me/')
      .then(({ data }) => {
        if (!active) return;
        setUsername(data.username || '');
        setEmail(data.email || '');
        setPhone(data.phone || data.member?.phone || '');

        const m = data.member;
        if (m) {
          setAge(m.age ? String(m.age) : '');
          setGender(m.gender ? String(m.gender).toLowerCase() : 'male');
          setHeight(m.height ? String(m.height) : '');
          setWeight(m.weight ? String(m.weight) : '');
          setGoal(m.goal || '');
          setActivityLevel(m.activity_level || 'moderate');
          setFitnessLevel(m.fitness_level || 'beginner');
          setDietPref(m.diet_preference || 'non_vegetarian');
          setDietaryRestrictions(m.dietary_restrictions || '');
        }
      })
      .catch((err) => {
        if (active) setErrorMsg(errorText(err, 'Failed to load profile.'));
      })
      .finally(() => {
        if (active) {
          setLoading(false);
          setRefreshing(false);
        }
      });

    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    const cancel = loadProfile();
    return cancel;
  }, [loadProfile]);

  const onRefresh = () => {
    setRefreshing(true);
    setSuccessMsg('');
    loadProfile();
  };

  const handleSave = async () => {
    setSaving(true);
    setSuccessMsg('');
    setErrorMsg('');

    const payload = {
      email: email.trim(),
      phone: phone.trim(),
      age: age ? parseInt(age, 10) : null,
      gender,
      height: height ? parseFloat(height) : null,
      weight: weight ? parseFloat(weight) : null,
      goal: goal.trim(),
      activity_level: activityLevel,
      fitness_level: fitnessLevel,
      diet_preference: dietPref,
      dietary_restrictions: dietaryRestrictions.trim(),
    };

    try {
      await api.patch('me/', payload);
      setSuccessMsg('Profile updated successfully!');
    } catch (err) {
      setErrorMsg(errorText(err, 'Failed to update profile. Please check your inputs.'));
    } finally {
      setSaving(false);
    }
  };

  const handleLogout = async () => {
    await logout();
    router.replace('/login');
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          contentContainerStyle={styles.scroll}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          refreshControl={
            <RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={[Colors.primary]} />
          }
        >
          <PageHeader
            eyebrow="SETTINGS"
            title="My Profile"
            description="Manage your personal information, physical stats, and fitness goals"
          />

          {successMsg ? <Alert variant="success">{successMsg}</Alert> : null}
          {errorMsg ? <Alert variant="error">{errorMsg}</Alert> : null}

          {loading ? (
            <View style={styles.center}>
              <ActivityIndicator size="large" color={Colors.primary} />
              <Text style={styles.loadingText}>Loading profile details...</Text>
            </View>
          ) : (
            <View style={styles.formContainer}>
              {/* Personal Section */}
              <View style={[styles.sectionCard, Shadow.card]}>
                <View style={styles.sectionHeader}>
                  <Feather name="user" size={18} color={Colors.primary} />
                  <Text style={styles.sectionTitle}>Personal Details</Text>
                </View>

                <View style={styles.fieldsGap}>
                  <Field
                    label="Username"
                    value={username}
                    editable={false}
                    inputStyle={styles.disabledInput}
                  />

                  <Field
                    label="Email Address"
                    value={email}
                    onChangeText={setEmail}
                    keyboardType="email-address"
                    autoCapitalize="none"
                    placeholder="e.g. john@example.com"
                  />

                  <Field
                    label="Phone Number"
                    value={phone}
                    onChangeText={setPhone}
                    keyboardType="phone-pad"
                    placeholder="e.g. +91 9876543210"
                  />

                  <View style={styles.rowTwo}>
                    <Field
                      label="Age"
                      value={age}
                      onChangeText={setAge}
                      keyboardType="numeric"
                      placeholder="e.g. 26"
                      style={{ flex: 1 }}
                    />
                  </View>

                  <View style={styles.chipGroupWrapper}>
                    <Text style={styles.fieldLabel}>Gender</Text>
                    <View style={styles.chipRow}>
                      {GENDER_OPTIONS.map((opt) => (
                        <Pressable
                          key={opt.value}
                          onPress={() => setGender(opt.value)}
                          style={[
                            styles.chip,
                            gender === opt.value && styles.chipActive,
                          ]}
                        >
                          <Text
                            style={[
                              styles.chipText,
                              gender === opt.value && styles.chipTextActive,
                            ]}
                          >
                            {opt.label}
                          </Text>
                        </Pressable>
                      ))}
                    </View>
                  </View>
                </View>
              </View>

              {/* Body Measurements Section */}
              <View style={[styles.sectionCard, Shadow.card]}>
                <View style={styles.sectionHeader}>
                  <Feather name="activity" size={18} color={Colors.sky} />
                  <Text style={styles.sectionTitle}>Body Measurements</Text>
                </View>

                <View style={styles.rowTwo}>
                  <Field
                    label="Height (cm)"
                    value={height}
                    onChangeText={setHeight}
                    keyboardType="numeric"
                    placeholder="e.g. 175"
                    style={{ flex: 1 }}
                  />
                  <Field
                    label="Weight (kg)"
                    value={weight}
                    onChangeText={setWeight}
                    keyboardType="numeric"
                    placeholder="e.g. 72.5"
                    style={{ flex: 1 }}
                  />
                </View>
              </View>

              {/* Fitness & Nutrition Section */}
              <View style={[styles.sectionCard, Shadow.card]}>
                <View style={styles.sectionHeader}>
                  <Feather name="target" size={18} color={Colors.amber} />
                  <Text style={styles.sectionTitle}>Fitness & Lifestyle</Text>
                </View>

                <View style={styles.fieldsGap}>
                  <Field
                    label="Primary Goal"
                    value={goal}
                    onChangeText={setGoal}
                    placeholder="e.g. Muscle Gain, Weight Loss"
                  />

                  {/* Fitness Level Chips */}
                  <View style={styles.chipGroupWrapper}>
                    <Text style={styles.fieldLabel}>Fitness Level</Text>
                    <View style={styles.chipRow}>
                      {FITNESS_LEVEL_OPTIONS.map((opt) => (
                        <Pressable
                          key={opt.value}
                          onPress={() => setFitnessLevel(opt.value)}
                          style={[
                            styles.chip,
                            fitnessLevel === opt.value && styles.chipActive,
                          ]}
                        >
                          <Text
                            style={[
                              styles.chipText,
                              fitnessLevel === opt.value && styles.chipTextActive,
                            ]}
                          >
                            {opt.label}
                          </Text>
                        </Pressable>
                      ))}
                    </View>
                  </View>

                  {/* Activity Level Chips */}
                  <View style={styles.chipGroupWrapper}>
                    <Text style={styles.fieldLabel}>Daily Activity Level</Text>
                    <View style={styles.chipRow}>
                      {ACTIVITY_LEVEL_OPTIONS.map((opt) => (
                        <Pressable
                          key={opt.value}
                          onPress={() => setActivityLevel(opt.value)}
                          style={[
                            styles.chip,
                            activityLevel === opt.value && styles.chipActive,
                          ]}
                        >
                          <Text
                            style={[
                              styles.chipText,
                              activityLevel === opt.value && styles.chipTextActive,
                            ]}
                          >
                            {opt.label}
                          </Text>
                        </Pressable>
                      ))}
                    </View>
                  </View>

                  {/* Diet Preference Chips */}
                  <View style={styles.chipGroupWrapper}>
                    <Text style={styles.fieldLabel}>Diet Preference</Text>
                    <View style={styles.chipRow}>
                      {DIET_PREF_OPTIONS.map((opt) => (
                        <Pressable
                          key={opt.value}
                          onPress={() => setDietPref(opt.value)}
                          style={[
                            styles.chip,
                            dietPref === opt.value && styles.chipActive,
                          ]}
                        >
                          <Text
                            style={[
                              styles.chipText,
                              dietPref === opt.value && styles.chipTextActive,
                            ]}
                          >
                            {opt.label}
                          </Text>
                        </Pressable>
                      ))}
                    </View>
                  </View>

                  <Field
                    label="Dietary Restrictions & Allergies"
                    value={dietaryRestrictions}
                    onChangeText={setDietaryRestrictions}
                    placeholder="e.g. Lactose intolerant, nut allergy, gluten free"
                    multiline
                    numberOfLines={3}
                    inputStyle={{ height: 80, textAlignVertical: 'top' }}
                  />
                </View>
              </View>

              {/* Action Buttons */}
              <View style={styles.actionsGap}>
                <Button onPress={handleSave} loading={saving} variant="primary">
                  Save Changes
                </Button>

                <ChangePasswordSection />

                <Button onPress={handleLogout} variant="secondary">
                  Sign Out
                </Button>
              </View>
            </View>
          )}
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
  scroll: {
    paddingHorizontal: 20,
    paddingTop: 16,
    paddingBottom: 40,
    gap: 20,
  },
  center: {
    paddingVertical: 56,
    alignItems: 'center',
    gap: 12,
  },
  loadingText: {
    fontSize: 13,
    color: Colors.textMuted,
  },
  formContainer: {
    gap: 18,
  },
  sectionCard: {
    backgroundColor: Colors.surface,
    borderRadius: Radius.xl,
    borderWidth: 1,
    borderColor: Colors.border,
    padding: 18,
    gap: 16,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderBottomWidth: 1,
    borderBottomColor: Colors.borderLight,
    paddingBottom: 10,
  },
  sectionTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: Colors.text,
  },
  fieldsGap: {
    gap: 14,
  },
  disabledInput: {
    backgroundColor: Colors.surfaceAlt,
    color: Colors.textMuted,
  },
  rowTwo: {
    flexDirection: 'row',
    gap: 12,
  },
  chipGroupWrapper: {
    gap: 6,
  },
  fieldLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: Colors.textSub,
    letterSpacing: 0.1,
  },
  chipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: Radius.md,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  chipActive: {
    backgroundColor: Colors.primary,
    borderColor: Colors.primary,
  },
  chipText: {
    fontSize: 12,
    fontWeight: '700',
    color: Colors.textSub,
  },
  chipTextActive: {
    color: '#ffffff',
  },
  actionsGap: {
    gap: 12,
    marginTop: 6,
  },
});

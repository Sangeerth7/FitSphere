import { useCallback, useEffect, useState } from 'react';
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
import Alert from '../../components/ui/Alert';
import StatCard from '../../components/ui/StatCard';
import api from '../../services/api';
import { fetchAll } from '../../services/lists';
import { errorText, titleCase } from '../../utils/response';
import { Colors, Radius, Shadow } from '../../constants/theme';

export default function Progress() {
  const router = useRouter();
  const [profile, setProfile] = useState(null);
  const [attendance, setAttendance] = useState([]);
  const [workouts, setWorkouts] = useState([]);
  const [dietPlans, setDietPlans] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');

  const loadData = useCallback(() => {
    let active = true;
    setError('');

    Promise.all([
      api.get('me/'),
      fetchAll('attendance/'),
      fetchAll('workouts/'),
      fetchAll('diet-plans/'),
    ])
      .then(([meRes, attendanceRows, workoutRows, dietRows]) => {
        if (!active) return;
        setProfile(meRes.data?.member || null);
        setAttendance(attendanceRows || []);
        setWorkouts(workoutRows || []);
        setDietPlans(dietRows || []);
      })
      .catch((err) => {
        if (active) setError(errorText(err, 'Failed to load progress records.'));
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
    const cancel = loadData();
    return cancel;
  }, [loadData]);

  const onRefresh = () => {
    setRefreshing(true);
    loadData();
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

    if (bmiVal < 18.5) {
      bmiCategory = 'Underweight';
      bmiVariant = 'amber';
    } else if (bmiVal < 25) {
      bmiCategory = 'Normal Weight';
      bmiVariant = 'green';
    } else if (bmiVal < 30) {
      bmiCategory = 'Overweight';
      bmiVariant = 'amber';
    } else {
      bmiCategory = 'Obese';
      bmiVariant = 'rose';
    }
  }

  // Attendance streak calculation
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
    now.setDate(now.getDate() - 1);

    let streak = 0;
    let currentDate = new Date(uniqueDates[0]);
    const diffDaysFromToday = Math.floor(
      (new Date(todayStr) - currentDate) / (1000 * 60 * 60 * 24)
    );

    if (diffDaysFromToday <= 1) {
      streak = 1;
      for (let i = 1; i < uniqueDates.length; i++) {
        const prevDate = new Date(uniqueDates[i]);
        const diff = Math.floor((currentDate - prevDate) / (1000 * 60 * 60 * 24));
        if (diff === 1) {
          streak += 1;
          currentDate = prevDate;
        } else {
          break;
        }
      }
    }
    return streak;
  };

  const sessionsAttended = attendance.filter((a) => a.status === 'present').length;
  const streakDays = calculateStreak(attendance);

  return (
    <SafeAreaView style={styles.safeArea}>
      <ScrollView
        contentContainerStyle={styles.scroll}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={[Colors.primary]} />
        }
      >
        {/* Navigation Bar */}
        <View style={styles.navRow}>
          <Pressable onPress={() => router.back()} style={styles.backBtn} hitSlop={8}>
            <Feather name="arrow-left" size={20} color={Colors.text} />
            <Text style={styles.backText}>Dashboard</Text>
          </Pressable>
        </View>

        <PageHeader
          eyebrow="ANALYTICS"
          title="My Progress"
          description="Body metrics, health indices, and gym performance"
        />

        {error ? <Alert variant="error">{error}</Alert> : null}

        {loading ? (
          <View style={styles.center}>
            <ActivityIndicator size="large" color={Colors.primary} />
            <Text style={styles.loadingText}>Loading progress analytics...</Text>
          </View>
        ) : (
          <View style={styles.container}>
            {/* 4 Stats Cards */}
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

                {/* BMI Gauge / Display */}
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

            {/* Fitness Profile Card */}
            <View style={styles.section}>
              <Text style={styles.sectionTitle}>Fitness Profile</Text>
              <View style={[styles.card, Shadow.card]}>
                <View style={styles.fitnessGrid}>
                  <View style={styles.fitnessItem}>
                    <View style={styles.fitnessIconBox}>
                      <Feather name="target" size={16} color={Colors.primary} />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.fitnessLabel}>FITNESS GOAL</Text>
                      <Text style={styles.fitnessValue}>
                        {titleCase(profile?.goal || 'Not specified')}
                      </Text>
                    </View>
                  </View>

                  <View style={styles.fitnessItem}>
                    <View style={styles.fitnessIconBox}>
                      <Feather name="bar-chart-2" size={16} color={Colors.sky} />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.fitnessLabel}>FITNESS LEVEL</Text>
                      <Text style={styles.fitnessValue}>
                        {titleCase(profile?.fitness_level || 'Beginner')}
                      </Text>
                    </View>
                  </View>

                  <View style={styles.fitnessItem}>
                    <View style={styles.fitnessIconBox}>
                      <Feather name="trending-up" size={16} color={Colors.amber} />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.fitnessLabel}>ACTIVITY LEVEL</Text>
                      <Text style={styles.fitnessValue}>
                        {titleCase(profile?.activity_level || 'Moderate')}
                      </Text>
                    </View>
                  </View>

                  <View style={styles.fitnessItem}>
                    <View style={styles.fitnessIconBox}>
                      <Feather name="zap" size={16} color={Colors.violet} />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.fitnessLabel}>DIET PREFERENCE</Text>
                      <Text style={styles.fitnessValue}>
                        {titleCase(profile?.diet_preference || 'Standard')}
                      </Text>
                    </View>
                  </View>
                </View>

                {profile?.dietary_restrictions ? (
                  <View style={styles.restrictionsBox}>
                    <Text style={styles.restrictionsLabel}>Dietary Restrictions:</Text>
                    <Text style={styles.restrictionsText}>{profile.dietary_restrictions}</Text>
                  </View>
                ) : null}
              </View>
            </View>
          </View>
        )}
      </ScrollView>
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
    paddingTop: 12,
    paddingBottom: 36,
    gap: 20,
  },
  navRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  backBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 6,
    paddingRight: 12,
  },
  backText: {
    fontSize: 14,
    fontWeight: '600',
    color: Colors.text,
  },
  center: {
    paddingVertical: 48,
    alignItems: 'center',
    gap: 12,
  },
  loadingText: {
    fontSize: 13,
    color: Colors.textMuted,
  },
  container: {
    gap: 22,
  },
  statsSection: {
    gap: 12,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: Colors.text,
    letterSpacing: -0.2,
  },
  statsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
  },
  section: {
    gap: 12,
  },
  card: {
    backgroundColor: Colors.surface,
    borderRadius: Radius.xl,
    borderWidth: 1,
    borderColor: Colors.border,
    padding: 18,
    gap: 16,
  },
  metricsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  metricItem: {
    flex: 1,
    alignItems: 'center',
    gap: 4,
  },
  metricDivider: {
    width: 1,
    height: 32,
    backgroundColor: Colors.borderLight,
  },
  metricLabel: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 1,
    color: Colors.textFaint,
  },
  metricValue: {
    fontSize: 15,
    fontWeight: '800',
    color: Colors.text,
  },
  bmiSection: {
    backgroundColor: Colors.surfaceAlt,
    borderRadius: Radius.lg,
    borderWidth: 1,
    borderColor: Colors.borderLight,
    padding: 16,
    gap: 12,
  },
  bmiHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  bmiTitle: {
    fontSize: 14,
    fontWeight: '800',
    color: Colors.text,
  },
  bmiSub: {
    fontSize: 11,
    color: Colors.textMuted,
    marginTop: 2,
  },
  bmiValueBox: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 6,
  },
  bmiNumber: {
    fontSize: 32,
    fontWeight: '900',
    color: Colors.text,
    letterSpacing: -1,
  },
  bmiUnit: {
    fontSize: 13,
    fontWeight: '700',
    color: Colors.textMuted,
  },
  fitnessGrid: {
    gap: 14,
  },
  fitnessItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  fitnessIconBox: {
    width: 36,
    height: 36,
    borderRadius: Radius.md,
    backgroundColor: Colors.surfaceAlt,
    borderWidth: 1,
    borderColor: Colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  fitnessLabel: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 1,
    color: Colors.textFaint,
  },
  fitnessValue: {
    fontSize: 14,
    fontWeight: '700',
    color: Colors.text,
    marginTop: 2,
  },
  restrictionsBox: {
    backgroundColor: Colors.surfaceAlt,
    padding: 12,
    borderRadius: Radius.md,
    borderWidth: 1,
    borderColor: Colors.borderLight,
    gap: 4,
  },
  restrictionsLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: Colors.textSub,
  },
  restrictionsText: {
    fontSize: 13,
    color: Colors.textMuted,
  },
});

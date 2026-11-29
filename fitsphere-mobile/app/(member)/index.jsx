import { useCallback, useEffect, useState } from 'react';
import {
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
import StatCard from '../../components/ui/StatCard';
import Alert from '../../components/ui/Alert';
import Badge from '../../components/ui/Badge';
import { fetchAll } from '../../services/lists';
import { getUsername } from '../../utils/auth';
import { errorText, titleCase } from '../../utils/response';
import { Colors, Radius, Shadow } from '../../constants/theme';

export default function MemberDashboard() {
  const router = useRouter();
  const [username, setUsername] = useState('');
  const [enrollments, setEnrollments] = useState([]);
  const [workouts, setWorkouts] = useState([]);
  const [dietPlans, setDietPlans] = useState([]);
  const [attendance, setAttendance] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');

  const loadData = useCallback(() => {
    let active = true;
    setError('');

    getUsername().then((name) => {
      if (active && name) setUsername(name);
    });

    Promise.all([
      fetchAll('enrollments/'),
      fetchAll('workouts/'),
      fetchAll('diet-plans/'),
      fetchAll('attendance/'),
    ])
      .then(([enrollmentRows, workoutRows, dietRows, attendanceRows]) => {
        if (!active) return;
        setEnrollments(enrollmentRows || []);
        setWorkouts(workoutRows || []);
        setDietPlans(dietRows || []);
        setAttendance(attendanceRows || []);
      })
      .catch((err) => {
        if (active) setError(errorText(err, 'Failed to load dashboard data.'));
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

  const getGreeting = () => {
    const hour = new Date().getHours();
    if (hour < 12) return 'Good morning';
    if (hour < 17) return 'Good afternoon';
    return 'Good evening';
  };

  // Derive stats
  const latestEnrollment =
    enrollments.find((e) => e.status === 'active') || enrollments[0];
  const membershipStatus = latestEnrollment
    ? `${latestEnrollment.plan_tier ? `${titleCase(latestEnrollment.plan_tier)} · ` : ''}${titleCase(latestEnrollment.status || 'Active')}`
    : 'None';

  const latestWorkout = workouts[0];
  const workoutTitle = latestWorkout
    ? (latestWorkout.title || 'Assigned')
    : 'None';

  const activeDiet = dietPlans[0];
  const dietCalories = activeDiet?.calories_target
    ? `${activeDiet.calories_target} kcal`
    : activeDiet
    ? 'Assigned'
    : 'None';

  const presentVisits = attendance.filter((a) => a.status === 'present').length;

  const quickLinks = [
    {
      title: 'View Membership',
      description: latestEnrollment ? `${latestEnrollment.plan_name || 'Plan'} details` : 'Check plans and payments',
      icon: 'award',
      color: Colors.primary,
      bg: Colors.primaryLight,
      path: '/(member)/membership',
    },
    {
      title: 'Open Workout',
      description: latestWorkout ? latestWorkout.title : 'View assigned routine',
      icon: 'activity',
      color: Colors.sky,
      bg: Colors.skyBg,
      path: '/(member)/workout',
    },
    {
      title: 'Open Diet',
      description: activeDiet ? `${activeDiet.name || 'Meal plan'}` : 'View nutrition schedule',
      icon: 'zap',
      color: Colors.amber,
      bg: Colors.amberBg,
      path: '/(member)/diet',
    },
    {
      title: 'My Attendance',
      description: `${presentVisits} sessions present · Tap to check in`,
      icon: 'check-circle',
      color: Colors.violet,
      bg: Colors.violetBg,
      path: '/(member)/attendance',
    },
    {
      title: 'My Progress',
      description: 'Body metrics & consistency streak',
      icon: 'trending-up',
      color: '#059669',
      bg: '#ecfdf5',
      path: '/(member)/progress',
    },
  ];

  return (
    <SafeAreaView style={styles.safeArea}>
      <ScrollView
        contentContainerStyle={styles.scroll}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={[Colors.primary]} />
        }
      >
        {/* Header Greeting */}
        <View style={styles.header}>
          <View style={styles.greetingContainer}>
            <Text style={styles.greetingLabel}>{getGreeting()},</Text>
            <Text style={styles.usernameText}>{username || 'Member'}</Text>
          </View>
          <Pressable
            onPress={() => router.push('/(member)/profile')}
            style={styles.avatarButton}
            hitSlop={8}
          >
            <Feather name="user" size={20} color={Colors.primary} />
          </Pressable>
        </View>

        {error ? (
          <View style={styles.alertContainer}>
            <Alert variant="error">{error}</Alert>
          </View>
        ) : null}

        {/* 4 Stat Cards Grid */}
        <View style={styles.statsSection}>
          <Text style={styles.sectionTitle}>Overview</Text>
          <View style={styles.statsGrid}>
            <StatCard
              icon={(props) => <Feather name="award" {...props} />}
              label="Membership"
              value={loading ? undefined : membershipStatus}
              iconColor={Colors.primary}
              iconBg={Colors.primaryLight}
            />
            <StatCard
              icon={(props) => <Feather name="activity" {...props} />}
              label="Latest Workout"
              value={loading ? undefined : workoutTitle}
              iconColor={Colors.sky}
              iconBg={Colors.skyBg}
            />
            <StatCard
              icon={(props) => <Feather name="zap" {...props} />}
              label="Diet Calories"
              value={loading ? undefined : dietCalories}
              iconColor={Colors.amber}
              iconBg={Colors.amberBg}
            />
            <StatCard
              icon={(props) => <Feather name="check-circle" {...props} />}
              label="Visits Present"
              value={loading ? undefined : presentVisits}
              iconColor={Colors.violet}
              iconBg={Colors.violetBg}
            />
          </View>
        </View>

        {/* Quick Links Section */}
        <View style={styles.quickLinksSection}>
          <Text style={styles.sectionTitle}>Quick Actions</Text>
          <View style={styles.linksContainer}>
            {quickLinks.map((item, index) => (
              <Pressable
                key={index}
                style={({ pressed }) => [
                  styles.linkCard,
                  Shadow.card,
                  pressed && styles.cardPressed,
                ]}
                onPress={() => router.push(item.path)}
              >
                <View style={[styles.linkIconBox, { backgroundColor: item.bg }]}>
                  <Feather name={item.icon} size={20} color={item.color} />
                </View>
                <View style={styles.linkInfo}>
                  <Text style={styles.linkTitle}>{item.title}</Text>
                  <Text style={styles.linkDescription} numberOfLines={1}>
                    {item.description}
                  </Text>
                </View>
                <Feather name="chevron-right" size={18} color={Colors.textFaint} />
              </Pressable>
            ))}
          </View>
        </View>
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
    paddingTop: 16,
    paddingBottom: 32,
    gap: 22,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 8,
  },
  greetingContainer: {
    gap: 2,
  },
  greetingLabel: {
    fontSize: 13,
    fontWeight: '600',
    color: Colors.textMuted,
    letterSpacing: 0.2,
  },
  usernameText: {
    fontSize: 24,
    fontWeight: '800',
    color: Colors.text,
    letterSpacing: -0.5,
  },
  avatarButton: {
    width: 44,
    height: 44,
    borderRadius: Radius.full,
    backgroundColor: Colors.primaryLight,
    borderWidth: 1,
    borderColor: Colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  alertContainer: {
    marginBottom: 4,
  },
  sectionTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: Colors.text,
    marginBottom: 12,
    letterSpacing: -0.2,
  },
  statsSection: {
    gap: 4,
  },
  statsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
  },
  quickLinksSection: {
    gap: 4,
  },
  linksContainer: {
    gap: 10,
  },
  linkCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.surface,
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderRadius: Radius.xl,
    borderWidth: 1,
    borderColor: Colors.border,
    gap: 14,
  },
  cardPressed: {
    opacity: 0.8,
    backgroundColor: Colors.surfaceAlt,
  },
  linkIconBox: {
    width: 42,
    height: 42,
    borderRadius: Radius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  linkInfo: {
    flex: 1,
    gap: 2,
  },
  linkTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: Colors.text,
  },
  linkDescription: {
    fontSize: 12,
    color: Colors.textMuted,
  },
});

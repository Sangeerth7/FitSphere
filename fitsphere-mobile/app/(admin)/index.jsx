import { useCallback, useEffect, useState } from 'react';
import {
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Feather } from '@expo/vector-icons';
import { Colors, Radius, Shadow } from '../../constants/theme';
import StatCard from '../../components/ui/StatCard';
import PageHeader from '../../components/ui/PageHeader';
import Alert from '../../components/ui/Alert';
import { fetchAll } from '../../services/lists';
import { getUsername } from '../../utils/auth';
import { errorText } from '../../utils/response';

export default function AdminDashboard() {
  const router = useRouter();
  const [username, setUsername] = useState('Admin');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [data, setData] = useState({
    members: [],
    trainers: [],
    plans: [],
    enrollments: [],
    payments: [],
    attendance: [],
  });

  const getGreeting = () => {
    const hours = new Date().getHours();
    if (hours < 12) return 'Good morning';
    if (hours < 17) return 'Good afternoon';
    return 'Good evening';
  };

  const loadData = useCallback(async () => {
    try {
      const [members, trainers, plans, enrollments, payments, attendance] = await Promise.all([
        fetchAll('members/'),
        fetchAll('trainers/'),
        fetchAll('plans/'),
        fetchAll('enrollments/'),
        fetchAll('payments/'),
        fetchAll('attendance/'),
      ]);
      setData({ members, trainers, plans, enrollments, payments, attendance });
      setError('');
    } catch (err) {
      setError(errorText(err, 'Failed to load dashboard data. Please try again.'));
    }
  }, []);

  useEffect(() => {
    let active = true;
    getUsername().then((name) => {
      if (active && name) setUsername(name);
    });

    loadData().finally(() => {
      if (active) setLoading(false);
    });

    return () => {
      active = false;
    };
  }, [loadData]);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await loadData();
    setRefreshing(false);
  }, [loadData]);

  // Derived metrics
  const totalMembers = loading ? undefined : data.members.length;
  const totalTrainers = loading ? undefined : data.trainers.length;
  const activePlans = loading
    ? undefined
    : data.plans.filter((p) => p.active !== false).length;
  const totalEnrollments = loading ? undefined : data.enrollments.length;

  const totalRevenue = loading
    ? undefined
    : data.payments
        .filter((p) => p.status === 'paid')
        .reduce((sum, p) => sum + (parseFloat(p.amount) || 0), 0);

  const formattedRevenue =
    totalRevenue !== undefined
      ? `₹${Math.round(totalRevenue).toLocaleString('en-IN')}`
      : undefined;

  const todayStr = new Date().toISOString().slice(0, 10);
  const todayAttendance = loading
    ? undefined
    : data.attendance.filter(
        (a) => a.date === todayStr && (a.status === 'present' || !a.status)
      ).length;

  const quickLinks = [
    {
      title: 'Members',
      subtitle: `${data.members.length} registered`,
      icon: 'users',
      route: '/(admin)/members',
      bg: Colors.primaryLight,
      color: Colors.primaryDark,
    },
    {
      title: 'Trainers',
      subtitle: `${data.trainers.length} staff`,
      icon: 'user-check',
      route: '/(admin)/trainers',
      bg: Colors.skyBg,
      color: Colors.sky,
    },
    {
      title: 'Plans',
      subtitle: `${data.plans.length} packages`,
      icon: 'bar-chart-2',
      route: '/(admin)/plans',
      bg: Colors.amberBg,
      color: Colors.amber,
    },
    {
      title: 'Enrollments',
      subtitle: `${data.enrollments.length} subscriptions`,
      icon: 'clipboard',
      route: '/(admin)/enrollments',
      bg: Colors.violetBg,
      color: Colors.violet,
    },
    {
      title: 'Payments',
      subtitle: 'Financial logs',
      icon: 'credit-card',
      route: '/(admin)/payments',
      bg: '#eef2ff',
      color: '#4338ca',
    },
    {
      title: 'Attendance',
      subtitle: 'Daily check-ins',
      icon: 'check-square',
      route: '/(admin)/attendance',
      bg: '#ecfdf5',
      color: '#047857',
    },
    {
      title: 'Workouts',
      subtitle: 'Routine assignments',
      icon: 'activity',
      route: '/(admin)/workouts',
      bg: '#fff7ed',
      color: '#c2410c',
    },
    {
      title: 'Diets',
      subtitle: 'Nutrition plans',
      icon: 'pie-chart',
      route: '/(admin)/diets',
      bg: '#fdf2f8',
      color: '#be185d',
    },
  ];

  return (
    <SafeAreaView edges={['top']} style={styles.safeArea}>
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            tintColor={Colors.primary}
            colors={[Colors.primary]}
          />
        }
      >
        {/* Welcome Section */}
        <View style={styles.greetingSection}>
          <PageHeader
            eyebrow="Admin Portal"
            title={`${getGreeting()}, ${username}`}
            description="Here is an overview of FitSphere's latest operations, staff, and gym performance."
          />
        </View>

        {error ? (
          <View style={styles.alertWrapper}>
            <Alert variant="error">{error}</Alert>
          </View>
        ) : null}

        {/* Stat Cards 2-column Grid */}
        <View style={styles.statsContainer}>
          <Text style={styles.sectionHeading}>Key Performance Metrics</Text>
          <View style={styles.statsRow}>
            <StatCard
              icon={(props) => <Feather name="users" {...props} />}
              label="Total Members"
              value={totalMembers}
              iconColor={Colors.primary}
              iconBg={Colors.primaryLight}
            />
            <StatCard
              icon={(props) => <Feather name="user-check" {...props} />}
              label="Trainers"
              value={totalTrainers}
              iconColor={Colors.sky}
              iconBg={Colors.skyBg}
            />
          </View>
          <View style={styles.statsRow}>
            <StatCard
              icon={(props) => <Feather name="bar-chart-2" {...props} />}
              label="Active Plans"
              value={activePlans}
              iconColor={Colors.amber}
              iconBg={Colors.amberBg}
            />
            <StatCard
              icon={(props) => <Feather name="clipboard" {...props} />}
              label="Enrollments"
              value={totalEnrollments}
              iconColor={Colors.violet}
              iconBg={Colors.violetBg}
            />
          </View>
          <View style={styles.statsRow}>
            <StatCard
              icon={(props) => <Feather name="credit-card" {...props} />}
              label="Total Revenue"
              value={formattedRevenue}
              iconColor="#047857"
              iconBg="#ecfdf5"
            />
            <StatCard
              icon={(props) => <Feather name="calendar" {...props} />}
              label="Attendance Today"
              value={todayAttendance}
              iconColor="#c2410c"
              iconBg="#fff7ed"
            />
          </View>
        </View>

        {/* Quick Links Section */}
        <View style={styles.quickLinksSection}>
          <Text style={styles.sectionHeading}>Management Shortcuts</Text>
          <View style={styles.linksGrid}>
            {quickLinks.map((item) => (
              <Pressable
                key={item.title}
                onPress={() => router.push(item.route)}
                style={({ pressed }) => [
                  styles.linkCard,
                  Shadow.card,
                  pressed && styles.cardPressed,
                ]}
              >
                <View style={[styles.linkIconBox, { backgroundColor: item.bg }]}>
                  <Feather name={item.icon} size={20} color={item.color} />
                </View>
                <View style={styles.linkInfo}>
                  <Text style={styles.linkTitle}>{item.title}</Text>
                  <Text style={styles.linkSubtitle} numberOfLines={1}>
                    {item.subtitle}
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
  scrollContent: {
    padding: 18,
    paddingBottom: 36,
  },
  greetingSection: {
    marginBottom: 16,
  },
  alertWrapper: {
    marginBottom: 16,
  },
  sectionHeading: {
    fontSize: 14,
    fontWeight: '700',
    color: Colors.textSub,
    letterSpacing: 0.3,
    marginBottom: 12,
    textTransform: 'uppercase',
  },
  statsContainer: {
    marginBottom: 24,
  },
  statsRow: {
    flexDirection: 'row',
    gap: 12,
    marginBottom: 12,
  },
  quickLinksSection: {
    marginBottom: 16,
  },
  linksGrid: {
    gap: 10,
  },
  linkCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.surface,
    paddingVertical: 14,
    paddingHorizontal: 16,
    borderRadius: Radius.lg,
    borderWidth: 1,
    borderColor: Colors.border,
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
    marginRight: 14,
  },
  linkInfo: {
    flex: 1,
  },
  linkTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: Colors.text,
  },
  linkSubtitle: {
    fontSize: 12,
    color: Colors.textMuted,
    marginTop: 2,
  },
});

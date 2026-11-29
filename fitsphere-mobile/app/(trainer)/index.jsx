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
import StatCard from '../../components/ui/StatCard';
import Alert from '../../components/ui/Alert';
import { Colors, Radius, Shadow } from '../../constants/theme';
import { fetchAll } from '../../services/lists';
import { getUsername } from '../../utils/auth';
import { errorText } from '../../utils/response';

function getGreeting() {
  const hour = new Date().getHours();
  if (hour < 12) return 'Good morning';
  if (hour < 17) return 'Good afternoon';
  return 'Good evening';
}

export default function TrainerDashboard() {
  const router = useRouter();
  const [username, setUsername] = useState('Trainer');
  const [stats, setStats] = useState({ members: 0, workouts: 0, diets: 0, attendance: 0 });
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');

  const loadData = useCallback(async () => {
    setError('');
    try {
      const [user, workouts, diets, attendance] = await Promise.all([
        getUsername(),
        fetchAll('workouts/'),
        fetchAll('diet-plans/'),
        fetchAll('attendance/'),
      ]);
      if (user) setUsername(user);
      const memberIds = new Set((workouts || []).map((plan) => plan.member).filter(Boolean));
      setStats({
        members: memberIds.size,
        workouts: (workouts || []).length,
        diets: (diets || []).length,
        attendance: (attendance || []).length,
      });
    } catch (err) {
      setError(errorText(err, 'Some trainer metrics could not be loaded.'));
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const user = await getUsername();
        if (active && user) setUsername(user);
        const [workouts, diets, attendance] = await Promise.all([
          fetchAll('workouts/'),
          fetchAll('diet-plans/'),
          fetchAll('attendance/'),
        ]);
        if (!active) return;
        const memberIds = new Set((workouts || []).map((plan) => plan.member).filter(Boolean));
        setStats({
          members: memberIds.size,
          workouts: (workouts || []).length,
          diets: (diets || []).length,
          attendance: (attendance || []).length,
        });
      } catch (err) {
        if (active) setError(errorText(err, 'Some trainer metrics could not be loaded.'));
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  const onRefresh = () => {
    setRefreshing(true);
    loadData();
  };

  const quickLinks = [
    {
      label: 'Review members and generate a plan',
      route: '/(trainer)/members',
      icon: 'users',
    },
    {
      label: 'Open workout plans',
      route: '/(trainer)/workouts',
      icon: 'activity',
    },
    {
      label: 'Open diet plans',
      route: '/(trainer)/diets',
      icon: 'zap',
    },
    {
      label: 'Mark attendance',
      route: '/(trainer)/attendance',
      icon: 'calendar',
    },
  ];

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'left', 'right']}>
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
        {/* Header Greeting */}
        <View style={styles.header}>
          <Text style={styles.eyebrow}>TRAINER PORTAL</Text>
          <Text style={styles.title}>
            {getGreeting()}, {username}.
          </Text>
          <Text style={styles.subtitle}>
            Plans you create are tied to your trainer profile. Diet plans are shared with the coaching team.
          </Text>
        </View>

        {error ? <Alert variant="error">{error}</Alert> : null}

        {/* 4 Stat Cards */}
        <View style={styles.statsContainer}>
          <View style={styles.statRow}>
            <StatCard
              icon={({ size, color }) => <Feather name="users" size={size} color={color} />}
              label="Members on plans"
              value={loading ? undefined : stats.members}
              iconBg={Colors.primaryLight}
              iconColor={Colors.primaryDark}
            />
            <StatCard
              icon={({ size, color }) => <Feather name="activity" size={size} color={color} />}
              label="My workout plans"
              value={loading ? undefined : stats.workouts}
              iconBg="#eef6f1"
              iconColor={Colors.primaryDark}
            />
          </View>
          <View style={styles.statRow}>
            <StatCard
              icon={({ size, color }) => <Feather name="zap" size={size} color={color} />}
              label="Diet plans"
              value={loading ? undefined : stats.diets}
              iconBg={Colors.amberBg}
              iconColor={Colors.amber}
            />
            <StatCard
              icon={({ size, color }) => <Feather name="calendar" size={size} color={color} />}
              label="Attendance records"
              value={loading ? undefined : stats.attendance}
              iconBg={Colors.skyBg}
              iconColor={Colors.sky}
            />
          </View>
        </View>

        {/* Quick Links Section */}
        <View style={[styles.card, Shadow.card]}>
          <View style={styles.cardHeader}>
            <Feather name="compass" size={18} color={Colors.primary} />
            <Text style={styles.cardTitle}>Today’s coaching desk</Text>
          </View>
          <View style={styles.linksList}>
            {quickLinks.map((item) => (
              <Pressable
                key={item.route}
                onPress={() => router.push(item.route)}
                style={({ pressed }) => [
                  styles.linkItem,
                  pressed && styles.linkItemPressed,
                ]}
              >
                <View style={styles.linkLeft}>
                  <View style={styles.linkIconBox}>
                    <Feather name={item.icon} size={16} color={Colors.primary} />
                  </View>
                  <Text style={styles.linkLabel}>{item.label}</Text>
                </View>
                <Feather name="arrow-right" size={16} color={Colors.textFaint} />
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
  container: {
    padding: 20,
    paddingBottom: 32,
    gap: 20,
  },
  header: {
    gap: 6,
  },
  eyebrow: {
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 2,
    color: Colors.primary,
    textTransform: 'uppercase',
  },
  title: {
    fontSize: 26,
    fontWeight: '800',
    color: Colors.text,
    letterSpacing: -0.5,
  },
  subtitle: {
    fontSize: 13,
    color: Colors.textMuted,
    lineHeight: 20,
  },
  statsContainer: {
    gap: 12,
  },
  statRow: {
    flexDirection: 'row',
    gap: 12,
  },
  card: {
    backgroundColor: Colors.surface,
    borderRadius: Radius.xl,
    borderWidth: 1,
    borderColor: Colors.border,
    padding: 18,
    gap: 14,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  cardTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: Colors.text,
  },
  linksList: {
    gap: 10,
  },
  linkItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: Colors.surfaceAlt,
    borderRadius: Radius.lg,
    borderWidth: 1,
    borderColor: Colors.borderLight,
    paddingVertical: 13,
    paddingHorizontal: 14,
  },
  linkItemPressed: {
    backgroundColor: Colors.primaryLight,
    borderColor: '#c0deca',
  },
  linkLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    flex: 1,
    paddingRight: 8,
  },
  linkIconBox: {
    width: 32,
    height: 32,
    borderRadius: Radius.sm,
    backgroundColor: Colors.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  linkLabel: {
    fontSize: 14,
    fontWeight: '600',
    color: Colors.textSub,
    flex: 1,
  },
});

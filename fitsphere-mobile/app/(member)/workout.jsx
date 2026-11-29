import { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Feather } from '@expo/vector-icons';
import PageHeader from '../../components/ui/PageHeader';
import Badge from '../../components/ui/Badge';
import Alert from '../../components/ui/Alert';
import EmptyState from '../../components/ui/EmptyState';
import WorkoutSplitSchedule from '../../components/WorkoutSplitSchedule';
import { fetchAll } from '../../services/lists';
import { errorText, formatDate } from '../../utils/response';
import { Colors, Radius, Shadow } from '../../constants/theme';

export default function Workout() {
  const [plans, setPlans] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');

  const loadData = useCallback(() => {
    let active = true;
    setError('');

    fetchAll('workouts/')
      .then((rows) => {
        if (active) setPlans(rows || []);
      })
      .catch((err) => {
        if (active) setError(errorText(err, 'Failed to load workout routine.'));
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

  const activePlan = plans[0];
  const exercises = activePlan?.exercises || [];

  return (
    <SafeAreaView style={styles.safeArea}>
      <ScrollView
        contentContainerStyle={styles.scroll}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={[Colors.primary]} />
        }
      >
        <PageHeader
          eyebrow="FITNESS ROUTINE"
          title="My Workout"
          description="Your tailored workout routine and exercises"
        />

        {error ? <Alert variant="error">{error}</Alert> : null}

        {loading ? (
          <View style={styles.center}>
            <ActivityIndicator size="large" color={Colors.primary} />
            <Text style={styles.loadingText}>Loading workout routine...</Text>
          </View>
        ) : !activePlan ? (
          <EmptyState
            icon={(props) => <Feather name="activity" {...props} />}
            title="No Workout Plan Assigned"
            description="Your trainer has not assigned a workout plan yet. Request one during your next gym visit!"
          />
        ) : (
          <View style={styles.container}>
            {/* Active Plan Overview Card */}
            <View style={[styles.planCard, Shadow.card]}>
              <View style={styles.planHeader}>
                <View style={styles.planTitleBox}>
                  <Text style={styles.planTitle}>{activePlan.title}</Text>
                  {activePlan.trainer_name ? (
                    <Text style={styles.trainerText}>
                      Assigned by {activePlan.trainer_name}
                    </Text>
                  ) : null}
                </View>
                <Badge variant="green">
                  {exercises.length} {exercises.length === 1 ? 'Exercise' : 'Exercises'}
                </Badge>
              </View>

              {activePlan.description ? (
                <Text style={styles.planDesc}>{activePlan.description}</Text>
              ) : null}

              <View style={styles.divider} />

              <View style={styles.metaRow}>
                <View style={styles.metaCol}>
                  <Feather name="calendar" size={14} color={Colors.textFaint} />
                  <Text style={styles.metaDate}>
                    Started: {formatDate(activePlan.created_at)}
                  </Text>
                </View>
                <View style={styles.metaCol}>
                  <Feather name="clock" size={14} color={Colors.textFaint} />
                  <Text style={styles.metaDate}>
                    Updated: {formatDate(activePlan.updated_at || activePlan.created_at)}
                  </Text>
                </View>
              </View>
            </View>

            {/* Exercises List grouped by day & body part */}
            <View style={styles.exerciseSection}>
              <View style={styles.sectionTitleRow}>
                <Text style={styles.sectionTitle}>Weekly Split Schedule</Text>
                <Text style={styles.sectionCount}>{exercises.length} total</Text>
              </View>

              {exercises.length === 0 ? (
                <EmptyState
                  icon={(props) => <Feather name="list" {...props} />}
                  title="No Exercises Added"
                  description="This workout plan currently has no exercises listed."
                />
              ) : (
                <WorkoutSplitSchedule exercises={exercises} />
              )}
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
    paddingTop: 16,
    paddingBottom: 36,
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
  container: {
    gap: 24,
  },
  planCard: {
    backgroundColor: Colors.surface,
    borderRadius: Radius.xl,
    borderWidth: 1,
    borderColor: Colors.border,
    padding: 18,
    gap: 14,
  },
  planHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 12,
  },
  planTitleBox: {
    flex: 1,
    gap: 2,
  },
  planTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: Colors.text,
    letterSpacing: -0.3,
  },
  trainerText: {
    fontSize: 12,
    fontWeight: '600',
    color: Colors.primary,
  },
  planDesc: {
    fontSize: 13,
    color: Colors.textSub,
    lineHeight: 19,
  },
  divider: {
    height: 1,
    backgroundColor: Colors.borderLight,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 12,
  },
  metaCol: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  metaDate: {
    fontSize: 11,
    fontWeight: '600',
    color: Colors.textFaint,
  },
  exerciseSection: {
    gap: 12,
  },
  sectionTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: Colors.text,
    letterSpacing: -0.2,
  },
  sectionCount: {
    fontSize: 12,
    fontWeight: '600',
    color: Colors.textMuted,
  },
  exerciseList: {
    gap: 12,
  },
  exerciseCard: {
    backgroundColor: Colors.surface,
    borderRadius: Radius.xl,
    borderWidth: 1,
    borderColor: Colors.border,
    padding: 16,
    gap: 12,
  },
  exerciseHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 14,
  },
  indexCircle: {
    width: 38,
    height: 38,
    borderRadius: Radius.full,
    backgroundColor: Colors.surfaceAlt,
    borderWidth: 1,
    borderColor: Colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  indexNumber: {
    fontSize: 13,
    fontWeight: '800',
    color: Colors.textSub,
  },
  exerciseInfo: {
    flex: 1,
    gap: 6,
  },
  exerciseName: {
    fontSize: 15,
    fontWeight: '800',
    color: Colors.text,
  },
  metricsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 8,
  },
  metricChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: Colors.primaryLight,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: Radius.sm,
  },
  metricText: {
    fontSize: 11,
    fontWeight: '700',
    color: Colors.primaryDark,
  },
  restChip: {
    backgroundColor: Colors.skyBg,
  },
  restText: {
    color: Colors.sky,
  },
  notesBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    backgroundColor: Colors.surfaceAlt,
    padding: 10,
    borderRadius: Radius.md,
    borderWidth: 1,
    borderColor: Colors.borderLight,
    gap: 8,
  },
  notesIcon: {
    marginTop: 2,
  },
  notesText: {
    flex: 1,
    fontSize: 12,
    color: Colors.textMuted,
    lineHeight: 17,
  },
});

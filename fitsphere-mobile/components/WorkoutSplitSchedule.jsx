import { useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { Colors, Radius } from '../constants/theme';
import Badge from './ui/Badge';
import { groupExercisesByDay } from '../utils/workoutSplit';

export default function WorkoutSplitSchedule({ exercises = [], emptyText = 'No exercises listed in this plan.' }) {
  const dayGroups = useMemo(() => groupExercisesByDay(exercises), [exercises]);
  const [selectedDayKey, setSelectedDayKey] = useState(() => dayGroups[0]?.key || 'all');

  useEffect(() => {
    if (dayGroups.length === 0) {
      setSelectedDayKey('all');
      return;
    }
    if (selectedDayKey !== 'all' && !dayGroups.some((g) => g.key === selectedDayKey)) {
      setSelectedDayKey(dayGroups[0].key);
    }
  }, [dayGroups, selectedDayKey]);

  if (!exercises || exercises.length === 0) {
    return <Text style={styles.emptyText}>{emptyText}</Text>;
  }

  const showTabs = dayGroups.length > 1;
  const visibleGroups =
    selectedDayKey === 'all' || !showTabs
      ? dayGroups
      : dayGroups.filter((g) => g.key === selectedDayKey);

  return (
    <View style={styles.wrapper}>
      {showTabs ? (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.tabsRow}
        >
          {dayGroups.map((group) => {
            const active = selectedDayKey === group.key;
            return (
              <Pressable
                key={group.key}
                onPress={() => setSelectedDayKey(group.key)}
                style={[styles.dayTab, active && styles.dayTabActive]}
              >
                <Text style={[styles.dayTabText, active && styles.dayTabTextActive]}>
                  {group.shortLabel}
                </Text>
                <View style={[styles.countPill, active && styles.countPillActive]}>
                  <Text style={[styles.countPillText, active && styles.countPillTextActive]}>
                    {group.exercises.length}
                  </Text>
                </View>
              </Pressable>
            );
          })}
          <Pressable
            onPress={() => setSelectedDayKey('all')}
            style={[styles.dayTab, selectedDayKey === 'all' && styles.dayTabActive]}
          >
            <Text style={[styles.dayTabText, selectedDayKey === 'all' && styles.dayTabTextActive]}>
              All Days ({exercises.length})
            </Text>
          </Pressable>
        </ScrollView>
      ) : null}

      <View style={styles.groupsList}>
        {visibleGroups.map((group) => (
          <View key={group.key} style={styles.daySection}>
            <View style={styles.dayHeader}>
              <View style={styles.dayHeaderLeft}>
                <Feather name="calendar" size={14} color={Colors.primary} />
                <Text style={styles.dayTitle}>{group.label}</Text>
              </View>
              <Badge variant="green">
                {group.exercises.length} {group.exercises.length === 1 ? 'exercise' : 'exercises'}
              </Badge>
            </View>

            <View style={styles.exerciseList}>
              {group.exercises.map((ex, idx) => (
                <View key={ex.id ?? `${group.key}-${idx}`} style={styles.exerciseItem}>
                  <View style={styles.exerciseIndexBox}>
                    <Text style={styles.exerciseIndexText}>{idx + 1}</Text>
                  </View>
                  <View style={styles.exerciseDetails}>
                    <Text style={styles.exerciseName}>{ex.name}</Text>
                    <View style={styles.metricsRow}>
                      <View style={styles.metricChip}>
                        <Feather name="repeat" size={11} color={Colors.primaryDark} />
                        <Text style={styles.metricText}>
                          {ex.sets} sets × {ex.reps} reps
                        </Text>
                      </View>
                      <View style={[styles.metricChip, styles.restChip]}>
                        <Feather name="clock" size={11} color={Colors.sky} />
                        <Text style={[styles.metricText, styles.restText]}>
                          {ex.rest_seconds ?? 60}s rest
                        </Text>
                      </View>
                    </View>
                    {ex.cue ? <Text style={styles.exerciseNotes}>{ex.cue}</Text> : null}
                  </View>
                </View>
              ))}
            </View>
          </View>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    gap: 12,
  },
  emptyText: {
    fontSize: 13,
    color: Colors.textFaint,
    fontStyle: 'italic',
  },
  tabsRow: {
    flexDirection: 'row',
    gap: 8,
    paddingVertical: 2,
  },
  dayTab: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: Radius.pill,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  dayTabActive: {
    backgroundColor: Colors.primary,
    borderColor: Colors.primary,
  },
  dayTabText: {
    fontSize: 12,
    fontWeight: '700',
    color: Colors.textSub,
  },
  dayTabTextActive: {
    color: '#fff',
  },
  countPill: {
    backgroundColor: Colors.primaryLight,
    borderRadius: Radius.pill,
    paddingHorizontal: 6,
    paddingVertical: 1,
  },
  countPillActive: {
    backgroundColor: 'rgba(255,255,255,0.22)',
  },
  countPillText: {
    fontSize: 10,
    fontWeight: '800',
    color: Colors.primaryDark,
  },
  countPillTextActive: {
    color: '#fff',
  },
  groupsList: {
    gap: 14,
  },
  daySection: {
    gap: 8,
  },
  dayHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    paddingHorizontal: 2,
  },
  dayHeaderLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flex: 1,
  },
  dayTitle: {
    fontSize: 13,
    fontWeight: '800',
    color: Colors.text,
    flex: 1,
  },
  exerciseList: {
    gap: 8,
  },
  exerciseItem: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    backgroundColor: Colors.surface,
    borderRadius: Radius.md,
    borderWidth: 1,
    borderColor: Colors.borderLight,
    padding: 12,
    gap: 12,
  },
  exerciseIndexBox: {
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: Colors.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  exerciseIndexText: {
    fontSize: 11,
    fontWeight: '800',
    color: Colors.primaryDark,
  },
  exerciseDetails: {
    flex: 1,
    gap: 5,
  },
  exerciseName: {
    fontSize: 14,
    fontWeight: '700',
    color: Colors.text,
  },
  metricsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  metricChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: Colors.primaryLight,
    paddingHorizontal: 7,
    paddingVertical: 3,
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
  exerciseNotes: {
    fontSize: 11,
    color: Colors.textMuted,
    lineHeight: 16,
  },
});

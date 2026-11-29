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
import { fetchAll } from '../../services/lists';
import { errorText, formatDate, titleCase } from '../../utils/response';
import { Colors, Radius, Shadow } from '../../constants/theme';

export default function Diet() {
  const [dietPlans, setDietPlans] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');

  const loadData = useCallback(() => {
    let active = true;
    setError('');

    fetchAll('diet-plans/')
      .then((rows) => {
        if (active) setDietPlans(rows || []);
      })
      .catch((err) => {
        if (active) setError(errorText(err, 'Failed to load diet plan.'));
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

  const activePlan = dietPlans[0];
  const meals = activePlan?.meals || [];

  // Helper for meal dot and theme styles
  const getMealMeta = (type) => {
    switch (String(type).toLowerCase()) {
      case 'breakfast':
        return {
          dotColor: Colors.amber,
          bg: Colors.amberBg,
          text: Colors.amber,
          label: 'Breakfast',
        };
      case 'mid_morning':
        return {
          dotColor: Colors.sky,
          bg: Colors.skyBg,
          text: Colors.sky,
          label: 'Mid-Morning',
        };
      case 'lunch':
        return {
          dotColor: Colors.primary,
          bg: Colors.primaryLight,
          text: Colors.primaryDark,
          label: 'Lunch',
        };
      case 'evening_snack':
        return {
          dotColor: '#ea580c',
          bg: '#fff7ed',
          text: '#c2410c',
          label: 'Evening Snack',
        };
      case 'dinner':
        return {
          dotColor: Colors.violet,
          bg: Colors.violetBg,
          text: Colors.violet,
          label: 'Dinner',
        };
      default:
        return {
          dotColor: Colors.textMuted,
          bg: Colors.surfaceAlt,
          text: Colors.textSub,
          label: titleCase(type),
        };
    }
  };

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
          eyebrow="NUTRITION"
          title="My Diet"
          description="Personalized daily nutrition and meal plan"
        />

        {error ? <Alert variant="error">{error}</Alert> : null}

        {loading ? (
          <View style={styles.center}>
            <ActivityIndicator size="large" color={Colors.primary} />
            <Text style={styles.loadingText}>Loading nutrition plan...</Text>
          </View>
        ) : !activePlan ? (
          <EmptyState
            icon={(props) => <Feather name="zap" {...props} />}
            title="No Diet Plan Assigned"
            description="You don't have an active diet plan assigned yet. Ask your nutritionist or trainer to generate one."
          />
        ) : (
          <View style={styles.container}>
            {/* Active Diet Plan Card */}
            <View style={[styles.planCard, Shadow.card]}>
              <View style={styles.planHeader}>
                <View style={styles.planHeaderInfo}>
                  <Text style={styles.planName}>{activePlan.name}</Text>
                  {activePlan.goal ? (
                    <Badge variant="green">{titleCase(activePlan.goal)}</Badge>
                  ) : null}
                </View>

                {activePlan.calories_target ? (
                  <View style={styles.caloriesBox}>
                    <Feather name="zap" size={15} color={Colors.amber} />
                    <Text style={styles.caloriesValue}>
                      {activePlan.calories_target.toLocaleString('en-IN')}
                    </Text>
                    <Text style={styles.caloriesUnit}>kcal / day</Text>
                  </View>
                ) : null}
              </View>

              {activePlan.description ? (
                <Text style={styles.planDesc}>{activePlan.description}</Text>
              ) : null}

              <View style={styles.divider} />

              <View style={styles.metaRow}>
                <View style={styles.metaCol}>
                  <Feather name="calendar" size={14} color={Colors.textFaint} />
                  <Text style={styles.metaDate}>
                    Assigned: {formatDate(activePlan.created_at)}
                  </Text>
                </View>
                <View style={styles.metaCol}>
                  <Feather name="pie-chart" size={14} color={Colors.textFaint} />
                  <Text style={styles.metaDate}>
                    {meals.length} {meals.length === 1 ? 'Meal' : 'Meals'} scheduled
                  </Text>
                </View>
              </View>
            </View>

            {/* Daily Meals Breakdown */}
            <View style={styles.mealsSection}>
              <View style={styles.sectionTitleRow}>
                <Text style={styles.sectionTitle}>Daily Meals Breakdown</Text>
                <Text style={styles.mealsCount}>{meals.length} meals</Text>
              </View>

              {meals.length === 0 ? (
                <EmptyState
                  icon={(props) => <Feather name="coffee" {...props} />}
                  title="No Meals Listed"
                  description="This diet plan does not contain specific meal items."
                />
              ) : (
                <View style={styles.mealsList}>
                  {meals.map((item, index) => {
                    const meta = getMealMeta(item.meal_type);
                    return (
                      <View key={item.id ?? index} style={[styles.mealCard, Shadow.card]}>
                        {/* Meal Header Row */}
                        <View style={styles.mealHeader}>
                          <View style={styles.mealTypeRow}>
                            <View style={[styles.dot, { backgroundColor: meta.dotColor }]} />
                            <Text style={styles.mealTypeLabel}>{meta.label}</Text>
                          </View>
                          {item.quantity ? (
                            <View style={[styles.quantityPill, { backgroundColor: meta.bg }]}>
                              <Text style={[styles.quantityText, { color: meta.text }]}>
                                {item.quantity}
                              </Text>
                            </View>
                          ) : null}
                        </View>

                        {/* Food Description */}
                        <Text style={styles.foodText}>{item.food}</Text>

                        {/* Notes if available */}
                        {item.notes ? (
                          <View style={styles.notesBox}>
                            <Feather name="info" size={13} color={Colors.textMuted} style={styles.notesIcon} />
                            <Text style={styles.notesText}>{item.notes}</Text>
                          </View>
                        ) : null}
                      </View>
                    );
                  })}
                </View>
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
  planHeaderInfo: {
    flex: 1,
    gap: 8,
  },
  planName: {
    fontSize: 18,
    fontWeight: '800',
    color: Colors.text,
    letterSpacing: -0.3,
  },
  caloriesBox: {
    alignItems: 'center',
    backgroundColor: Colors.amberBg,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: Radius.md,
    borderWidth: 1,
    borderColor: '#fde68a',
    gap: 2,
  },
  caloriesValue: {
    fontSize: 16,
    fontWeight: '800',
    color: Colors.amber,
  },
  caloriesUnit: {
    fontSize: 10,
    fontWeight: '700',
    color: Colors.amber,
    letterSpacing: 0.5,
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
  mealsSection: {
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
  mealsCount: {
    fontSize: 12,
    fontWeight: '600',
    color: Colors.textMuted,
  },
  mealsList: {
    gap: 12,
  },
  mealCard: {
    backgroundColor: Colors.surface,
    borderRadius: Radius.xl,
    borderWidth: 1,
    borderColor: Colors.border,
    padding: 16,
    gap: 10,
  },
  mealHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  mealTypeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  dot: {
    width: 10,
    height: 10,
    borderRadius: Radius.full,
  },
  mealTypeLabel: {
    fontSize: 14,
    fontWeight: '800',
    color: Colors.text,
  },
  quantityPill: {
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: Radius.full,
  },
  quantityText: {
    fontSize: 11,
    fontWeight: '700',
  },
  foodText: {
    fontSize: 14,
    fontWeight: '600',
    color: Colors.textSub,
    lineHeight: 20,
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

import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  FlatList,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Feather } from '@expo/vector-icons';
import PageHeader from '../../components/ui/PageHeader';
import Badge from '../../components/ui/Badge';
import Alert from '../../components/ui/Alert';
import EmptyState from '../../components/ui/EmptyState';
import { Colors, Radius, Shadow } from '../../constants/theme';
import { fetchAll } from '../../services/lists';
import { errorText, titleCase } from '../../utils/response';

export default function TrainerMembers() {
  const router = useRouter();
  const [members, setMembers] = useState([]);
  const [plans, setPlans] = useState([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');

  const loadData = useCallback(async () => {
    setError('');
    try {
      const [memberRows, workoutRows] = await Promise.all([
        fetchAll('members/'),
        fetchAll('workouts/'),
      ]);
      setMembers(memberRows || []);
      setPlans(workoutRows || []);
    } catch (err) {
      setError(errorText(err, 'Members could not be loaded.'));
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    Promise.all([fetchAll('members/'), fetchAll('workouts/')])
      .then(([memberRows, workoutRows]) => {
        if (!active) return;
        setMembers(memberRows || []);
        setPlans(workoutRows || []);
      })
      .catch((err) => active && setError(errorText(err, 'Members could not be loaded.')))
      .finally(() => active && setLoading(false));
    return () => {
      active = false;
    };
  }, []);

  const onRefresh = () => {
    setRefreshing(true);
    loadData();
  };

  const coached = useMemo(
    () => new Set(plans.map((plan) => plan.member).filter(Boolean)),
    [plans]
  );

  const filteredMembers = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return members;
    return members.filter((member) => {
      const haystack = `${member.username || ''} ${member.goal || ''} ${member.email || ''} ${member.phone || ''} ${member.fitness_level || ''}`.toLowerCase();
      return haystack.includes(q);
    });
  }, [members, search]);

  const renderMemberCard = ({ item }) => {
    const isCoached = coached.has(item.id);
    const initial = (item.username || 'M').charAt(0).toUpperCase();

    return (
      <View style={[styles.card, Shadow.card]}>
        {/* Top Info */}
        <View style={styles.cardTop}>
          <View style={styles.avatar}>
            <Text style={styles.avatarText}>{initial}</Text>
          </View>
          <View style={styles.cardHeaderInfo}>
            <Text style={styles.username}>{item.username || `Member #${item.id}`}</Text>
            <Text style={styles.email} numberOfLines={1}>
              {item.email || item.phone || 'No contact email'}
            </Text>
          </View>
          <Badge variant={isCoached ? 'emerald' : 'slate'}>
            {isCoached ? 'On my plan' : 'No plan yet'}
          </Badge>
        </View>

        {/* Tags & Body Profile */}
        <View style={styles.tagsRow}>
          {item.goal ? (
            <Badge variant="green">{titleCase(item.goal)}</Badge>
          ) : null}
          {item.fitness_level ? (
            <Badge variant="sky">{titleCase(item.fitness_level)}</Badge>
          ) : null}
        </View>

        <View style={styles.metricsRow}>
          <View style={styles.metricItem}>
            <Text style={styles.metricLabel}>Age</Text>
            <Text style={styles.metricValue}>{item.age ? `${item.age} yrs` : '—'}</Text>
          </View>
          <View style={styles.metricDivider} />
          <View style={styles.metricItem}>
            <Text style={styles.metricLabel}>Weight</Text>
            <Text style={styles.metricValue}>{item.weight ? `${item.weight} kg` : '—'}</Text>
          </View>
          <View style={styles.metricDivider} />
          <View style={styles.metricItem}>
            <Text style={styles.metricLabel}>Height</Text>
            <Text style={styles.metricValue}>{item.height ? `${item.height} cm` : '—'}</Text>
          </View>
          {item.gender ? (
            <>
              <View style={styles.metricDivider} />
              <View style={styles.metricItem}>
                <Text style={styles.metricLabel}>Gender</Text>
                <Text style={styles.metricValue}>{titleCase(item.gender)}</Text>
              </View>
            </>
          ) : null}
        </View>

        {/* Action Buttons */}
        <View style={styles.cardActions}>
          <Pressable
            onPress={() => router.push({ pathname: '/(trainer)/workouts', params: { member: String(item.id) } })}
            style={({ pressed }) => [styles.actionBtn, styles.actionBtnSecondary, pressed && styles.pressed]}
          >
            <Feather name="activity" size={14} color={Colors.primary} />
            <Text style={styles.actionBtnSecondaryText}>Workout</Text>
          </Pressable>

          <Pressable
            onPress={() => router.push({ pathname: '/(trainer)/diets', params: { member: String(item.id) } })}
            style={({ pressed }) => [styles.actionBtn, styles.actionBtnPrimary, pressed && styles.pressed]}
          >
            <Feather name="zap" size={14} color="#ffffff" />
            <Text style={styles.actionBtnPrimaryText}>Diet</Text>
          </Pressable>
        </View>
      </View>
    );
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'left', 'right']}>
      <FlatList
        data={filteredMembers}
        keyExtractor={(item) => String(item.id)}
        renderItem={renderMemberCard}
        contentContainerStyle={styles.listContainer}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            colors={[Colors.primary]}
            tintColor={Colors.primary}
          />
        }
        ListHeaderComponent={
          <View style={styles.headerBlock}>
            <PageHeader
              eyebrow="Coaching"
              title="My members"
              description="Every member profile in the gym. People already on one of your workout plans are marked."
            />

            {/* Search Input */}
            <View style={styles.searchBox}>
              <Feather name="search" size={16} color={Colors.textFaint} />
              <TextInput
                value={search}
                onChangeText={setSearch}
                placeholder="Search name, goal, email..."
                placeholderTextColor={Colors.textFaint}
                style={styles.searchInput}
                autoCapitalize="none"
                autoCorrect={false}
              />
              {search.length > 0 ? (
                <Pressable onPress={() => setSearch('')} hitSlop={8}>
                  <Feather name="x-circle" size={16} color={Colors.textFaint} />
                </Pressable>
              ) : null}
            </View>

            {error ? <Alert variant="error">{error}</Alert> : null}
          </View>
        }
        ListEmptyComponent={
          !loading ? (
            <EmptyState
              icon={({ size, color }) => <Feather name="users" size={size} color={color} />}
              title="No members found"
              description={search ? 'No members match your search criteria.' : 'No members registered yet.'}
            />
          ) : null
        }
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: Colors.bg,
  },
  listContainer: {
    padding: 20,
    paddingBottom: 32,
    gap: 14,
  },
  headerBlock: {
    gap: 14,
    marginBottom: 6,
  },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: Radius.lg,
    paddingHorizontal: 14,
    height: 46,
    gap: 10,
  },
  searchInput: {
    flex: 1,
    fontSize: 14,
    color: Colors.text,
    paddingVertical: 0,
  },
  card: {
    backgroundColor: Colors.surface,
    borderRadius: Radius.xl,
    borderWidth: 1,
    borderColor: Colors.border,
    padding: 16,
    gap: 12,
  },
  cardTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  avatar: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: Colors.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: {
    fontSize: 16,
    fontWeight: '800',
    color: Colors.primaryDark,
  },
  cardHeaderInfo: {
    flex: 1,
  },
  username: {
    fontSize: 15,
    fontWeight: '700',
    color: Colors.text,
  },
  email: {
    fontSize: 12,
    color: Colors.textMuted,
    marginTop: 2,
  },
  tagsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  metricsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.surfaceAlt,
    borderRadius: Radius.md,
    paddingVertical: 8,
    paddingHorizontal: 12,
  },
  metricItem: {
    flex: 1,
    alignItems: 'center',
  },
  metricLabel: {
    fontSize: 10,
    fontWeight: '700',
    color: Colors.textFaint,
    textTransform: 'uppercase',
  },
  metricValue: {
    fontSize: 13,
    fontWeight: '700',
    color: Colors.textSub,
    marginTop: 2,
  },
  metricDivider: {
    width: 1,
    height: 20,
    backgroundColor: Colors.border,
  },
  cardActions: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 2,
  },
  actionBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderRadius: Radius.md,
    gap: 6,
  },
  actionBtnPrimary: {
    backgroundColor: Colors.primary,
  },
  actionBtnPrimaryText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#ffffff',
  },
  actionBtnSecondary: {
    backgroundColor: Colors.surfaceAlt,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  actionBtnSecondaryText: {
    fontSize: 13,
    fontWeight: '700',
    color: Colors.primaryDark,
  },
  pressed: {
    opacity: 0.75,
  },
});

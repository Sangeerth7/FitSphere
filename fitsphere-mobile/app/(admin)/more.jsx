import { useState } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Feather } from '@expo/vector-icons';
import { Colors, Radius, Shadow } from '../../constants/theme';
import PageHeader from '../../components/ui/PageHeader';
import Button from '../../components/ui/Button';
import ChangePasswordSection from '../../components/ChangePasswordSection';
import { logout } from '../../utils/auth';

export default function MoreMenuScreen() {
  const router = useRouter();
  const [loggingOut, setLoggingOut] = useState(false);

  const menuItems = [
    {
      title: 'Enrollments',
      description: 'Active subscriptions and membership periods',
      icon: 'clipboard',
      route: '/(admin)/enrollments',
      color: Colors.violet,
      bg: Colors.violetBg,
    },
    {
      title: 'Payments',
      description: 'Transaction histories, receipts, and amounts',
      icon: 'credit-card',
      route: '/(admin)/payments',
      color: Colors.primaryDark,
      bg: Colors.primaryLight,
    },
    {
      title: 'Attendance',
      description: 'Daily check-in and check-out logs',
      icon: 'check-square',
      route: '/(admin)/attendance',
      color: '#047857',
      bg: '#ecfdf5',
    },
    {
      title: 'Workouts',
      description: 'Trainer assignments and member exercise routines',
      icon: 'activity',
      route: '/(admin)/workouts',
      color: Colors.sky,
      bg: Colors.skyBg,
    },
    {
      title: 'Diets',
      description: 'Dietary programs, calorie targets, and meal plans',
      icon: 'pie-chart',
      route: '/(admin)/diets',
      color: Colors.amber,
      bg: Colors.amberBg,
    },
  ];

  const handleLogout = async () => {
    setLoggingOut(true);
    try {
      await logout();
      router.replace('/login');
    } catch {
      router.replace('/login');
    } finally {
      setLoggingOut(false);
    }
  };

  return (
    <SafeAreaView edges={['top']} style={styles.safeArea}>
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.headerContainer}>
          <PageHeader
            eyebrow="FitSphere Management"
            title="More Options"
            description="Access logs, financial transaction records, and fitness schedules."
          />
        </View>

        {/* Menu Items List */}
        <View style={styles.menuList}>
          {menuItems.map((item) => (
            <Pressable
              key={item.title}
              onPress={() => router.push(item.route)}
              style={({ pressed }) => [
                styles.menuItem,
                Shadow.card,
                pressed && styles.itemPressed,
              ]}
            >
              <View style={[styles.iconBox, { backgroundColor: item.bg }]}>
                <Feather name={item.icon} size={20} color={item.color} />
              </View>
              <View style={styles.menuInfo}>
                <Text style={styles.menuTitle}>{item.title}</Text>
                <Text style={styles.menuDesc} numberOfLines={1}>
                  {item.description}
                </Text>
              </View>
              <Feather name="chevron-right" size={18} color={Colors.textFaint} />
            </Pressable>
          ))}
        </View>

        {/* Logout Section */}
        <View style={styles.logoutSection}>
          <ChangePasswordSection />

          <View style={styles.accountInfoCard}>
            <View style={styles.accountIcon}>
              <Feather name="shield" size={18} color={Colors.primary} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.accountTitle}>Administrator Access</Text>
              <Text style={styles.accountSubtitle}>
                Session authenticated via JWT token
              </Text>
            </View>
          </View>

          <Button
            variant="secondary"
            loading={loggingOut}
            onPress={handleLogout}
            style={styles.logoutButton}
          >
            <Feather name="log-out" size={16} color={Colors.rose} style={{ marginRight: 6 }} />
            <Text style={styles.logoutText}>Log Out from FitSphere</Text>
          </Button>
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
    paddingBottom: 40,
  },
  headerContainer: {
    marginBottom: 20,
  },
  menuList: {
    gap: 12,
    marginBottom: 32,
  },
  menuItem: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.surface,
    paddingVertical: 14,
    paddingHorizontal: 16,
    borderRadius: Radius.lg,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  itemPressed: {
    opacity: 0.8,
    backgroundColor: Colors.surfaceAlt,
  },
  iconBox: {
    width: 44,
    height: 44,
    borderRadius: Radius.md,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 14,
  },
  menuInfo: {
    flex: 1,
  },
  menuTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: Colors.text,
  },
  menuDesc: {
    fontSize: 12,
    color: Colors.textMuted,
    marginTop: 2,
  },
  logoutSection: {
    marginTop: 10,
    gap: 14,
  },
  accountInfoCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.surfaceAlt,
    borderRadius: Radius.lg,
    padding: 14,
    borderWidth: 1,
    borderColor: Colors.borderLight,
    gap: 12,
  },
  accountIcon: {
    width: 36,
    height: 36,
    borderRadius: Radius.md,
    backgroundColor: Colors.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  accountTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: Colors.text,
  },
  accountSubtitle: {
    fontSize: 11,
    color: Colors.textFaint,
    marginTop: 2,
  },
  logoutButton: {
    borderColor: Colors.border,
    backgroundColor: Colors.surface,
  },
  logoutText: {
    color: Colors.rose,
    fontWeight: '700',
    fontSize: 14,
  },
});

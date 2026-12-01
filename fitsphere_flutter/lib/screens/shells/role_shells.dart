import 'package:flutter/material.dart';

import '../../core/theme.dart';
import '../../services/auth_storage.dart';
import '../../widgets/notification_bell_button.dart';
import '../admin/admin_dashboard.dart';
import '../admin/admin_enrollments.dart';
import '../admin/admin_members.dart';
import '../admin/admin_more.dart';
import '../admin/admin_payments.dart';
import '../member/member_dashboard.dart';
import '../member/member_diet.dart';
import '../member/member_profile.dart';
import '../member/member_workout.dart';
import '../shared/qr_kiosk_scanner.dart';
import '../trainer/trainer_attendance.dart';
import '../trainer/trainer_dashboard.dart';
import '../trainer/trainer_diets.dart';
import '../trainer/trainer_members.dart';
import '../trainer/trainer_profile.dart';
import '../trainer/trainer_workouts.dart';

class MemberShell extends StatefulWidget {
  const MemberShell({super.key, required this.session, required this.onLogout});

  final AuthSession session;
  final Future<void> Function() onLogout;

  @override
  State<MemberShell> createState() => _MemberShellState();
}

class _MemberShellState extends State<MemberShell> {
  int _tabIndex = 0;

  @override
  Widget build(BuildContext context) {
    final pages = [
      MemberDashboardScreen(
        session: widget.session,
        onSelectTab: (idx) => setState(() => _tabIndex = idx),
      ),
      const MemberWorkoutScreen(),
      const MemberDietScreen(),
      MemberProfileScreen(onLogout: widget.onLogout),
    ];

    return Scaffold(
      appBar: AppBar(
        title: const Text('FitSphere Member'),
        actions: [
          const NotificationBellButton(isAdmin: false),
          IconButton(
            onPressed: widget.onLogout,
            icon: const Icon(Icons.logout),
            tooltip: 'Sign out',
          ),
        ],
      ),
      body: IndexedStack(index: _tabIndex, children: pages),
      bottomNavigationBar: NavigationBar(
        selectedIndex: _tabIndex,
        onDestinationSelected: (idx) => setState(() => _tabIndex = idx),
        indicatorColor: AppColors.primaryLight,
        destinations: const [
          NavigationDestination(
            icon: Icon(Icons.dashboard_outlined),
            selectedIcon: Icon(Icons.dashboard, color: AppColors.primaryDark),
            label: 'Home',
          ),
          NavigationDestination(
            icon: Icon(Icons.fitness_center_outlined),
            selectedIcon: Icon(Icons.fitness_center, color: AppColors.primaryDark),
            label: 'Workout',
          ),
          NavigationDestination(
            icon: Icon(Icons.restaurant_menu_outlined),
            selectedIcon: Icon(Icons.restaurant_menu, color: AppColors.primaryDark),
            label: 'Diet',
          ),
          NavigationDestination(
            icon: Icon(Icons.person_outline),
            selectedIcon: Icon(Icons.person, color: AppColors.primaryDark),
            label: 'Profile',
          ),
        ],
      ),
    );
  }
}

class TrainerShell extends StatefulWidget {
  const TrainerShell({super.key, required this.session, required this.onLogout});

  final AuthSession session;
  final Future<void> Function() onLogout;

  @override
  State<TrainerShell> createState() => _TrainerShellState();
}

class _TrainerShellState extends State<TrainerShell> {
  int _tabIndex = 0;

  @override
  Widget build(BuildContext context) {
    final pages = [
      TrainerDashboardScreen(
        session: widget.session,
        onSelectTab: (idx) => setState(() => _tabIndex = idx),
      ),
      const TrainerMembersScreen(),
      const TrainerWorkoutsScreen(),
      const TrainerDietsScreen(),
      TrainerProfileScreen(onLogout: widget.onLogout),
    ];

    return Scaffold(
      appBar: AppBar(
        title: const Text('FitSphere Trainer'),
        actions: [
          const NotificationBellButton(isAdmin: false),
          IconButton(
            tooltip: 'QR Kiosk Scanner',
            icon: const Icon(Icons.qr_code_scanner),
            onPressed: () {
              Navigator.of(context).push(
                MaterialPageRoute(
                  builder: (_) => const QrKioskScannerScreen(),
                ),
              );
            },
          ),
          IconButton(
            tooltip: 'Attendance',
            icon: const Icon(Icons.how_to_reg_outlined),
            onPressed: () {
              Navigator.of(context).push(
                MaterialPageRoute(
                  builder: (_) => Scaffold(
                    appBar: AppBar(title: const Text('Member Attendance')),
                    body: const TrainerAttendanceScreen(),
                  ),
                ),
              );
            },
          ),
          IconButton(
            onPressed: widget.onLogout,
            icon: const Icon(Icons.logout),
            tooltip: 'Sign out',
          ),
        ],
      ),
      body: IndexedStack(index: _tabIndex, children: pages),
      bottomNavigationBar: NavigationBar(
        selectedIndex: _tabIndex,
        onDestinationSelected: (idx) => setState(() => _tabIndex = idx),
        indicatorColor: AppColors.primaryLight,
        destinations: const [
          NavigationDestination(
            icon: Icon(Icons.dashboard_outlined),
            selectedIcon: Icon(Icons.dashboard, color: AppColors.primaryDark),
            label: 'Home',
          ),
          NavigationDestination(
            icon: Icon(Icons.groups_outlined),
            selectedIcon: Icon(Icons.groups, color: AppColors.primaryDark),
            label: 'Members',
          ),
          NavigationDestination(
            icon: Icon(Icons.fitness_center_outlined),
            selectedIcon: Icon(Icons.fitness_center, color: AppColors.primaryDark),
            label: 'Workouts',
          ),
          NavigationDestination(
            icon: Icon(Icons.restaurant_menu_outlined),
            selectedIcon: Icon(Icons.restaurant_menu, color: AppColors.primaryDark),
            label: 'Diets',
          ),
          NavigationDestination(
            icon: Icon(Icons.person_outline),
            selectedIcon: Icon(Icons.person, color: AppColors.primaryDark),
            label: 'Profile',
          ),
        ],
      ),
    );
  }
}

class AdminShell extends StatefulWidget {
  const AdminShell({super.key, required this.session, required this.onLogout});

  final AuthSession session;
  final Future<void> Function() onLogout;

  @override
  State<AdminShell> createState() => _AdminShellState();
}

class _AdminShellState extends State<AdminShell> {
  int _tabIndex = 0;

  @override
  Widget build(BuildContext context) {
    final pages = [
      AdminDashboardScreen(
        session: widget.session,
        onSelectTab: (idx) => setState(() => _tabIndex = idx),
      ),
      const AdminMembersScreen(),
      const AdminEnrollmentsScreen(),
      const AdminPaymentsScreen(),
      AdminMoreScreen(session: widget.session, onLogout: widget.onLogout),
    ];

    return Scaffold(
      appBar: AppBar(
        title: const Text('FitSphere Admin'),
        actions: [
          const NotificationBellButton(isAdmin: true),
          IconButton(
            tooltip: 'QR Kiosk Scanner',
            icon: const Icon(Icons.qr_code_scanner),
            onPressed: () {
              Navigator.of(context).push(
                MaterialPageRoute(
                  builder: (_) => const QrKioskScannerScreen(),
                ),
              );
            },
          ),
          IconButton(
            onPressed: widget.onLogout,
            icon: const Icon(Icons.logout),
            tooltip: 'Sign out',
          ),
        ],
      ),
      body: IndexedStack(index: _tabIndex, children: pages),
      bottomNavigationBar: NavigationBar(
        selectedIndex: _tabIndex,
        onDestinationSelected: (idx) => setState(() => _tabIndex = idx),
        indicatorColor: AppColors.primaryLight,
        destinations: const [
          NavigationDestination(
            icon: Icon(Icons.dashboard_outlined),
            selectedIcon: Icon(Icons.dashboard, color: AppColors.primaryDark),
            label: 'Home',
          ),
          NavigationDestination(
            icon: Icon(Icons.groups_outlined),
            selectedIcon: Icon(Icons.groups, color: AppColors.primaryDark),
            label: 'Members',
          ),
          NavigationDestination(
            icon: Icon(Icons.card_membership_outlined),
            selectedIcon: Icon(Icons.card_membership, color: AppColors.primaryDark),
            label: 'Enroll',
          ),
          NavigationDestination(
            icon: Icon(Icons.payments_outlined),
            selectedIcon: Icon(Icons.payments, color: AppColors.primaryDark),
            label: 'Payments',
          ),
          NavigationDestination(
            icon: Icon(Icons.tune_outlined),
            selectedIcon: Icon(Icons.tune, color: AppColors.primaryDark),
            label: 'More',
          ),
        ],
      ),
    );
  }
}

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

class _DockItem {
  const _DockItem({
    required this.icon,
    required this.activeIcon,
    required this.label,
  });

  final IconData icon;
  final IconData activeIcon;
  final String label;
}

class _FloatingNavDock extends StatelessWidget {
  const _FloatingNavDock({
    required this.items,
    required this.selectedIndex,
    required this.onSelect,
  });

  final List<_DockItem> items;
  final int selectedIndex;
  final void Function(int index) onSelect;

  @override
  Widget build(BuildContext context) {
    return SafeArea(
      top: false,
      child: Container(
        margin: const EdgeInsets.fromLTRB(14, 0, 14, 12),
        padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 8),
        decoration: BoxDecoration(
          color: AppColors.text,
          borderRadius: BorderRadius.circular(28),
          boxShadow: [
            BoxShadow(
              color: AppColors.text.withValues(alpha: 0.24),
              blurRadius: 20,
              offset: const Offset(0, 8),
            ),
          ],
        ),
        child: Row(
          mainAxisAlignment: MainAxisAlignment.spaceAround,
          children: List.generate(items.length, (i) {
            final item = items[i];
            final active = i == selectedIndex;
            return Expanded(
              child: InkWell(
                borderRadius: BorderRadius.circular(22),
                onTap: () => onSelect(i),
                child: AnimatedContainer(
                  duration: const Duration(milliseconds: 180),
                  padding: const EdgeInsets.symmetric(vertical: 8, horizontal: 4),
                  decoration: BoxDecoration(
                    color: active ? AppColors.primary : Colors.transparent,
                    borderRadius: BorderRadius.circular(22),
                  ),
                  child: Column(
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      Icon(
                        active ? item.activeIcon : item.icon,
                        size: 20,
                        color: active ? Colors.white : Colors.white.withValues(alpha: 0.65),
                      ),
                      const SizedBox(height: 2),
                      Text(
                        item.label,
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                        style: TextStyle(
                          fontSize: 10.5,
                          fontWeight: active ? FontWeight.w800 : FontWeight.w600,
                          color: active ? Colors.white : Colors.white.withValues(alpha: 0.7),
                        ),
                      ),
                    ],
                  ),
                ),
              ),
            );
          }),
        ),
      ),
    );
  }
}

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
      bottomNavigationBar: _FloatingNavDock(
        selectedIndex: _tabIndex,
        onSelect: (idx) => setState(() => _tabIndex = idx),
        items: const [
          _DockItem(icon: Icons.dashboard_outlined, activeIcon: Icons.dashboard, label: 'Home'),
          _DockItem(icon: Icons.fitness_center_outlined, activeIcon: Icons.fitness_center, label: 'Workout'),
          _DockItem(icon: Icons.restaurant_menu_outlined, activeIcon: Icons.restaurant_menu, label: 'Diet'),
          _DockItem(icon: Icons.person_outline, activeIcon: Icons.person, label: 'Profile'),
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
                MaterialPageRoute(builder: (_) => const QrKioskScannerScreen()),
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
      bottomNavigationBar: _FloatingNavDock(
        selectedIndex: _tabIndex,
        onSelect: (idx) => setState(() => _tabIndex = idx),
        items: const [
          _DockItem(icon: Icons.dashboard_outlined, activeIcon: Icons.dashboard, label: 'Home'),
          _DockItem(icon: Icons.groups_outlined, activeIcon: Icons.groups, label: 'Members'),
          _DockItem(icon: Icons.fitness_center_outlined, activeIcon: Icons.fitness_center, label: 'Workouts'),
          _DockItem(icon: Icons.restaurant_menu_outlined, activeIcon: Icons.restaurant_menu, label: 'Diets'),
          _DockItem(icon: Icons.person_outline, activeIcon: Icons.person, label: 'Profile'),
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
                MaterialPageRoute(builder: (_) => const QrKioskScannerScreen()),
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
      bottomNavigationBar: _FloatingNavDock(
        selectedIndex: _tabIndex,
        onSelect: (idx) => setState(() => _tabIndex = idx),
        items: const [
          _DockItem(icon: Icons.dashboard_outlined, activeIcon: Icons.dashboard, label: 'Home'),
          _DockItem(icon: Icons.groups_outlined, activeIcon: Icons.groups, label: 'Members'),
          _DockItem(icon: Icons.card_membership_outlined, activeIcon: Icons.card_membership, label: 'Enroll'),
          _DockItem(icon: Icons.payments_outlined, activeIcon: Icons.payments, label: 'Payments'),
          _DockItem(icon: Icons.tune_outlined, activeIcon: Icons.tune, label: 'More'),
        ],
      ),
    );
  }
}

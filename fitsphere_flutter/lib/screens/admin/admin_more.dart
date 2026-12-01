import 'package:flutter/material.dart';

import '../../core/theme.dart';
import '../../services/auth_storage.dart';
import '../../widgets/common.dart';
import '../shared/notifications_screen.dart';
import '../shared/qr_kiosk_scanner.dart';
import '../shared/sessions_screen.dart';
import '../trainer/trainer_attendance.dart';
import '../trainer/trainer_diets.dart';
import '../trainer/trainer_workouts.dart';
import 'admin_plans.dart';
import 'admin_reports.dart';
import 'admin_trainers.dart';

class AdminMoreScreen extends StatelessWidget {
  const AdminMoreScreen({
    super.key,
    required this.session,
    required this.onLogout,
  });

  final AuthSession session;
  final Future<void> Function() onLogout;

  void _open(BuildContext context, Widget screen) {
    Navigator.of(context).push(MaterialPageRoute(builder: (_) => screen));
  }

  @override
  Widget build(BuildContext context) {
    return ListView(
      padding: const EdgeInsets.all(18),
      children: [
        SectionHeader(
          eyebrow: 'ADMIN TOOLS & SECURITY',
          title: session.username,
          subtitle: 'Additional modules, account security & session control',
          trailing: const AppBadge(label: 'ADMIN', tone: BadgeTone.green),
        ),
        const SizedBox(height: 16),
        Card(
          child: Column(
            children: [
              ListTile(
                leading: const Icon(Icons.qr_code_scanner, color: AppColors.primaryDark),
                title: const Text('Gym QR Check-In Scanner'),
                trailing: const Icon(Icons.chevron_right),
                onTap: () => _open(context, const QrKioskScannerScreen()),
              ),
              const Divider(height: 1),
              ListTile(
                leading: const Icon(Icons.campaign_outlined, color: AppColors.amber),
                title: const Text('Announcements & Expiry Alerts'),
                trailing: const Icon(Icons.chevron_right),
                onTap: () => _open(
                  context,
                  const NotificationsScreen(isAdmin: true, initialTab: 1),
                ),
              ),
              const Divider(height: 1),
              ListTile(
                leading: const Icon(Icons.event_available_outlined, color: AppColors.sky),
                title: const Text('Classes & Session Bookings'),
                trailing: const Icon(Icons.chevron_right),
                onTap: () => _open(
                  context,
                  const SessionsScreen(role: 'admin'),
                ),
              ),
              const Divider(height: 1),
              ListTile(
                leading: const Icon(Icons.analytics_outlined, color: AppColors.violet),
                title: const Text('Reports & CSV Exports'),
                trailing: const Icon(Icons.chevron_right),
                onTap: () => _open(context, const AdminReportsScreen()),
              ),
              const Divider(height: 1),
              ListTile(
                leading: const Icon(Icons.badge_outlined, color: AppColors.violet),
                title: const Text('Trainers & Salaries'),
                trailing: const Icon(Icons.chevron_right),
                onTap: () => _open(context, const AdminTrainersScreen()),
              ),
              const Divider(height: 1),
              ListTile(
                leading: const Icon(Icons.layers_outlined, color: AppColors.primaryDark),
                title: const Text('Membership Tiers & Plans'),
                trailing: const Icon(Icons.chevron_right),
                onTap: () => _open(context, const AdminPlansScreen()),
              ),
              const Divider(height: 1),
              ListTile(
                leading: const Icon(Icons.how_to_reg_outlined, color: AppColors.sky),
                title: const Text('Gym Attendance'),
                trailing: const Icon(Icons.chevron_right),
                onTap: () => _open(
                  context,
                  Scaffold(
                    appBar: AppBar(title: const Text('Gym Attendance')),
                    body: const TrainerAttendanceScreen(),
                  ),
                ),
              ),
              const Divider(height: 1),
              ListTile(
                leading: const Icon(Icons.fitness_center_outlined, color: AppColors.amber),
                title: const Text('All Workout Plans'),
                trailing: const Icon(Icons.chevron_right),
                onTap: () => _open(
                  context,
                  Scaffold(
                    appBar: AppBar(title: const Text('Workout Plans')),
                    body: const TrainerWorkoutsScreen(),
                  ),
                ),
              ),
              const Divider(height: 1),
              ListTile(
                leading: const Icon(Icons.restaurant_menu_outlined, color: AppColors.primary),
                title: const Text('All Diet Plans'),
                trailing: const Icon(Icons.chevron_right),
                onTap: () => _open(
                  context,
                  Scaffold(
                    appBar: AppBar(title: const Text('Diet Plans')),
                    body: const TrainerDietsScreen(),
                  ),
                ),
              ),
            ],
          ),
        ),
        const SizedBox(height: 16),
        const ChangePasswordCard(),
        const SizedBox(height: 16),
        OutlinedButton.icon(
          onPressed: onLogout,
          icon: const Icon(Icons.logout, color: AppColors.rose),
          label: const Text(
            'Sign Out',
            style: TextStyle(color: AppColors.rose),
          ),
        ),
        const SizedBox(height: 20),
      ],
    );
  }
}

import 'package:flutter/material.dart';

import '../../core/theme.dart';
import '../../services/api_client.dart';
import '../../services/auth_storage.dart';
import '../../utils/formatters.dart';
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

class AdminDashboardScreen extends StatefulWidget {
  const AdminDashboardScreen({
    super.key,
    required this.session,
    required this.onSelectTab,
  });

  final AuthSession session;
  final void Function(int index) onSelectTab;

  @override
  State<AdminDashboardScreen> createState() => _AdminDashboardScreenState();
}

class _AdminDashboardScreenState extends State<AdminDashboardScreen> {
  bool _loading = true;
  String? _error;
  List<Map<String, dynamic>> _members = [];
  List<Map<String, dynamic>> _trainers = [];
  List<Map<String, dynamic>> _plans = [];
  List<Map<String, dynamic>> _enrollments = [];
  List<Map<String, dynamic>> _payments = [];

  @override
  void initState() {
    super.initState();
    _loadData();
  }

  Future<void> _loadData() async {
    setState(() {
      _error = null;
      if (_members.isEmpty && _payments.isEmpty) _loading = true;
    });
    try {
      final results = await Future.wait([
        ApiClient.instance.fetchAll('members/'),
        ApiClient.instance.fetchAll('trainers/'),
        ApiClient.instance.fetchAll('plans/'),
        ApiClient.instance.fetchAll('enrollments/'),
        ApiClient.instance.fetchAll('payments/'),
      ]);
      if (!mounted) return;
      setState(() {
        _members = results[0];
        _trainers = results[1];
        _plans = results[2];
        _enrollments = results[3];
        _payments = results[4];
        _loading = false;
      });
    } catch (e) {
      if (!mounted) return;
      setState(() {
        _error = errorText(e, 'Admin overview failed to load.');
        _loading = false;
      });
    }
  }

  Future<void> _pushScreen(Widget screen) async {
    await Navigator.of(context).push(MaterialPageRoute(builder: (_) => screen));
    if (mounted) _loadData();
  }

  @override
  Widget build(BuildContext context) {
    final totalRevenue = _payments
        .where((p) => p['status'] == 'paid')
        .fold<double>(0, (s, p) => s + asDouble(p['amount']));
    final pendingPayments =
        _payments.where((p) => p['status'] == 'pending').length;
    final activeEnrollments =
        _enrollments.where((e) => e['status'] == 'active').length;

    return RefreshIndicator(
      onRefresh: _loadData,
      child: ListView(
        padding: const EdgeInsets.all(18),
        children: [
          SectionHeader(
            eyebrow: 'ADMIN CONSOLE',
            title: 'Gym Control Center',
            subtitle: 'Signed in as ${widget.session.username}',
            trailing: AppBadge(
              label: pendingPayments > 0
                  ? '$pendingPayments Pending'
                  : 'All Clear',
              tone: pendingPayments > 0 ? BadgeTone.amber : BadgeTone.green,
            ),
          ),
          if (_error != null) ...[
            const SizedBox(height: 12),
            StatusBanner(message: _error!, isError: true),
          ],
          const SizedBox(height: 16),
          if (_loading)
            const Padding(
              padding: EdgeInsets.symmetric(vertical: 48),
              child: Center(child: CircularProgressIndicator()),
            )
          else ...[
            GridView.count(
              crossAxisCount: 2,
              crossAxisSpacing: 10,
              mainAxisSpacing: 10,
              shrinkWrap: true,
              physics: const NeverScrollableScrollPhysics(),
              childAspectRatio: 1.38,
              children: [
                StatCard(
                  icon: Icons.payments_outlined,
                  label: 'Total Revenue',
                  value: formatCurrency(totalRevenue),
                  color: AppColors.primaryDark,
                  bg: AppColors.primaryLight,
                  onTap: () => widget.onSelectTab(3),
                ),
                StatCard(
                  icon: Icons.groups_outlined,
                  label: 'Members',
                  value: '${_members.length}',
                  color: AppColors.sky,
                  bg: AppColors.skyBg,
                  onTap: () => widget.onSelectTab(1),
                ),
                StatCard(
                  icon: Icons.badge_outlined,
                  label: 'Trainers',
                  value: '${_trainers.length}',
                  color: AppColors.violet,
                  bg: AppColors.violetBg,
                  onTap: () => _pushScreen(const AdminTrainersScreen()),
                ),
                StatCard(
                  icon: Icons.card_membership_outlined,
                  label: 'Active Plans',
                  value: '$activeEnrollments',
                  color: AppColors.amber,
                  bg: AppColors.amberBg,
                  onTap: () => widget.onSelectTab(2),
                ),
              ],
            ),
            const SizedBox(height: 20),
            const Text(
              'Management Modules',
              style: TextStyle(
                fontSize: 16,
                fontWeight: FontWeight.w800,
                color: AppColors.text,
              ),
            ),
            const SizedBox(height: 10),
            _ModuleTile(
              icon: Icons.qr_code_scanner,
              color: AppColors.primaryDark,
              bg: AppColors.primaryLight,
              title: 'Gym QR Check-In Kiosk',
              subtitle: 'Shared entrance scanner for member entry & exit',
              onTap: () => _pushScreen(const QrKioskScannerScreen()),
            ),
            _ModuleTile(
              icon: Icons.campaign_outlined,
              color: AppColors.amber,
              bg: AppColors.amberBg,
              title: 'Announcements & Expiry Alerts',
              subtitle: 'Broadcast notices or trigger membership expiry reminders',
              onTap: () => _pushScreen(
                const NotificationsScreen(isAdmin: true, initialTab: 1),
              ),
            ),
            _ModuleTile(
              icon: Icons.event_available_outlined,
              color: AppColors.sky,
              bg: AppColors.skyBg,
              title: 'Classes & Session Bookings',
              subtitle: 'Schedule group fitness classes, PT slots & rosters',
              onTap: () => _pushScreen(const SessionsScreen(role: 'admin')),
            ),
            _ModuleTile(
              icon: Icons.analytics_outlined,
              color: AppColors.violet,
              bg: AppColors.violetBg,
              title: 'Reports & CSV Exports',
              subtitle: 'Revenue analytics, plan mix & CSV data exports',
              onTap: () => _pushScreen(const AdminReportsScreen()),
            ),
            _ModuleTile(
              icon: Icons.badge_outlined,
              color: AppColors.violet,
              bg: AppColors.violetBg,
              title: 'Trainers & Salaries',
              subtitle: '${_trainers.length} coaches · manage salaries & availability',
              onTap: () => _pushScreen(const AdminTrainersScreen()),
            ),
            _ModuleTile(
              icon: Icons.layers_outlined,
              color: AppColors.primaryDark,
              bg: AppColors.primaryLight,
              title: 'Subscription Plans',
              subtitle: '${_plans.length} tiers · Silver, Gold & Platinum pricing',
              onTap: () => _pushScreen(const AdminPlansScreen()),
            ),
            _ModuleTile(
              icon: Icons.how_to_reg_outlined,
              color: AppColors.sky,
              bg: AppColors.skyBg,
              title: 'Attendance Records',
              subtitle: 'Check-ins, check-outs & daily floor logs',
              onTap: () => _pushScreen(
                Scaffold(
                  appBar: AppBar(title: const Text('Gym Attendance')),
                  body: const TrainerAttendanceScreen(),
                ),
              ),
            ),
            _ModuleTile(
              icon: Icons.fitness_center_outlined,
              color: AppColors.amber,
              bg: AppColors.amberBg,
              title: 'Workouts & Split Generator',
              subtitle: 'Oversee or generate AI/custom routines',
              onTap: () => _pushScreen(
                Scaffold(
                  appBar: AppBar(title: const Text('All Workout Plans')),
                  body: const TrainerWorkoutsScreen(),
                ),
              ),
            ),
            _ModuleTile(
              icon: Icons.restaurant_menu_outlined,
              color: AppColors.primary,
              bg: AppColors.primaryLight,
              title: 'Nutrition & Diet Plans',
              subtitle: 'Oversee or generate member diet charts',
              onTap: () => _pushScreen(
                Scaffold(
                  appBar: AppBar(title: const Text('All Diet Plans')),
                  body: const TrainerDietsScreen(),
                ),
              ),
            ),
          ],
        ],
      ),
    );
  }
}

class _ModuleTile extends StatelessWidget {
  const _ModuleTile({
    required this.icon,
    required this.color,
    required this.bg,
    required this.title,
    required this.subtitle,
    required this.onTap,
  });

  final IconData icon;
  final Color color;
  final Color bg;
  final String title;
  final String subtitle;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.only(bottom: 10),
      child: Card(
        child: ListTile(
          onTap: onTap,
          leading: Container(
            padding: const EdgeInsets.all(10),
            decoration: BoxDecoration(
              color: bg,
              borderRadius: BorderRadius.circular(12),
            ),
            child: Icon(icon, color: color),
          ),
          title: Text(
            title,
            style: const TextStyle(fontWeight: FontWeight.w700, fontSize: 14.5),
          ),
          subtitle: Text(
            subtitle,
            style: const TextStyle(fontSize: 12.5, color: AppColors.textMuted),
          ),
          trailing: const Icon(Icons.chevron_right, color: AppColors.textFaint),
        ),
      ),
    );
  }
}

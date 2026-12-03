import 'package:flutter/material.dart';

import '../../core/theme.dart';
import '../../services/api_client.dart';
import '../../services/auth_storage.dart';
import '../../utils/formatters.dart';
import '../../widgets/common.dart';
import '../../widgets/wellness_charts.dart';
import '../shared/coach_chat_screen.dart';
import '../shared/qr_kiosk_scanner.dart';
import '../shared/sessions_screen.dart';
import 'trainer_attendance.dart';

class TrainerDashboardScreen extends StatefulWidget {
  const TrainerDashboardScreen({
    super.key,
    required this.session,
    required this.onSelectTab,
  });

  final AuthSession session;
  final void Function(int index) onSelectTab;

  @override
  State<TrainerDashboardScreen> createState() => _TrainerDashboardScreenState();
}

class _TrainerDashboardScreenState extends State<TrainerDashboardScreen> {
  bool _loading = true;
  String? _error;
  Map<String, dynamic>? _trainer;
  List<Map<String, dynamic>> _members = [];
  List<Map<String, dynamic>> _workouts = [];
  List<Map<String, dynamic>> _diets = [];
  List<Map<String, dynamic>> _attendance = [];

  @override
  void initState() {
    super.initState();
    _loadData();
  }

  Future<void> _loadData() async {
    setState(() {
      _error = null;
      if (_trainer == null && _members.isEmpty) _loading = true;
    });
    try {
      final results = await Future.wait([
        ApiClient.instance.dio.get('me/'),
        ApiClient.instance.fetchAll('members/'),
        ApiClient.instance.fetchAll('workouts/'),
        ApiClient.instance.fetchAll('diet-plans/'),
        ApiClient.instance.fetchAll('attendance/'),
      ]);
      if (!mounted) return;
      final meData = (results[0] as dynamic).data as Map<String, dynamic>? ?? {};
      setState(() {
        _trainer = meData['trainer'] as Map<String, dynamic>?;
        _members = results[1] as List<Map<String, dynamic>>;
        _workouts = results[2] as List<Map<String, dynamic>>;
        _diets = results[3] as List<Map<String, dynamic>>;
        _attendance = results[4] as List<Map<String, dynamic>>;
        _loading = false;
      });
    } catch (e) {
      if (!mounted) return;
      setState(() {
        _error = errorText(e, 'Trainer dashboard failed to load.');
        _loading = false;
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    final available = _trainer?['availability'] != false;
    return RefreshIndicator(
      onRefresh: _loadData,
      child: ListView(
        padding: const EdgeInsets.all(18),
        children: [
          SectionHeader(
            eyebrow: 'COACH WORKSPACE',
            title: 'Coach ${widget.session.username}',
            subtitle: _trainer?['specialization'] != null
                ? '${_trainer!['specialization']}'
                : 'Manage assigned members, workout splits, diets & attendance',
            trailing: AppBadge(
              label: available ? 'Available' : 'Busy',
              tone: available ? BadgeTone.green : BadgeTone.amber,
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
            ProgressRingCard(
              eyebrow: 'Coaching Overview',
              title: 'Coverage',
              percent: _members.isNotEmpty
                  ? (_workouts.length / _members.length * 100).clamp(20.0, 100.0)
                  : 75.0,
              metrics: [
                (label: 'Members', value: '${_members.length}', dot: AppColors.primary),
                (label: 'Workouts', value: '${_workouts.length}', dot: AppColors.coral),
                (label: 'Diets', value: '${_diets.length}', dot: AppColors.violet),
              ],
            ),
            const SizedBox(height: 14),
            QuickActionGrid(
              title: 'Quick Actions',
              actions: [
                (
                  icon: Icons.fitness_center_outlined,
                  label: 'Workouts',
                  subtitle: 'Splits & templates',
                  color: AppColors.primaryDark,
                  bg: AppColors.primaryLight,
                  onTap: () => widget.onSelectTab(2),
                ),
                (
                  icon: Icons.restaurant_menu_outlined,
                  label: 'Diet Plans',
                  subtitle: 'Macros & charts',
                  color: AppColors.coralDark,
                  bg: AppColors.coralLight,
                  onTap: () => widget.onSelectTab(3),
                ),
                (
                  icon: Icons.forum_outlined,
                  label: 'Coach Chat',
                  subtitle: 'Client inbox',
                  color: AppColors.violet,
                  bg: AppColors.violetBg,
                  onTap: () async {
                    await Navigator.of(context).push(
                      MaterialPageRoute(builder: (_) => const CoachChatScreen(isTrainer: true)),
                    );
                    if (mounted) _loadData();
                  },
                ),
                (
                  icon: Icons.event_available_outlined,
                  label: 'Classes',
                  subtitle: 'PT & batches',
                  color: AppColors.amber,
                  bg: AppColors.amberBg,
                  onTap: () async {
                    await Navigator.of(context).push(
                      MaterialPageRoute(builder: (_) => const SessionsScreen(role: 'trainer')),
                    );
                    if (mounted) _loadData();
                  },
                ),
              ],
            ),
            const SizedBox(height: 14),
            GridView.count(
              crossAxisCount: 2,
              crossAxisSpacing: 10,
              mainAxisSpacing: 10,
              shrinkWrap: true,
              physics: const NeverScrollableScrollPhysics(),
              childAspectRatio: 1.38,
              children: [
                StatCard(
                  icon: Icons.groups_outlined,
                  label: 'Assigned Members',
                  value: '${_members.length}',
                  color: AppColors.primaryDark,
                  bg: AppColors.primaryLight,
                  onTap: () => widget.onSelectTab(1),
                ),
                StatCard(
                  icon: Icons.fitness_center_outlined,
                  label: 'Workout Plans',
                  value: '${_workouts.length}',
                  color: AppColors.sky,
                  bg: AppColors.skyBg,
                  onTap: () => widget.onSelectTab(2),
                ),
                StatCard(
                  icon: Icons.restaurant_menu_outlined,
                  label: 'Diet Plans',
                  value: '${_diets.length}',
                  color: AppColors.violet,
                  bg: AppColors.violetBg,
                  onTap: () => widget.onSelectTab(3),
                ),
                StatCard(
                  icon: Icons.event_available_outlined,
                  label: 'Attendance Logs',
                  value: '${_attendance.length}',
                  color: AppColors.amber,
                  bg: AppColors.amberBg,
                  onTap: () async {
                    await Navigator.of(context).push(
                      MaterialPageRoute(
                        builder: (_) => Scaffold(
                          appBar: AppBar(title: const Text('Member Attendance')),
                          body: const TrainerAttendanceScreen(),
                        ),
                      ),
                    );
                    if (mounted) _loadData();
                  },
                ),
              ],
            ),
            const SizedBox(height: 20),
            const Text(
              'Coaching Tools',
              style: TextStyle(
                fontSize: 16,
                fontWeight: FontWeight.w800,
                color: AppColors.text,
              ),
            ),
            const SizedBox(height: 10),
            Card(
              child: ListTile(
                onTap: () async {
                  await Navigator.of(context).push(
                    MaterialPageRoute(
                      builder: (_) => const SessionsScreen(role: 'trainer'),
                    ),
                  );
                  if (mounted) _loadData();
                },
                leading: Container(
                  padding: const EdgeInsets.all(10),
                  decoration: BoxDecoration(
                    color: AppColors.violetBg,
                    borderRadius: BorderRadius.circular(12),
                  ),
                  child: const Icon(Icons.event_available_outlined, color: AppColors.violet),
                ),
                title: const Text(
                  'Classes & 1-on-1 Sessions',
                  style: TextStyle(fontWeight: FontWeight.w700),
                ),
                subtitle: const Text(
                  'Schedule classes/PT slots and mark session attendance',
                  style: TextStyle(fontSize: 12.5, color: AppColors.textMuted),
                ),
                trailing: const Icon(Icons.chevron_right),
              ),
            ),
            const SizedBox(height: 10),
            Card(
              child: ListTile(
                onTap: () async {
                  await Navigator.of(context).push(
                    MaterialPageRoute(
                      builder: (_) => const CoachChatScreen(isTrainer: true),
                    ),
                  );
                  if (mounted) _loadData();
                },
                leading: Container(
                  padding: const EdgeInsets.all(10),
                  decoration: BoxDecoration(
                    color: AppColors.primaryLight,
                    borderRadius: BorderRadius.circular(12),
                  ),
                  child: const Icon(Icons.forum_outlined, color: AppColors.primaryDark),
                ),
                title: const Text(
                  'Client Coaching Chat',
                  style: TextStyle(fontWeight: FontWeight.w700),
                ),
                subtitle: const Text(
                  'Message assigned members and answer form questions',
                  style: TextStyle(fontSize: 12.5, color: AppColors.textMuted),
                ),
                trailing: const Icon(Icons.chevron_right),
              ),
            ),
            const SizedBox(height: 10),
            Card(
              child: ListTile(
                onTap: () async {
                  await Navigator.of(context).push(
                    MaterialPageRoute(
                      builder: (_) => const QrKioskScannerScreen(),
                    ),
                  );
                  if (mounted) _loadData();
                },
                leading: Container(
                  padding: const EdgeInsets.all(10),
                  decoration: BoxDecoration(
                    color: AppColors.primaryLight,
                    borderRadius: BorderRadius.circular(12),
                  ),
                  child: const Icon(Icons.qr_code_scanner, color: AppColors.primaryDark),
                ),
                title: const Text(
                  'Gym QR Check-In Kiosk',
                  style: TextStyle(fontWeight: FontWeight.w700),
                ),
                subtitle: const Text(
                  'Scan member QR passes on entry & exit at the desk',
                  style: TextStyle(fontSize: 12.5, color: AppColors.textMuted),
                ),
                trailing: const Icon(Icons.chevron_right),
              ),
            ),
            const SizedBox(height: 10),
            Card(
              child: ListTile(
                onTap: () => widget.onSelectTab(1),
                leading: Container(
                  padding: const EdgeInsets.all(10),
                  decoration: BoxDecoration(
                    color: AppColors.primaryLight,
                    borderRadius: BorderRadius.circular(12),
                  ),
                  child: const Icon(Icons.groups_outlined, color: AppColors.primaryDark),
                ),
                title: const Text(
                  'View Assigned Members',
                  style: TextStyle(fontWeight: FontWeight.w700),
                ),
                subtitle: const Text(
                  'Check goals, metrics, and jump to each member’s routine',
                  style: TextStyle(fontSize: 12.5, color: AppColors.textMuted),
                ),
                trailing: const Icon(Icons.chevron_right),
              ),
            ),
            const SizedBox(height: 10),
            Card(
              child: ListTile(
                onTap: () => widget.onSelectTab(2),
                leading: Container(
                  padding: const EdgeInsets.all(10),
                  decoration: BoxDecoration(
                    color: AppColors.skyBg,
                    borderRadius: BorderRadius.circular(12),
                  ),
                  child: const Icon(Icons.auto_awesome, color: AppColors.sky),
                ),
                title: const Text(
                  'AI & Custom Weekly Split Workouts',
                  style: TextStyle(fontWeight: FontWeight.w700),
                ),
                subtitle: const Text(
                  'Generate rule-based/Ollama plans or build day splits',
                  style: TextStyle(fontSize: 12.5, color: AppColors.textMuted),
                ),
                trailing: const Icon(Icons.chevron_right),
              ),
            ),
            const SizedBox(height: 10),
            Card(
              child: ListTile(
                onTap: () async {
                  await Navigator.of(context).push(
                    MaterialPageRoute(
                      builder: (_) => Scaffold(
                        appBar: AppBar(title: const Text('Member Attendance')),
                        body: const TrainerAttendanceScreen(),
                      ),
                    ),
                  );
                  if (mounted) _loadData();
                },
                leading: Container(
                  padding: const EdgeInsets.all(10),
                  decoration: BoxDecoration(
                    color: AppColors.amberBg,
                    borderRadius: BorderRadius.circular(12),
                  ),
                  child: const Icon(Icons.how_to_reg_outlined, color: AppColors.amber),
                ),
                title: const Text(
                  'Attendance & Check-Out Logs',
                  style: TextStyle(fontWeight: FontWeight.w700),
                ),
                subtitle: const Text(
                  'Mark assigned members present or check them out',
                  style: TextStyle(fontSize: 12.5, color: AppColors.textMuted),
                ),
                trailing: const Icon(Icons.chevron_right),
              ),
            ),
          ],
        ],
      ),
    );
  }
}

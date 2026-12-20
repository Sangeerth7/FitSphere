import 'package:flutter/material.dart';

import '../../core/theme.dart';
import '../../services/api_client.dart';
import '../../services/auth_storage.dart';
import '../../utils/formatters.dart';
import '../../widgets/common.dart';
import '../../widgets/wellness_charts.dart';
import '../shared/coach_chat_screen.dart';
import '../shared/engagement_screen.dart';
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
  List<Map<String, dynamic>> _adjustments = [];
  bool _runningSweep = false;
  int? _reviewingId;
  String? _statusMsg;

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
        ApiClient.instance.fetchAll('coach/adjustments/').catchError((_) => <Map<String, dynamic>>[]),
      ]);
      if (!mounted) return;
      final meData = (results[0] as dynamic).data as Map<String, dynamic>? ?? {};
      setState(() {
        _trainer = meData['trainer'] as Map<String, dynamic>?;
        _members = results[1] as List<Map<String, dynamic>>;
        _workouts = results[2] as List<Map<String, dynamic>>;
        _diets = results[3] as List<Map<String, dynamic>>;
        _attendance = results[4] as List<Map<String, dynamic>>;
        _adjustments = results[5] as List<Map<String, dynamic>>;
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

  Future<void> _runWeeklyCoachCheck() async {
    setState(() {
      _runningSweep = true;
      _error = null;
      _statusMsg = null;
    });
    try {
      final res = await ApiClient.instance.dio.post(
        'coach/adjustments/run-weekly-review/',
        data: {},
      );
      final data = res.data as Map<String, dynamic>? ?? {};
      final rows = await ApiClient.instance.fetchAll('coach/adjustments/');
      if (!mounted) return;
      setState(() {
        _adjustments = rows;
        _runningSweep = false;
        _statusMsg =
            'Evaluated ${data['summaries_created_or_updated'] ?? 0} client(s) · ${data['proposals_pending'] ?? 0} pending.';
      });
    } catch (e) {
      if (!mounted) return;
      setState(() {
        _runningSweep = false;
        _error = errorText(e, 'Could not run weekly coach check.');
      });
    }
  }

  Future<void> _reviewAdjustment(int id, bool approve) async {
    setState(() {
      _reviewingId = id;
      _error = null;
      _statusMsg = null;
    });
    try {
      await ApiClient.instance.dio.post(
        'coach/adjustments/$id/${approve ? 'approve' : 'reject'}/',
        data: {},
      );
      final rows = await ApiClient.instance.fetchAll('coach/adjustments/');
      if (!mounted) return;
      setState(() {
        _adjustments = rows;
        _reviewingId = null;
        _statusMsg = approve ? 'Adjustment approved & applied!' : 'Proposal dismissed.';
      });
    } catch (e) {
      if (!mounted) return;
      setState(() {
        _reviewingId = null;
        _error = errorText(e, 'Could not update adjustment.');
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
          if (_statusMsg != null) ...[
            const SizedBox(height: 12),
            StatusBanner(message: _statusMsg!),
          ],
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
                      builder: (_) => const EngagementScreen(role: 'trainer'),
                    ),
                  );
                  if (mounted) _loadData();
                },
                leading: Container(
                  padding: const EdgeInsets.all(10),
                  decoration: BoxDecoration(
                    color: AppColors.coralLight,
                    borderRadius: BorderRadius.circular(12),
                  ),
                  child: const Icon(Icons.emoji_events_outlined, color: AppColors.coralDark),
                ),
                title: const Text(
                  'Challenges & My Coach Ratings',
                  style: TextStyle(fontWeight: FontWeight.w700),
                ),
                subtitle: const Text(
                  'Launch gym-wide challenges and view client survey ratings',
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
            const SizedBox(height: 20),
            Row(
              mainAxisAlignment: MainAxisAlignment.spaceBetween,
              children: [
                const Text(
                  'Adaptive AI Coach Queue',
                  style: TextStyle(
                    fontSize: 16,
                    fontWeight: FontWeight.w800,
                    color: AppColors.text,
                  ),
                ),
                TextButton.icon(
                  onPressed: _runningSweep ? null : _runWeeklyCoachCheck,
                  icon: const Icon(Icons.auto_awesome, size: 16),
                  label: Text(_runningSweep ? 'Running...' : 'Weekly Check'),
                ),
              ],
            ),
            const SizedBox(height: 8),
            if (_adjustments.isEmpty)
              const EmptyCard(
                icon: Icons.psychology_outlined,
                title: 'No Pending Adaptations',
                description: 'Tap Weekly Check to review client progress & attendance vs goals.',
              )
            else
              ..._adjustments.take(6).map((adj) {
                final statusStr = (adj['status'] ?? 'pending').toString();
                final isPending = statusStr == 'pending';
                final adjId = adj['id'] as int;
                return Padding(
                  padding: const EdgeInsets.only(bottom: 10),
                  child: Card(
                    child: Padding(
                      padding: const EdgeInsets.all(14),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Row(
                            children: [
                              Expanded(
                                child: Text(
                                  (adj['member_name'] ?? 'Member').toString(),
                                  style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 14.5),
                                ),
                              ),
                              AppBadge(
                                label: titleCase(statusStr),
                                tone: statusStr == 'approved'
                                    ? BadgeTone.green
                                    : statusStr == 'rejected'
                                        ? BadgeTone.rose
                                        : BadgeTone.amber,
                              ),
                            ],
                          ),
                          const SizedBox(height: 6),
                          Text(
                            (adj['rationale'] ?? '').toString(),
                            style: const TextStyle(fontSize: 12.5, color: AppColors.textSub),
                          ),
                          const SizedBox(height: 6),
                          Text(
                            [
                              if (adj['proposed_calories'] != null)
                                'Calories: ${adj['current_calories'] ?? '—'} → ${adj['proposed_calories']} kcal',
                              if ((adj['proposed_volume_delta_pct'] ?? 0) != 0)
                                'Volume: ${adj['proposed_volume_delta_pct']}% sets',
                            ].join(' · '),
                            style: const TextStyle(
                              fontSize: 12,
                              fontWeight: FontWeight.w700,
                              color: AppColors.primaryDark,
                            ),
                          ),
                          if (isPending) ...[
                            const SizedBox(height: 10),
                            Row(
                              children: [
                                Expanded(
                                  child: ElevatedButton(
                                    onPressed: _reviewingId == adjId
                                        ? null
                                        : () => _reviewAdjustment(adjId, true),
                                    child: const Text('Approve & Apply'),
                                  ),
                                ),
                                const SizedBox(width: 8),
                                OutlinedButton(
                                  onPressed: _reviewingId == adjId
                                      ? null
                                      : () => _reviewAdjustment(adjId, false),
                                  child: const Text('Dismiss'),
                                ),
                              ],
                            ),
                          ],
                        ],
                      ),
                    ),
                  ),
                );
              }),
          ],
        ],
      ),
    );
  }
}

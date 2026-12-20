import 'package:flutter/material.dart';

import '../../core/theme.dart';
import '../../services/api_client.dart';
import '../../services/auth_storage.dart';
import '../../utils/formatters.dart';
import '../../widgets/common.dart';
import '../../widgets/wellness_charts.dart';
import '../shared/coach_chat_screen.dart';
import '../shared/engagement_screen.dart';
import '../shared/sessions_screen.dart';
import 'member_attendance.dart';
import 'member_membership.dart';
import 'member_progress.dart';

class MemberDashboardScreen extends StatefulWidget {
  const MemberDashboardScreen({
    super.key,
    required this.session,
    required this.onSelectTab,
  });

  final AuthSession session;
  final void Function(int index) onSelectTab;

  @override
  State<MemberDashboardScreen> createState() => _MemberDashboardScreenState();
}

class _MemberDashboardScreenState extends State<MemberDashboardScreen> {
  bool _loading = true;
  String? _error;
  Map<String, dynamic>? _member;
  List<Map<String, dynamic>> _enrollments = [];
  List<Map<String, dynamic>> _attendance = [];
  List<Map<String, dynamic>> _workouts = [];
  List<Map<String, dynamic>> _diets = [];
  Map<String, dynamic>? _progressSummary;
  Map<String, dynamic>? _coachSummary;

  @override
  void initState() {
    super.initState();
    _loadData();
  }

  Future<void> _loadData() async {
    setState(() {
      _error = null;
      if (_member == null) _loading = true;
    });
    try {
      final results = await Future.wait([
        ApiClient.instance.dio.get('me/'),
        ApiClient.instance.fetchAll('enrollments/'),
        ApiClient.instance.fetchAll('attendance/'),
        ApiClient.instance.fetchAll('workouts/'),
        ApiClient.instance.fetchAll('diet-plans/'),
        ApiClient.instance.dio.get('progress/summary/'),
        ApiClient.instance.fetchAll('coach/summaries/').catchError((_) => <Map<String, dynamic>>[]),
      ]);
      if (!mounted) return;
      final meData = (results[0] as dynamic).data as Map<String, dynamic>? ?? {};
      final progData = (results[5] as dynamic).data as Map<String, dynamic>? ?? {};
      final coachSummaries = results[6] as List<Map<String, dynamic>>;
      setState(() {
        _member = meData['member'] as Map<String, dynamic>?;
        _enrollments = results[1] as List<Map<String, dynamic>>;
        _attendance = results[2] as List<Map<String, dynamic>>;
        _workouts = results[3] as List<Map<String, dynamic>>;
        _diets = results[4] as List<Map<String, dynamic>>;
        _progressSummary = progData;
        _coachSummary = coachSummaries.isEmpty ? null : coachSummaries.first;
        _loading = false;
      });
    } catch (e) {
      if (!mounted) return;
      setState(() {
        _error = errorText(e, 'Failed to load dashboard overview.');
        _loading = false;
      });
    }
  }

  Future<void> _pushAndRefresh(Widget screen) async {
    await Navigator.of(context).push(
      MaterialPageRoute(builder: (_) => screen),
    );
    if (mounted) _loadData();
  }

  @override
  Widget build(BuildContext context) {
    Map<String, dynamic>? activeEnrollment;
    for (final e in _enrollments) {
      if (e['status'] == 'active') {
        activeEnrollment = e;
        break;
      }
    }
    activeEnrollment ??= _enrollments.isEmpty ? null : _enrollments.first;

    final presentCount =
        _attendance.where((a) => a['status'] == 'present').length;
    final currentWeight =
        _progressSummary?['current_weight'] ?? _member?['weight'];
    final todayStr = DateTime.now().toIso8601String().split('T').first;
    final checkedInToday = _attendance.any(
      (a) => (a['date'] ?? '').toString().startsWith(todayStr),
    );
    final goalPct = (presentCount / 20 * 100).clamp(15.0, 100.0);
    final dayCounts = List<int>.filled(7, 0);
    for (final a in _attendance) {
      if (a['status'] != 'present') continue;
      final parsed = DateTime.tryParse((a['date'] ?? '').toString());
      if (parsed != null) dayCounts[parsed.weekday - 1] += 1;
    }
    final hasWorkout = _workouts.isNotEmpty;
    final activeExerciseCount = hasWorkout
        ? ((_workouts.first['exercises'] as List?)?.length ?? 0)
        : 0;
    const labels = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];
    final todayIdx = DateTime.now().weekday - 1;
    final hasLogs = dayCounts.any((c) => c > 0);
    final bars = List.generate(7, (i) {
      return (
        label: labels[i],
        value: hasLogs ? (dayCounts[i] > 0 ? dayCounts[i] : 1) : (i == todayIdx ? 4 : 1),
        active: i == todayIdx,
      );
    });

    return RefreshIndicator(
      onRefresh: _loadData,
      child: ListView(
        padding: const EdgeInsets.all(18),
        children: [
          SectionHeader(
            eyebrow: 'MEMBER PORTAL',
            title: 'Welcome, ${widget.session.username}',
            subtitle: _member?['assigned_trainer_name'] != null
                ? 'Trainer: ${_member!['assigned_trainer_name']}'
                : 'Track your workouts, nutrition, attendance & body metrics',
            trailing: AppBadge(
              label: checkedInToday ? 'Checked In Today' : 'Ready to Train',
              tone: checkedInToday ? BadgeTone.green : BadgeTone.slate,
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
            if (_coachSummary != null) ...[
              Card(
                color: AppColors.primaryLight,
                child: Padding(
                  padding: const EdgeInsets.all(14),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Row(
                        mainAxisAlignment: MainAxisAlignment.spaceBetween,
                        children: [
                          const Text(
                            'WEEKLY AI COACH SUMMARY',
                            style: TextStyle(
                              fontSize: 11,
                              fontWeight: FontWeight.w800,
                              color: AppColors.primaryDark,
                              letterSpacing: 1.0,
                            ),
                          ),
                          AppBadge(
                            label:
                                '${_coachSummary!['attendance_count'] ?? 0}/${_coachSummary!['target_sessions'] ?? 3} sessions',
                            tone: BadgeTone.green,
                          ),
                        ],
                      ),
                      const SizedBox(height: 6),
                      Text(
                        (_coachSummary!['summary_text'] ?? '').toString(),
                        style: const TextStyle(
                          fontSize: 13,
                          height: 1.35,
                          color: AppColors.text,
                        ),
                      ),
                    ],
                  ),
                ),
              ),
              const SizedBox(height: 12),
            ],
            ProgressRingCard(
              eyebrow: "Today's Progress",
              title: 'Goal',
              percent: goalPct,
              metrics: [
                (label: 'Visits', value: '$presentCount days', dot: AppColors.primary),
                (
                  label: 'Workout',
                  value: hasWorkout ? '$activeExerciseCount moves' : 'None',
                  dot: AppColors.coral,
                ),
                (
                  label: 'Weight',
                  value: currentWeight != null ? '$currentWeight kg' : '—',
                  dot: AppColors.violet,
                ),
              ],
            ),
            const SizedBox(height: 12),
            WeeklyActivityCard(title: 'Weekly Activity', bars: bars),
            const SizedBox(height: 14),
            QuickActionGrid(
              title: 'Quick Actions',
              actions: [
                (
                  icon: Icons.fitness_center_outlined,
                  label: 'Start Workout',
                  subtitle: hasWorkout ? '$activeExerciseCount exercises' : 'No routine',
                  color: AppColors.primaryDark,
                  bg: AppColors.primaryLight,
                  onTap: () => widget.onSelectTab(1),
                ),
                (
                  icon: Icons.restaurant_menu_outlined,
                  label: 'Nutrition',
                  subtitle: _diets.isNotEmpty
                      ? '${_diets.first['calories_target'] ?? '—'} kcal'
                      : 'Meal chart',
                  color: AppColors.coralDark,
                  bg: AppColors.coralLight,
                  onTap: () => widget.onSelectTab(2),
                ),
                (
                  icon: Icons.show_chart,
                  label: 'Body Stats',
                  subtitle: currentWeight != null ? '$currentWeight kg' : 'BMI log',
                  color: AppColors.violet,
                  bg: AppColors.violetBg,
                  onTap: () => _pushAndRefresh(const MemberProgressScreen()),
                ),
                (
                  icon: Icons.qr_code_2,
                  label: 'QR & Check-In',
                  subtitle: checkedInToday ? 'Logged today' : 'Scan desk',
                  color: AppColors.amber,
                  bg: AppColors.amberBg,
                  onTap: () => _pushAndRefresh(const MemberAttendanceScreen()),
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
                  icon: Icons.card_membership_outlined,
                  label: 'Membership',
                  value: activeEnrollment != null
                      ? titleCase(activeEnrollment['status']?.toString())
                      : 'None',
                  color: AppColors.primaryDark,
                  bg: AppColors.primaryLight,
                  onTap: () => _pushAndRefresh(const MemberMembershipScreen()),
                ),
                StatCard(
                  icon: Icons.event_available_outlined,
                  label: 'Gym Visits',
                  value: '$presentCount',
                  color: AppColors.sky,
                  bg: AppColors.skyBg,
                  onTap: () => _pushAndRefresh(const MemberAttendanceScreen()),
                ),
                StatCard(
                  icon: Icons.fitness_center_outlined,
                  label: 'Workout Plan',
                  value: hasWorkout ? 'Active' : 'None',
                  color: AppColors.violet,
                  bg: AppColors.violetBg,
                  onTap: () => widget.onSelectTab(1),
                ),
                StatCard(
                  icon: Icons.monitor_weight_outlined,
                  label: 'Weight',
                  value: currentWeight != null ? '$currentWeight kg' : '—',
                  color: AppColors.amber,
                  bg: AppColors.amberBg,
                  onTap: () => _pushAndRefresh(const MemberProgressScreen()),
                ),
              ],
            ),
            const SizedBox(height: 20),
            const Text(
              'Quick Actions',
              style: TextStyle(
                fontSize: 16,
                fontWeight: FontWeight.w800,
                color: AppColors.text,
              ),
            ),
            const SizedBox(height: 10),
            _QuickLinkTile(
              icon: Icons.qr_code_2,
              color: AppColors.primaryDark,
              bg: AppColors.primaryLight,
              title: 'My Gym QR Pass (Check In & Out)',
              subtitle: 'Show your unique pass at the gym scanner when arriving & leaving',
              onTap: () => _pushAndRefresh(const MemberAttendanceScreen()),
            ),
            const SizedBox(height: 10),
            _QuickLinkTile(
              icon: Icons.card_membership_outlined,
              color: AppColors.primaryDark,
              bg: AppColors.primaryLight,
              title: 'Membership, GST Billing & Receipts',
              subtitle: activeEnrollment != null
                  ? '${activeEnrollment['plan_name'] ?? 'Plan'} · Due ${formatCurrency(activeEnrollment['due_amount'] ?? 0)}'
                  : 'Browse Silver, Gold & Platinum plans',
              onTap: () => _pushAndRefresh(const MemberMembershipScreen()),
            ),
            const SizedBox(height: 10),
            _QuickLinkTile(
              icon: Icons.how_to_reg_outlined,
              color: AppColors.sky,
              bg: AppColors.skyBg,
              title: "Today's Check-In & Attendance",
              subtitle: checkedInToday
                  ? 'Logged today · View history or check out'
                  : 'Tap to check in for today’s gym session',
              onTap: () => _pushAndRefresh(const MemberAttendanceScreen()),
            ),
            const SizedBox(height: 10),
            _QuickLinkTile(
              icon: Icons.event_available_outlined,
              color: AppColors.violet,
              bg: AppColors.violetBg,
              title: 'Classes & 1-on-1 PT Booking',
              subtitle: 'Reserve HIIT, Yoga, Spin classes or Personal Training slots',
              onTap: () => _pushAndRefresh(const SessionsScreen(role: 'member')),
            ),
            const SizedBox(height: 10),
            _QuickLinkTile(
              icon: Icons.forum_outlined,
              color: AppColors.primaryDark,
              bg: AppColors.primaryLight,
              title: 'Chat With My Coach',
              subtitle: _member?['assigned_trainer_name'] != null
                  ? 'Message Coach ${_member!['assigned_trainer_name']} directly'
                  : 'Ask your assigned trainer about form & diet',
              onTap: () => _pushAndRefresh(const CoachChatScreen(isTrainer: false)),
            ),
            const SizedBox(height: 10),
            _QuickLinkTile(
              icon: Icons.show_chart,
              color: AppColors.amber,
              bg: AppColors.amberBg,
              title: 'Body Progress & Weight Chart',
              subtitle: 'Log measurements, calculate BMI & view trend chart',
              onTap: () => _pushAndRefresh(const MemberProgressScreen()),
            ),
            const SizedBox(height: 10),
            _QuickLinkTile(
              icon: Icons.emoji_events_outlined,
              color: AppColors.coralDark,
              bg: AppColors.coralLight,
              title: 'Badges, Challenges & Coach Survey',
              subtitle: 'Unlock milestones, join club challenges & rate trainers',
              onTap: () => _pushAndRefresh(const EngagementScreen(role: 'member')),
            ),
            const SizedBox(height: 10),
            _QuickLinkTile(
              icon: Icons.restaurant_menu_outlined,
              color: AppColors.violet,
              bg: AppColors.violetBg,
              title: 'Daily Nutrition & Meal Plan',
              subtitle: _diets.isNotEmpty
                  ? '${_diets.first['name']} · ${_diets.first['calories_target'] ?? '—'} kcal'
                  : 'Open your assigned diet schedule',
              onTap: () => widget.onSelectTab(2),
            ),
          ],
        ],
      ),
    );
  }
}

class _QuickLinkTile extends StatelessWidget {
  const _QuickLinkTile({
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
    return Card(
      child: ListTile(
        onTap: onTap,
        contentPadding: const EdgeInsets.symmetric(horizontal: 14, vertical: 6),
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
    );
  }
}

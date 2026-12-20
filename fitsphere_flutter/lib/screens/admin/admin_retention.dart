import 'package:flutter/material.dart';

import '../../core/theme.dart';
import '../../services/api_client.dart';
import '../../utils/formatters.dart';
import '../../widgets/common.dart';

class AdminRetentionScreen extends StatefulWidget {
  const AdminRetentionScreen({super.key});

  @override
  State<AdminRetentionScreen> createState() => _AdminRetentionScreenState();
}

class _AdminRetentionScreenState extends State<AdminRetentionScreen> {
  bool _loading = true;
  String? _error;
  String? _message;
  Map<String, dynamic>? _data;
  String _tab = 'at_risk';
  String _sendingKey = '';

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    setState(() {
      _error = null;
      if (_data == null) _loading = true;
    });
    try {
      final res = await ApiClient.instance.dio.get('retention/dashboard/');
      if (!mounted) return;
      setState(() {
        _data = Map<String, dynamic>.from(res.data as Map);
        _loading = false;
      });
    } catch (e) {
      if (!mounted) return;
      setState(() {
        _error = errorText(e, 'Could not load retention dashboard.');
        _loading = false;
      });
    }
  }

  Future<void> _sendReminder(int memberId, String type) async {
    final key = '$type-$memberId';
    setState(() {
      _sendingKey = key;
      _error = null;
      _message = null;
    });
    try {
      final res = await ApiClient.instance.dio.post(
        'retention/send-reminder/',
        data: {'member_id': memberId, 'reminder_type': type},
      );
      if (!mounted) return;
      final d = Map<String, dynamic>.from(res.data as Map);
      setState(() {
        _sendingKey = '';
        _message = d['sent'] == true
            ? 'Reminder sent to ${d['username']}.'
            : 'Reminder already sent to ${d['username']} today.';
      });
    } catch (e) {
      if (!mounted) return;
      setState(() {
        _sendingKey = '';
        _error = errorText(e, 'Failed to send reminder.');
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    final summary = (_data?['summary'] as Map?)?.cast<String, dynamic>() ?? {};
    final atRisk = ((_data?['at_risk'] as List?) ?? const [])
        .whereType<Map>()
        .map((e) => Map<String, dynamic>.from(e))
        .toList();
    final inactive = ((_data?['inactive_members'] as List?) ?? const [])
        .whereType<Map>()
        .map((e) => Map<String, dynamic>.from(e))
        .toList();
    final birthdays = ((_data?['upcoming_birthdays'] as List?) ?? const [])
        .whereType<Map>()
        .map((e) => Map<String, dynamic>.from(e))
        .toList();

    return Scaffold(
      appBar: AppBar(title: const Text('Churn & Retention')),
      body: RefreshIndicator(
        onRefresh: _load,
        child: ListView(
          padding: const EdgeInsets.all(18),
          children: [
            const SectionHeader(
              eyebrow: 'RETENTION DASHBOARD',
              title: 'Churn, Inactive & Birthdays',
              subtitle: 'One-tap member outreach based on check-ins, expiry & dues',
            ),
            if (_message != null) ...[
              const SizedBox(height: 10),
              StatusBanner(message: _message!),
            ],
            if (_error != null) ...[
              const SizedBox(height: 10),
              StatusBanner(message: _error!, isError: true),
            ],
            const SizedBox(height: 14),
            if (_loading)
              const Padding(
                padding: EdgeInsets.symmetric(vertical: 48),
                child: Center(child: CircularProgressIndicator()),
              )
            else ...[
              Row(
                children: [
                  Expanded(
                    child: StatCard(
                      icon: Icons.warning_amber_outlined,
                      label: 'High Risk',
                      value: '${summary['high_risk_count'] ?? 0}',
                      color: AppColors.rose,
                      bg: const Color(0xFFFEE2E2),
                    ),
                  ),
                  const SizedBox(width: 8),
                  Expanded(
                    child: StatCard(
                      icon: Icons.person_off_outlined,
                      label: 'Inactive',
                      value: '${summary['inactive_count'] ?? 0}',
                      color: AppColors.amber,
                      bg: AppColors.amberBg,
                    ),
                  ),
                  const SizedBox(width: 8),
                  Expanded(
                    child: StatCard(
                      icon: Icons.cake_outlined,
                      label: 'Birthdays',
                      value: '${summary['birthdays_count'] ?? 0}',
                      color: AppColors.coralDark,
                      bg: AppColors.coralLight,
                    ),
                  ),
                ],
              ),
              const SizedBox(height: 14),
              Wrap(
                spacing: 8,
                children: [
                  ChoiceChip(
                    label: const Text('At-Risk'),
                    selected: _tab == 'at_risk',
                    onSelected: (_) => setState(() => _tab = 'at_risk'),
                    selectedColor: AppColors.primaryLight,
                    showCheckmark: false,
                  ),
                  ChoiceChip(
                    label: const Text('Inactive'),
                    selected: _tab == 'inactive',
                    onSelected: (_) => setState(() => _tab = 'inactive'),
                    selectedColor: AppColors.primaryLight,
                    showCheckmark: false,
                  ),
                  ChoiceChip(
                    label: const Text('Birthdays'),
                    selected: _tab == 'birthdays',
                    onSelected: (_) => setState(() => _tab = 'birthdays'),
                    selectedColor: AppColors.coralLight,
                    showCheckmark: false,
                  ),
                ],
              ),
              const SizedBox(height: 12),
              if (_tab == 'at_risk') ...[
                if (atRisk.isEmpty)
                  const EmptyCard(
                    icon: Icons.verified_outlined,
                    title: 'No At-Risk Members',
                    description: 'Attendance and renewals look healthy.',
                  )
                else
                  ...atRisk.map((row) {
                    final mid = row['member_id'] as int;
                    final level = (row['risk_level'] ?? 'low').toString();
                    final reasons = ((row['reasons'] as List?) ?? const []).join(' · ');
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
                                      (row['username'] ?? '').toString(),
                                      style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 15),
                                    ),
                                  ),
                                  AppBadge(
                                    label: 'Score ${row['risk_score']}/100',
                                    tone: level == 'high'
                                        ? BadgeTone.rose
                                        : level == 'medium'
                                            ? BadgeTone.amber
                                            : BadgeTone.green,
                                  ),
                                ],
                              ),
                              const SizedBox(height: 6),
                              Text(
                                '14d Visits: ${row['recent_14d']} (usual ${row['usual_14d']}) · Missed dues: ${row['missed_payments']}',
                                style: const TextStyle(fontSize: 12, color: AppColors.textSub),
                              ),
                              if (reasons.isNotEmpty) ...[
                                const SizedBox(height: 4),
                                Text(
                                  reasons,
                                  style: const TextStyle(fontSize: 12, color: AppColors.coralDark),
                                ),
                              ],
                              const SizedBox(height: 10),
                              SizedBox(
                                width: double.infinity,
                                child: OutlinedButton.icon(
                                  onPressed: _sendingKey == 'churn-$mid'
                                      ? null
                                      : () => _sendReminder(mid, 'churn'),
                                  icon: const Icon(Icons.notifications_active_outlined, size: 17),
                                  label: Text(
                                    _sendingKey == 'churn-$mid' ? 'Sending...' : 'One-Tap Reminder',
                                  ),
                                ),
                              ),
                            ],
                          ),
                        ),
                      ),
                    );
                  }),
              ] else if (_tab == 'inactive') ...[
                if (inactive.isEmpty)
                  const EmptyCard(
                    icon: Icons.check_circle_outline,
                    title: 'No Inactive Members',
                    description: 'Everyone has checked in recently.',
                  )
                else
                  ...inactive.map((row) {
                    final mid = row['member_id'] as int;
                    return Padding(
                      padding: const EdgeInsets.only(bottom: 10),
                      child: Card(
                        child: ListTile(
                          title: Text(
                            (row['username'] ?? '').toString(),
                            style: const TextStyle(fontWeight: FontWeight.w700),
                          ),
                          subtitle: Text(
                            '${row['days_since_visit']}d absent · Membership: ${titleCase(row['enrollment_status']?.toString())}',
                          ),
                          trailing: TextButton(
                            onPressed: _sendingKey == 'inactive-$mid'
                                ? null
                                : () => _sendReminder(mid, 'inactive'),
                            child: const Text('Remind'),
                          ),
                        ),
                      ),
                    );
                  }),
              ] else ...[
                if (birthdays.isEmpty)
                  const EmptyCard(
                    icon: Icons.cake_outlined,
                    title: 'No Upcoming Birthdays',
                    description: 'No member birthdays in the next 14 days.',
                  )
                else
                  ...birthdays.map((row) {
                    final mid = row['member_id'] as int;
                    final isToday = row['is_today'] == true;
                    return Padding(
                      padding: const EdgeInsets.only(bottom: 10),
                      child: Card(
                        child: ListTile(
                          leading: const Icon(Icons.cake_outlined, color: AppColors.coralDark),
                          title: Text(
                            (row['username'] ?? '').toString(),
                            style: const TextStyle(fontWeight: FontWeight.w700),
                          ),
                          subtitle: Text(
                            isToday
                                ? 'Birthday today! Turning ${row['turning_age']}'
                                : 'In ${row['days_until']} day(s) · ${formatDate(row['date_of_birth']?.toString())}',
                          ),
                          trailing: ElevatedButton(
                            onPressed: _sendingKey == 'birthday-$mid'
                                ? null
                                : () => _sendReminder(mid, 'birthday'),
                            child: const Text('Wish'),
                          ),
                        ),
                      ),
                    );
                  }),
              ],
            ],
          ],
        ),
      ),
    );
  }
}

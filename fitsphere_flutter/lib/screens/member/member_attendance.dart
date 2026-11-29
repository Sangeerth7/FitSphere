import 'package:flutter/material.dart';

import '../../core/theme.dart';
import '../../services/api_client.dart';
import '../../utils/formatters.dart';
import '../../widgets/common.dart';
import '../../widgets/member_qr_pass_card.dart';

class MemberAttendanceScreen extends StatefulWidget {
  const MemberAttendanceScreen({super.key});

  @override
  State<MemberAttendanceScreen> createState() => _MemberAttendanceScreenState();
}

class _MemberAttendanceScreenState extends State<MemberAttendanceScreen> {
  bool _loading = true;
  bool _marking = false;
  int? _memberId;
  Map<String, dynamic>? _member;
  Map<String, dynamic>? _activeEnrollment;
  String? _error;
  String? _message;
  List<Map<String, dynamic>> _attendance = [];

  @override
  void initState() {
    super.initState();
    _loadData();
  }

  String _nowHHMM() {
    final d = DateTime.now();
    return '${d.hour.toString().padLeft(2, '0')}:${d.minute.toString().padLeft(2, '0')}';
  }

  String _formatTime(String? raw) {
    if (raw == null || raw.trim().isEmpty) return '—';
    final parts = raw.split(':');
    if (parts.length < 2) return raw;
    final h = int.tryParse(parts[0]);
    if (h == null) return raw;
    final ampm = h >= 12 ? 'PM' : 'AM';
    final h12 = (h % 12 == 0) ? 12 : h % 12;
    return '$h12:${parts[1]} $ampm';
  }

  Future<void> _loadData() async {
    setState(() {
      _error = null;
      if (_attendance.isEmpty && _member == null) _loading = true;
    });
    try {
      final results = await Future.wait([
        ApiClient.instance.fetchAll('attendance/'),
        ApiClient.instance.dio.get('me/'),
        ApiClient.instance.fetchAll('enrollments/'),
      ]);
      if (!mounted) return;
      final meData = (results[1] as dynamic).data as Map<String, dynamic>? ?? {};
      final member = meData['member'] as Map<String, dynamic>?;
      final enrollments = results[2] as List<Map<String, dynamic>>;
      Map<String, dynamic>? activeEnr;
      for (final e in enrollments) {
        if (e['status'] == 'active') {
          activeEnr = e;
          break;
        }
      }
      activeEnr ??= enrollments.isEmpty ? null : enrollments.first;
      setState(() {
        _attendance = results[0] as List<Map<String, dynamic>>;
        _member = member;
        _memberId = member?['id'] is int ? member!['id'] as int : _memberId;
        _activeEnrollment = activeEnr;
        _loading = false;
      });
    } catch (e) {
      if (!mounted) return;
      setState(() {
        _error = errorText(e, 'Failed to load attendance records.');
        _loading = false;
      });
    }
  }

  Map<String, dynamic>? get _todayRecord {
    final today = DateTime.now().toIso8601String().split('T').first;
    for (final a in _attendance) {
      if ((a['date'] ?? '').toString().startsWith(today)) return a;
    }
    return null;
  }

  Future<void> _markToday(String status) async {
    if (_memberId == null) {
      setState(() => _error = 'No member profile linked to this account yet.');
      return;
    }
    setState(() {
      _marking = true;
      _error = null;
      _message = null;
    });
    try {
      final res = await ApiClient.instance.dio.post(
        'attendance/',
        data: {
          'member': _memberId,
          'check_in': _nowHHMM(),
          'status': status,
        },
      );
      if (!mounted) return;
      final created = Map<String, dynamic>.from(res.data as Map);
      setState(() {
        _attendance = [
          created,
          ..._attendance.where((r) => r['id'] != created['id']),
        ];
        _message = status == 'present'
            ? 'Checked in for today! Have a great workout.'
            : 'Marked rest / absent for today.';
      });
    } catch (e) {
      if (!mounted) return;
      setState(() => _error = errorText(e, 'Could not mark attendance for today.'));
    } finally {
      if (mounted) setState(() => _marking = false);
    }
  }

  Future<void> _checkOutToday(Map<String, dynamic> record) async {
    setState(() {
      _marking = true;
      _error = null;
      _message = null;
    });
    try {
      final res = await ApiClient.instance.dio.patch(
        'attendance/${record['id']}/',
        data: {'check_out': _nowHHMM()},
      );
      if (!mounted) return;
      final updated = Map<String, dynamic>.from(res.data as Map);
      setState(() {
        _attendance = _attendance
            .map((r) => r['id'] == record['id'] ? updated : r)
            .toList();
        _message = 'Checked out! Great session today.';
      });
    } catch (e) {
      if (!mounted) return;
      setState(() => _error = errorText(e, 'Could not record check-out time.'));
    } finally {
      if (mounted) setState(() => _marking = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final today = _todayRecord;
    final total = _attendance.length;
    final presentCount = _attendance.where((a) => a['status'] == 'present').length;
    final rate = total > 0 ? ((presentCount / total) * 100).round() : 0;

    return Scaffold(
      appBar: AppBar(title: const Text('My Attendance')),
      body: RefreshIndicator(
        onRefresh: _loadData,
        child: ListView(
          padding: const EdgeInsets.all(18),
          children: [
            const SectionHeader(
              eyebrow: 'CHECK-IN LOGS',
              title: 'Daily Gym Attendance',
              subtitle: 'Check in for today’s session and track your consistency',
            ),
            if (_message != null) ...[
              const SizedBox(height: 12),
              StatusBanner(message: _message!),
            ],
            if (_error != null) ...[
              const SizedBox(height: 12),
              StatusBanner(message: _error!, isError: true),
            ],
            const SizedBox(height: 16),
            if (_member != null) ...[
              MemberQrPassCard(
                member: _member!,
                membershipStatus: _activeEnrollment?['status']?.toString(),
                planName: _activeEnrollment?['plan_name']?.toString(),
                onMemberUpdated: (updated) {
                  if (mounted) setState(() => _member = updated);
                },
              ),
              const SizedBox(height: 14),
            ],
            Card(
              child: Padding(
                padding: const EdgeInsets.all(18),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    Row(
                      children: [
                        Container(
                          padding: const EdgeInsets.all(10),
                          decoration: BoxDecoration(
                            color: AppColors.primaryLight,
                            borderRadius: BorderRadius.circular(12),
                          ),
                          child: const Icon(
                            Icons.schedule,
                            color: AppColors.primaryDark,
                          ),
                        ),
                        const SizedBox(width: 12),
                        Expanded(
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              const Text(
                                "Today's Session",
                                style: TextStyle(
                                  fontSize: 16,
                                  fontWeight: FontWeight.w800,
                                  color: AppColors.text,
                                ),
                              ),
                              Text(
                                formatDate(DateTime.now().toIso8601String()),
                                style: const TextStyle(
                                  fontSize: 12.5,
                                  color: AppColors.textMuted,
                                ),
                              ),
                            ],
                          ),
                        ),
                        if (today != null)
                          AppBadge(
                            label: titleCase(today['status']?.toString()),
                            tone: AppBadge.toneForStatus(today['status']?.toString()),
                          ),
                      ],
                    ),
                    const SizedBox(height: 14),
                    if (_loading)
                      const Center(child: CircularProgressIndicator())
                    else if (today == null) ...[
                      Row(
                        children: [
                          Expanded(
                            child: ElevatedButton.icon(
                              onPressed: _marking ? null : () => _markToday('present'),
                              icon: const Icon(Icons.login),
                              label: const Text('Check In Now'),
                            ),
                          ),
                          const SizedBox(width: 10),
                          OutlinedButton(
                            onPressed: _marking ? null : () => _markToday('absent'),
                            child: const Text('Rest Day'),
                          ),
                        ],
                      ),
                    ] else ...[
                      Container(
                        padding: const EdgeInsets.all(12),
                        decoration: BoxDecoration(
                          color: AppColors.surfaceAlt,
                          borderRadius: BorderRadius.circular(12),
                          border: Border.all(color: AppColors.borderLight),
                        ),
                        child: Row(
                          mainAxisAlignment: MainAxisAlignment.spaceAround,
                          children: [
                            Column(
                              children: [
                                const Text(
                                  'CHECK IN',
                                  style: TextStyle(
                                    fontSize: 10.5,
                                    fontWeight: FontWeight.w700,
                                    color: AppColors.textMuted,
                                  ),
                                ),
                                const SizedBox(height: 3),
                                Text(
                                  _formatTime(today['check_in']?.toString()),
                                  style: const TextStyle(
                                    fontWeight: FontWeight.w800,
                                    fontSize: 15,
                                  ),
                                ),
                              ],
                            ),
                            Container(width: 1, height: 28, color: AppColors.border),
                            Column(
                              children: [
                                const Text(
                                  'CHECK OUT',
                                  style: TextStyle(
                                    fontSize: 10.5,
                                    fontWeight: FontWeight.w700,
                                    color: AppColors.textMuted,
                                  ),
                                ),
                                const SizedBox(height: 3),
                                Text(
                                  _formatTime(today['check_out']?.toString()),
                                  style: const TextStyle(
                                    fontWeight: FontWeight.w800,
                                    fontSize: 15,
                                  ),
                                ),
                              ],
                            ),
                          ],
                        ),
                      ),
                      if (today['status'] == 'present' &&
                          (today['check_out'] ?? '').toString().isEmpty) ...[
                        const SizedBox(height: 12),
                        OutlinedButton.icon(
                          onPressed: _marking ? null : () => _checkOutToday(today),
                          icon: const Icon(Icons.logout),
                          label: const Text('Check Out Now'),
                        ),
                      ],
                    ],
                  ],
                ),
              ),
            ),
            const SizedBox(height: 14),
            Row(
              children: [
                Expanded(
                  child: StatCard(
                    icon: Icons.calendar_month_outlined,
                    label: 'Total Logs',
                    value: '$total',
                    color: AppColors.sky,
                    bg: AppColors.skyBg,
                  ),
                ),
                const SizedBox(width: 10),
                Expanded(
                  child: StatCard(
                    icon: Icons.check_circle_outline,
                    label: 'Present',
                    value: '$presentCount',
                    color: AppColors.primaryDark,
                    bg: AppColors.primaryLight,
                  ),
                ),
                const SizedBox(width: 10),
                Expanded(
                  child: StatCard(
                    icon: Icons.bolt_outlined,
                    label: 'Rate',
                    value: '$rate%',
                    color: AppColors.violet,
                    bg: AppColors.violetBg,
                  ),
                ),
              ],
            ),
            const SizedBox(height: 18),
            const Text(
              'Attendance History',
              style: TextStyle(
                fontSize: 16,
                fontWeight: FontWeight.w800,
                color: AppColors.text,
              ),
            ),
            const SizedBox(height: 10),
            if (!_loading && _attendance.isEmpty)
              const EmptyCard(
                icon: Icons.event_busy_outlined,
                title: 'No Attendance Logs',
                description: 'Tap Check In Now above to start tracking your gym days.',
              )
            else
              ..._attendance.map((rec) {
                return Padding(
                  padding: const EdgeInsets.only(bottom: 8),
                  child: Card(
                    child: ListTile(
                      leading: Container(
                        padding: const EdgeInsets.all(8),
                        decoration: BoxDecoration(
                          color: rec['status'] == 'present'
                              ? AppColors.primaryLight
                              : AppColors.amberBg,
                          borderRadius: BorderRadius.circular(10),
                        ),
                        child: Icon(
                          rec['status'] == 'present'
                              ? Icons.check_circle_outline
                              : Icons.hotel_outlined,
                          color: rec['status'] == 'present'
                              ? AppColors.primaryDark
                              : AppColors.amber,
                          size: 20,
                        ),
                      ),
                      title: Text(
                        formatDate(rec['date']?.toString()),
                        style: const TextStyle(fontWeight: FontWeight.w700, fontSize: 14),
                      ),
                      subtitle: Text(
                        'In: ${_formatTime(rec['check_in']?.toString())} · Out: ${_formatTime(rec['check_out']?.toString())}',
                        style: const TextStyle(fontSize: 12, color: AppColors.textMuted),
                      ),
                      trailing: AppBadge(
                        label: titleCase(rec['status']?.toString()),
                        tone: AppBadge.toneForStatus(rec['status']?.toString()),
                      ),
                    ),
                  ),
                );
              }),
          ],
        ),
      ),
    );
  }
}

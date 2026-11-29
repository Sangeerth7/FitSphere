import 'package:flutter/material.dart';

import '../../core/theme.dart';
import '../../services/api_client.dart';
import '../../utils/formatters.dart';
import '../../widgets/common.dart';
import '../shared/qr_kiosk_scanner.dart';

class TrainerAttendanceScreen extends StatefulWidget {
  const TrainerAttendanceScreen({super.key});

  @override
  State<TrainerAttendanceScreen> createState() =>
      _TrainerAttendanceScreenState();
}

class _TrainerAttendanceScreenState extends State<TrainerAttendanceScreen> {
  bool _loading = true;
  String? _error;
  String? _message;
  String _search = '';
  List<Map<String, dynamic>> _records = [];
  List<Map<String, dynamic>> _members = [];

  @override
  void initState() {
    super.initState();
    _loadData();
  }

  String _nowHHMM() {
    final d = DateTime.now();
    return '${d.hour.toString().padLeft(2, '0')}:${d.minute.toString().padLeft(2, '0')}';
  }

  Future<void> _loadData() async {
    setState(() {
      _error = null;
      if (_records.isEmpty && _members.isEmpty) _loading = true;
    });
    try {
      final results = await Future.wait([
        ApiClient.instance.fetchAll('attendance/'),
        ApiClient.instance.fetchAll('members/'),
      ]);
      if (!mounted) return;
      setState(() {
        _records = results[0];
        _members = results[1];
        _loading = false;
      });
    } catch (e) {
      if (!mounted) return;
      setState(() {
        _error = errorText(e, 'Attendance records could not be loaded.');
        _loading = false;
      });
    }
  }

  Future<void> _openMarkSheet({Map<String, dynamic>? existing}) async {
    if (_members.isEmpty && existing == null) {
      setState(() => _error = 'No assigned members available.');
      return;
    }

    int? memberId = existing?['member'] as int? ?? (_members.isNotEmpty ? _members.first['id'] as int? : null);
    var status = (existing?['status'] ?? 'present').toString();
    final checkInCtrl = TextEditingController(
      text: existing?['check_in'] != null
          ? existing!['check_in'].toString().substring(0, 5)
          : _nowHHMM(),
    );
    final checkOutCtrl = TextEditingController(
      text: existing?['check_out'] != null
          ? existing!['check_out'].toString().substring(0, 5)
          : '',
    );
    var saving = false;
    String? modalError;

    await showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      backgroundColor: AppColors.surface,
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(24)),
      ),
      builder: (ctx) {
        return StatefulBuilder(
          builder: (ctx, setSheetState) {
            return Padding(
              padding: EdgeInsets.fromLTRB(
                20,
                20,
                20,
                MediaQuery.of(ctx).viewInsets.bottom + 24,
              ),
              child: Column(
                mainAxisSize: MainAxisSize.min,
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  Row(
                    children: [
                      Expanded(
                        child: Text(
                          existing == null ? 'Mark Attendance' : 'Update Attendance',
                          style: const TextStyle(
                            fontSize: 19,
                            fontWeight: FontWeight.w800,
                            color: AppColors.text,
                          ),
                        ),
                      ),
                      IconButton(
                        onPressed: () => Navigator.pop(ctx),
                        icon: const Icon(Icons.close),
                      ),
                    ],
                  ),
                  const SizedBox(height: 10),
                  DropdownButtonFormField<int>(
                    initialValue: _members.any((m) => m['id'] == memberId) ? memberId : null,
                    decoration: const InputDecoration(labelText: 'Member'),
                    items: _members.map((m) {
                      return DropdownMenuItem<int>(
                        value: m['id'] as int,
                        child: Text((m['username'] ?? 'Member').toString()),
                      );
                    }).toList(),
                    onChanged: existing != null
                        ? null
                        : (val) => setSheetState(() => memberId = val),
                  ),
                  const SizedBox(height: 12),
                  Row(
                    children: [
                      Expanded(
                        child: TextField(
                          controller: checkInCtrl,
                          decoration: const InputDecoration(
                            labelText: 'Check-In (HH:MM)',
                          ),
                        ),
                      ),
                      const SizedBox(width: 10),
                      Expanded(
                        child: TextField(
                          controller: checkOutCtrl,
                          decoration: const InputDecoration(
                            labelText: 'Check-Out (HH:MM)',
                          ),
                        ),
                      ),
                    ],
                  ),
                  const SizedBox(height: 12),
                  Wrap(
                    spacing: 8,
                    children: ['present', 'absent'].map((s) {
                      return ChoiceChip(
                        label: Text(titleCase(s)),
                        selected: status == s,
                        onSelected: (_) => setSheetState(() => status = s),
                        selectedColor: AppColors.primaryLight,
                        showCheckmark: false,
                      );
                    }).toList(),
                  ),
                  if (modalError != null) ...[
                    const SizedBox(height: 12),
                    StatusBanner(message: modalError!, isError: true),
                  ],
                  const SizedBox(height: 16),
                  ElevatedButton(
                    onPressed: saving
                        ? null
                        : () async {
                            if (memberId == null) {
                              setSheetState(() => modalError = 'Select a member.');
                              return;
                            }
                            setSheetState(() {
                              saving = true;
                              modalError = null;
                            });
                            try {
                              final payload = <String, dynamic>{
                                'member': memberId,
                                'check_in': checkInCtrl.text.trim(),
                                'status': status,
                              };
                              if (checkOutCtrl.text.trim().isNotEmpty) {
                                payload['check_out'] = checkOutCtrl.text.trim();
                              }
                              if (existing != null) {
                                await ApiClient.instance.dio.patch(
                                  'attendance/${existing['id']}/',
                                  data: payload,
                                );
                              } else {
                                await ApiClient.instance.dio.post(
                                  'attendance/',
                                  data: payload,
                                );
                              }
                              if (!ctx.mounted) return;
                              Navigator.pop(ctx);
                              if (!mounted) return;
                              setState(() {
                                _message = existing == null
                                    ? 'Attendance recorded!'
                                    : 'Attendance updated!';
                              });
                              await _loadData();
                            } catch (e) {
                              setSheetState(() {
                                saving = false;
                                modalError = errorText(
                                  e,
                                  'Could not save attendance record.',
                                );
                              });
                            }
                          },
                    child: saving
                        ? const SizedBox(
                            height: 20,
                            width: 20,
                            child: CircularProgressIndicator(
                              strokeWidth: 2,
                              color: Colors.white,
                            ),
                          )
                        : Text(existing == null ? 'Save Attendance' : 'Update Log'),
                  ),
                ],
              ),
            );
          },
        );
      },
    );

    checkInCtrl.dispose();
    checkOutCtrl.dispose();
  }

  Future<void> _quickCheckOut(Map<String, dynamic> record) async {
    try {
      await ApiClient.instance.dio.patch(
        'attendance/${record['id']}/',
        data: {'check_out': _nowHHMM()},
      );
      if (!mounted) return;
      setState(() => _message = 'Recorded check-out for ${record['member_name']}.');
      await _loadData();
    } catch (e) {
      if (!mounted) return;
      setState(() => _error = errorText(e, 'Check-out failed.'));
    }
  }

  Future<void> _deleteRecord(Map<String, dynamic> record) async {
    try {
      await ApiClient.instance.dio.delete('attendance/${record['id']}/');
      if (!mounted) return;
      setState(() => _message = 'Attendance log deleted.');
      await _loadData();
    } catch (e) {
      if (!mounted) return;
      setState(() => _error = errorText(e, 'Could not delete record.'));
    }
  }

  @override
  Widget build(BuildContext context) {
    final q = _search.trim().toLowerCase();
    final filtered = _records.where((r) {
      if (q.isEmpty) return true;
      final hay = '${r['member_name']} ${r['date']} ${r['status']}'.toLowerCase();
      return hay.contains(q);
    }).toList();

    return RefreshIndicator(
      onRefresh: _loadData,
      child: ListView(
        padding: const EdgeInsets.all(18),
        children: [
          SectionHeader(
            eyebrow: 'SESSION LOGS',
            title: 'Attendance',
            subtitle: 'Record member check-ins, check-outs, or open QR kiosk',
            trailing: Wrap(
              spacing: 8,
              children: [
                OutlinedButton.icon(
                  onPressed: () async {
                    await Navigator.of(context).push(
                      MaterialPageRoute(
                        builder: (_) => const QrKioskScannerScreen(),
                      ),
                    );
                    if (mounted) _loadData();
                  },
                  icon: const Icon(Icons.qr_code_scanner, size: 18),
                  label: const Text('QR Kiosk'),
                ),
                ElevatedButton.icon(
                  onPressed: () => _openMarkSheet(),
                  icon: const Icon(Icons.add, size: 18),
                  label: const Text('Mark'),
                  style: ElevatedButton.styleFrom(
                    padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 10),
                    minimumSize: Size.zero,
                  ),
                ),
              ],
            ),
          ),
          if (_message != null) ...[
            const SizedBox(height: 12),
            StatusBanner(message: _message!),
          ],
          if (_error != null) ...[
            const SizedBox(height: 12),
            StatusBanner(message: _error!, isError: true),
          ],
          const SizedBox(height: 12),
          TextField(
            decoration: const InputDecoration(
              hintText: 'Search by member name, date, or status...',
              prefixIcon: Icon(Icons.search),
            ),
            onChanged: (v) => setState(() => _search = v),
          ),
          const SizedBox(height: 14),
          if (_loading)
            const Padding(
              padding: EdgeInsets.symmetric(vertical: 48),
              child: Center(child: CircularProgressIndicator()),
            )
          else if (filtered.isEmpty)
            const EmptyCard(
              icon: Icons.event_note_outlined,
              title: 'No Attendance Logs',
              description: 'Tap Mark above to log a member session.',
            )
          else
            ...filtered.map((rec) {
              final hasOut = (rec['check_out'] ?? '').toString().isNotEmpty;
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
                                (rec['member_name'] ?? 'Member #${rec['member']}')
                                    .toString(),
                                style: const TextStyle(
                                  fontWeight: FontWeight.w800,
                                  fontSize: 15,
                                ),
                              ),
                            ),
                            AppBadge(
                              label: titleCase(rec['status']?.toString()),
                              tone: AppBadge.toneForStatus(rec['status']?.toString()),
                            ),
                          ],
                        ),
                        const SizedBox(height: 4),
                        Text(
                          '${formatDate(rec['date']?.toString())} · In ${rec['check_in'] ?? '—'} · Out ${rec['check_out'] ?? '—'}',
                          style: const TextStyle(
                            fontSize: 12.5,
                            color: AppColors.textMuted,
                          ),
                        ),
                        const SizedBox(height: 6),
                        Row(
                          mainAxisAlignment: MainAxisAlignment.end,
                          children: [
                            if (rec['status'] == 'present' && !hasOut)
                              TextButton.icon(
                                onPressed: () => _quickCheckOut(rec),
                                icon: const Icon(Icons.logout, size: 17),
                                label: const Text('Check Out'),
                              ),
                            TextButton.icon(
                              onPressed: () => _openMarkSheet(existing: rec),
                              icon: const Icon(Icons.edit_outlined, size: 17),
                              label: const Text('Edit'),
                            ),
                            TextButton.icon(
                              onPressed: () => _deleteRecord(rec),
                              icon: const Icon(
                                Icons.delete_outline,
                                size: 17,
                                color: AppColors.rose,
                              ),
                              label: const Text(
                                'Delete',
                                style: TextStyle(color: AppColors.rose),
                              ),
                            ),
                          ],
                        ),
                      ],
                    ),
                  ),
                ),
              );
            }),
        ],
      ),
    );
  }
}

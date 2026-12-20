import 'package:flutter/material.dart';

import '../../core/theme.dart';
import '../../services/api_client.dart';
import '../../utils/formatters.dart';
import '../../widgets/common.dart';

class AdminEnrollmentsScreen extends StatefulWidget {
  const AdminEnrollmentsScreen({super.key});

  @override
  State<AdminEnrollmentsScreen> createState() => _AdminEnrollmentsScreenState();
}

class _AdminEnrollmentsScreenState extends State<AdminEnrollmentsScreen> {
  static const List<String> _filters = [
    'all',
    'active',
    'frozen',
    'pending_payment',
    'expired',
    'cancelled',
  ];

  bool _loading = true;
  String _filter = 'all';
  String? _error;
  String? _message;
  List<Map<String, dynamic>> _enrollments = [];
  List<Map<String, dynamic>> _members = [];
  List<Map<String, dynamic>> _plans = [];

  @override
  void initState() {
    super.initState();
    _loadData();
  }

  Future<void> _loadData() async {
    setState(() {
      _error = null;
      if (_enrollments.isEmpty) _loading = true;
    });
    try {
      final results = await Future.wait([
        ApiClient.instance.fetchAll('enrollments/'),
        ApiClient.instance.fetchAll('members/'),
        ApiClient.instance.fetchAll('plans/'),
      ]);
      if (!mounted) return;
      setState(() {
        _enrollments = results[0];
        _members = results[1];
        _plans = results[2];
        _loading = false;
      });
    } catch (e) {
      if (!mounted) return;
      setState(() {
        _error = errorText(e, 'Enrollments could not be loaded.');
        _loading = false;
      });
    }
  }

  Future<void> _openCreateSheet() async {
    if (_members.isEmpty || _plans.isEmpty) {
      setState(() => _error = 'Members and Plans are required before enrolling.');
      return;
    }

    int? memberId = _members.first['id'] as int?;
    int? planId = _plans.first['id'] as int?;
    final dateCtrl = TextEditingController(
      text: DateTime.now().toIso8601String().split('T').first,
    );
    final discCtrl = TextEditingController(text: '0');
    final gstCtrl = TextEditingController(text: '18');
    var status = 'pending_payment';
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
                      const Expanded(
                        child: Text(
                          'New Member Enrollment',
                          style: TextStyle(fontSize: 19, fontWeight: FontWeight.w800),
                        ),
                      ),
                      IconButton(
                        onPressed: () => Navigator.pop(ctx),
                        icon: const Icon(Icons.close),
                      ),
                    ],
                  ),
                  DropdownButtonFormField<int>(
                    initialValue: memberId,
                    decoration: const InputDecoration(labelText: 'Member'),
                    items: _members
                        .map(
                          (m) => DropdownMenuItem<int>(
                            value: m['id'] as int,
                            child: Text((m['username'] ?? '').toString()),
                          ),
                        )
                        .toList(),
                    onChanged: (v) => setSheetState(() => memberId = v),
                  ),
                  const SizedBox(height: 10),
                  DropdownButtonFormField<int>(
                    initialValue: planId,
                    decoration: const InputDecoration(labelText: 'Plan'),
                    items: _plans
                        .map(
                          (p) => DropdownMenuItem<int>(
                            value: p['id'] as int,
                            child: Text(
                              '${p['name']} (${formatCurrency(p['price'])})',
                            ),
                          ),
                        )
                        .toList(),
                    onChanged: (v) => setSheetState(() => planId = v),
                  ),
                  const SizedBox(height: 10),
                  Row(
                    children: [
                      Expanded(
                        child: TextField(
                          controller: dateCtrl,
                          decoration: const InputDecoration(labelText: 'Start Date'),
                        ),
                      ),
                      const SizedBox(width: 8),
                      Expanded(
                        child: TextField(
                          controller: discCtrl,
                          keyboardType: const TextInputType.numberWithOptions(decimal: true),
                          decoration: const InputDecoration(labelText: 'Discount (INR)'),
                        ),
                      ),
                      const SizedBox(width: 8),
                      Expanded(
                        child: TextField(
                          controller: gstCtrl,
                          keyboardType: const TextInputType.numberWithOptions(decimal: true),
                          decoration: const InputDecoration(labelText: 'GST %'),
                        ),
                      ),
                    ],
                  ),
                  const SizedBox(height: 10),
                  Wrap(
                    spacing: 6,
                    children: ['pending_payment', 'active'].map((s) {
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
                    const SizedBox(height: 10),
                    StatusBanner(message: modalError!, isError: true),
                  ],
                  const SizedBox(height: 14),
                  ElevatedButton(
                    onPressed: saving
                        ? null
                        : () async {
                            setSheetState(() {
                              saving = true;
                              modalError = null;
                            });
                            try {
                              await ApiClient.instance.dio.post(
                                'enrollments/',
                                data: {
                                  'member': memberId,
                                  'plan': planId,
                                  'start_date': dateCtrl.text.trim(),
                                  'discount_amount':
                                      (double.tryParse(discCtrl.text.trim()) ?? 0)
                                          .toStringAsFixed(2),
                                  'gst_rate':
                                      (double.tryParse(gstCtrl.text.trim()) ?? 18)
                                          .toStringAsFixed(2),
                                  'status': status,
                                },
                              );
                              if (!ctx.mounted) return;
                              Navigator.pop(ctx);
                              if (!mounted) return;
                              setState(() => _message = 'Enrollment created!');
                              await _loadData();
                            } catch (e) {
                              setSheetState(() {
                                saving = false;
                                modalError = errorText(e, 'Could not create enrollment.');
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
                        : const Text('Create Enrollment'),
                  ),
                ],
              ),
            );
          },
        );
      },
    );

    dateCtrl.dispose();
    discCtrl.dispose();
    gstCtrl.dispose();
  }

  Future<void> _openFreezeSheet(Map<String, dynamic> enr) async {
    final fromCtrl = TextEditingController(
      text: DateTime.now().toIso8601String().split('T').first,
    );
    final untilCtrl = TextEditingController();
    final reasonCtrl = TextEditingController();
    var openEnded = false;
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
                          'Freeze ${enr['member_name']}',
                          style: const TextStyle(fontSize: 18, fontWeight: FontWeight.w800),
                        ),
                      ),
                      IconButton(
                        onPressed: () => Navigator.pop(ctx),
                        icon: const Icon(Icons.close),
                      ),
                    ],
                  ),
                  TextField(
                    controller: fromCtrl,
                    decoration: const InputDecoration(labelText: 'Freeze Start (YYYY-MM-DD)'),
                  ),
                  const SizedBox(height: 8),
                  SwitchListTile.adaptive(
                    contentPadding: EdgeInsets.zero,
                    title: const Text('Open-ended freeze'),
                    subtitle: const Text('Blocks QR check-in until manually resumed'),
                    value: openEnded,
                    onChanged: (v) => setSheetState(() => openEnded = v),
                  ),
                  if (!openEnded) ...[
                    TextField(
                      controller: untilCtrl,
                      decoration: const InputDecoration(
                        labelText: 'Freeze Until (YYYY-MM-DD) *',
                        hintText: 'e.g. 2026-12-30',
                      ),
                    ),
                    const SizedBox(height: 8),
                  ],
                  TextField(
                    controller: reasonCtrl,
                    decoration: const InputDecoration(labelText: 'Reason (optional)'),
                  ),
                  if (modalError != null) ...[
                    const SizedBox(height: 8),
                    StatusBanner(message: modalError!, isError: true),
                  ],
                  const SizedBox(height: 14),
                  ElevatedButton(
                    onPressed: saving
                        ? null
                        : () async {
                            if (!openEnded && untilCtrl.text.trim().isEmpty) {
                              setSheetState(() => modalError = 'Provide end date or select open-ended.');
                              return;
                            }
                            setSheetState(() {
                              saving = true;
                              modalError = null;
                            });
                            try {
                              await ApiClient.instance.dio.post(
                                'enrollments/${enr['id']}/freeze/',
                                data: {
                                  'frozen_from': fromCtrl.text.trim(),
                                  'frozen_until': openEnded ? null : untilCtrl.text.trim(),
                                  'reason': reasonCtrl.text.trim(),
                                },
                              );
                              if (!ctx.mounted) return;
                              Navigator.pop(ctx);
                              if (!mounted) return;
                              setState(() => _message = 'Froze ${enr['member_name']}!');
                              await _loadData();
                            } catch (e) {
                              setSheetState(() {
                                saving = false;
                                modalError = errorText(e, 'Freeze failed.');
                              });
                            }
                          },
                    child: Text(saving ? 'Freezing...' : 'Confirm Freeze'),
                  ),
                ],
              ),
            );
          },
        );
      },
    );

    fromCtrl.dispose();
    untilCtrl.dispose();
    reasonCtrl.dispose();
  }

  Future<void> _unfreeze(Map<String, dynamic> enr) async {
    try {
      await ApiClient.instance.dio.post('enrollments/${enr['id']}/unfreeze/');
      if (!mounted) return;
      setState(() => _message = 'Resumed ${enr['member_name']}!');
      await _loadData();
    } catch (e) {
      if (!mounted) return;
      setState(() => _error = errorText(e, 'Unfreeze failed.'));
    }
  }

  Future<void> _renew(Map<String, dynamic> enr) async {
    try {
      await ApiClient.instance.dio.post('enrollments/${enr['id']}/renew/');
      if (!mounted) return;
      setState(() => _message = 'Renewed ${enr['member_name']}!');
      await _loadData();
    } catch (e) {
      if (!mounted) return;
      setState(() => _error = errorText(e, 'Renewal failed.'));
    }
  }

  Future<void> _updateStatus(Map<String, dynamic> enr, String nextStatus) async {
    try {
      await ApiClient.instance.dio.patch(
        'enrollments/${enr['id']}/',
        data: {'status': nextStatus},
      );
      if (!mounted) return;
      setState(
        () => _message =
            'Updated ${enr['member_name']} status to ${titleCase(nextStatus)}.',
      );
      await _loadData();
    } catch (e) {
      if (!mounted) return;
      setState(() => _error = errorText(e, 'Could not update status.'));
    }
  }

  @override
  Widget build(BuildContext context) {
    final visible = _filter == 'all'
        ? _enrollments
        : _enrollments.where((e) => e['status'] == _filter).toList();

    return RefreshIndicator(
      onRefresh: _loadData,
      child: ListView(
        padding: const EdgeInsets.all(18),
        children: [
          SectionHeader(
            eyebrow: 'SUBSCRIPTIONS',
            title: 'Enrollments',
            subtitle: 'GST billing, status management & 1-tap renewals',
            trailing: ElevatedButton.icon(
              onPressed: _openCreateSheet,
              icon: const Icon(Icons.add, size: 18),
              label: const Text('Enroll'),
              style: ElevatedButton.styleFrom(
                padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 10),
                minimumSize: Size.zero,
              ),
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
          SizedBox(
            height: 38,
            child: ListView.separated(
              scrollDirection: Axis.horizontal,
              itemCount: _filters.length,
              separatorBuilder: (_, _) => const SizedBox(width: 8),
              itemBuilder: (context, idx) {
                final f = _filters[idx];
                return ChoiceChip(
                  label: Text(titleCase(f)),
                  selected: _filter == f,
                  onSelected: (_) => setState(() => _filter = f),
                  selectedColor: AppColors.primaryLight,
                  showCheckmark: false,
                );
              },
            ),
          ),
          const SizedBox(height: 14),
          if (_loading)
            const Padding(
              padding: EdgeInsets.symmetric(vertical: 48),
              child: Center(child: CircularProgressIndicator()),
            )
          else if (visible.isEmpty)
            const EmptyCard(
              icon: Icons.card_membership_outlined,
              title: 'No Enrollments Matching Filter',
              description: 'Create an enrollment or switch filter pills above.',
            )
          else
            ...visible.map((e) {
              return Padding(
                padding: const EdgeInsets.only(bottom: 12),
                child: Card(
                  child: Padding(
                    padding: const EdgeInsets.all(15),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Row(
                          children: [
                            Expanded(
                              child: Text(
                                '${e['member_name'] ?? 'Member'} · ${e['plan_name'] ?? 'Plan'}',
                                style: const TextStyle(
                                  fontWeight: FontWeight.w800,
                                  fontSize: 15,
                                ),
                              ),
                            ),
                            AppBadge(
                              label: titleCase(e['status']?.toString()),
                              tone: AppBadge.toneForStatus(e['status']?.toString()),
                            ),
                          ],
                        ),
                        const SizedBox(height: 4),
                        Text(
                          '${formatDate(e['start_date']?.toString())} – ${formatDate(e['end_date']?.toString())}',
                          style: const TextStyle(
                            fontSize: 12.5,
                            color: AppColors.textMuted,
                          ),
                        ),
                        const SizedBox(height: 8),
                        Wrap(
                          spacing: 6,
                          runSpacing: 6,
                          children: [
                            AppBadge(
                              label: 'Total ${formatCurrency(e['total_amount'] ?? 0)}',
                              tone: BadgeTone.slate,
                            ),
                            AppBadge(
                              label: 'Paid ${formatCurrency(e['paid_amount'] ?? 0)}',
                              tone: BadgeTone.green,
                            ),
                            if (asDouble(e['due_amount']) > 0)
                              AppBadge(
                                label: 'Due ${formatCurrency(e['due_amount'])}',
                                tone: BadgeTone.amber,
                              ),
                          ],
                        ),
                        const SizedBox(height: 8),
                        if (e['status'] == 'frozen') ...[
                          Text(
                            e['frozen_until'] != null
                                ? 'Frozen until ${formatDate(e['frozen_until']?.toString())}'
                                : 'Frozen (open-ended)',
                            style: const TextStyle(
                              fontSize: 12,
                              fontWeight: FontWeight.w700,
                              color: AppColors.sky,
                            ),
                          ),
                          const SizedBox(height: 6),
                        ],
                        Wrap(
                          spacing: 8,
                          children: [
                            if (e['status'] == 'active')
                              TextButton.icon(
                                onPressed: () => _openFreezeSheet(e),
                                icon: const Icon(Icons.pause_circle_outline, size: 17, color: AppColors.sky),
                                label: const Text('Freeze', style: TextStyle(color: AppColors.sky)),
                              ),
                            if (e['status'] == 'frozen')
                              TextButton.icon(
                                onPressed: () => _unfreeze(e),
                                icon: const Icon(Icons.play_circle_outline, size: 17, color: AppColors.primaryDark),
                                label: const Text('Resume'),
                              ),
                            TextButton.icon(
                              onPressed: () => _renew(e),
                              icon: const Icon(Icons.autorenew, size: 17),
                              label: const Text('Renew'),
                            ),
                            if (e['status'] != 'active' && e['status'] != 'frozen')
                              TextButton.icon(
                                onPressed: () => _updateStatus(e, 'active'),
                                icon: const Icon(Icons.check_circle_outline, size: 17),
                                label: const Text('Activate'),
                              ),
                            if (e['status'] != 'cancelled')
                              TextButton.icon(
                                onPressed: () => _updateStatus(e, 'cancelled'),
                                icon: const Icon(
                                  Icons.cancel_outlined,
                                  size: 17,
                                  color: AppColors.rose,
                                ),
                                label: const Text(
                                  'Cancel',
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

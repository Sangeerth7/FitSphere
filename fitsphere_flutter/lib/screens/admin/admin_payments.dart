import 'package:flutter/material.dart';

import '../../core/theme.dart';
import '../../services/api_client.dart';
import '../../utils/formatters.dart';
import '../../widgets/common.dart';

class AdminPaymentsScreen extends StatefulWidget {
  const AdminPaymentsScreen({super.key});

  @override
  State<AdminPaymentsScreen> createState() => _AdminPaymentsScreenState();
}

class _AdminPaymentsScreenState extends State<AdminPaymentsScreen> {
  static const List<String> _filters = ['all', 'pending', 'paid', 'failed'];
  static const List<String> _methods = ['upi', 'card', 'cash'];

  bool _loading = true;
  String _filter = 'all';
  String? _error;
  String? _message;
  List<Map<String, dynamic>> _payments = [];
  List<Map<String, dynamic>> _enrollments = [];

  @override
  void initState() {
    super.initState();
    _loadData();
  }

  Future<void> _loadData() async {
    setState(() {
      _error = null;
      if (_payments.isEmpty) _loading = true;
    });
    try {
      final results = await Future.wait([
        ApiClient.instance.fetchAll('payments/'),
        ApiClient.instance.fetchAll('enrollments/'),
      ]);
      if (!mounted) return;
      setState(() {
        _payments = results[0];
        _enrollments = results[1];
        _loading = false;
      });
    } catch (e) {
      if (!mounted) return;
      setState(() {
        _error = errorText(e, 'Payments could not be loaded.');
        _loading = false;
      });
    }
  }

  Future<void> _openRecordSheet() async {
    if (_enrollments.isEmpty) {
      setState(() => _error = 'Create an enrollment before recording a payment.');
      return;
    }

    var enrollmentId = _enrollments.first['id'] as int;
    final initialDue = _enrollments.first['due_amount'] ?? _enrollments.first['total_amount'] ?? '';
    final amountCtrl = TextEditingController(text: initialDue.toString());
    final notesCtrl = TextEditingController();
    var method = 'upi';
    var status = 'paid';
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
                          'Record Gym Payment',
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
                    initialValue: enrollmentId,
                    decoration: const InputDecoration(labelText: 'Enrollment'),
                    items: _enrollments.map((e) {
                      return DropdownMenuItem<int>(
                        value: e['id'] as int,
                        child: Text(
                          '${e['member_name']} · ${e['plan_name']} (Due ${formatCurrency(e['due_amount'] ?? 0)})',
                        ),
                      );
                    }).toList(),
                    onChanged: (v) {
                      if (v == null) return;
                      setSheetState(() {
                        enrollmentId = v;
                        final match = _enrollments.firstWhere((e) => e['id'] == v);
                        amountCtrl.text =
                            (match['due_amount'] ?? match['total_amount'] ?? '')
                                .toString();
                      });
                    },
                  ),
                  const SizedBox(height: 10),
                  TextField(
                    controller: amountCtrl,
                    keyboardType: const TextInputType.numberWithOptions(decimal: true),
                    decoration: const InputDecoration(
                      labelText: 'Amount (INR)',
                      prefixIcon: Icon(Icons.currency_rupee),
                    ),
                  ),
                  const SizedBox(height: 10),
                  Wrap(
                    spacing: 8,
                    children: _methods.map((m) {
                      return ChoiceChip(
                        label: Text(m.toUpperCase()),
                        selected: method == m,
                        onSelected: (_) => setSheetState(() => method = m),
                        selectedColor: AppColors.primaryLight,
                        showCheckmark: false,
                      );
                    }).toList(),
                  ),
                  const SizedBox(height: 8),
                  Wrap(
                    spacing: 8,
                    children: ['paid', 'pending'].map((s) {
                      return ChoiceChip(
                        label: Text(titleCase(s)),
                        selected: status == s,
                        onSelected: (_) => setSheetState(() => status = s),
                        selectedColor: AppColors.primaryLight,
                        showCheckmark: false,
                      );
                    }).toList(),
                  ),
                  const SizedBox(height: 10),
                  TextField(
                    controller: notesCtrl,
                    decoration: const InputDecoration(labelText: 'Notes (optional)'),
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
                              final payload = <String, dynamic>{
                                'enrollment': enrollmentId,
                                'payment_method': method,
                                'status': status,
                                'notes': notesCtrl.text.trim(),
                              };
                              final amt = double.tryParse(amountCtrl.text.trim());
                              if (amt != null && amt > 0) {
                                payload['amount'] = amt.toStringAsFixed(2);
                              }
                              await ApiClient.instance.dio.post(
                                'payments/',
                                data: payload,
                              );
                              if (!ctx.mounted) return;
                              Navigator.pop(ctx);
                              if (!mounted) return;
                              setState(() => _message = 'Payment recorded!');
                              await _loadData();
                            } catch (e) {
                              setSheetState(() {
                                saving = false;
                                modalError = errorText(e, 'Could not record payment.');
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
                        : const Text('Save Payment'),
                  ),
                ],
              ),
            );
          },
        );
      },
    );

    amountCtrl.dispose();
    notesCtrl.dispose();
  }

  Future<void> _approvePayment(Map<String, dynamic> p) async {
    try {
      final res = await ApiClient.instance.dio.post('payments/${p['id']}/mark-paid/');
      if (!mounted) return;
      final approved = Map<String, dynamic>.from(res.data as Map);
      setState(() {
        _message =
            'Approved ${formatCurrency(approved['amount'])} (${approved['receipt_number'] ?? 'Paid'}).';
      });
      await _loadData();
    } catch (e) {
      if (!mounted) return;
      setState(() => _error = errorText(e, 'Could not approve payment.'));
    }
  }

  Future<void> _openReceipt(Map<String, dynamic> p) async {
    try {
      final res = await ApiClient.instance.dio.get('payments/${p['id']}/receipt/');
      if (!mounted) return;
      final rec = Map<String, dynamic>.from(res.data as Map);
      await showDialog<void>(
        context: context,
        builder: (ctx) => AlertDialog(
          title: Text(rec['receipt_number']?.toString() ?? 'Receipt'),
          content: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              if (rec['transaction_id'] != null)
                Text(
                  'Txn: ${rec['transaction_id']}',
                  style: const TextStyle(fontSize: 12, color: AppColors.textMuted),
                ),
              const SizedBox(height: 8),
              Text('Plan: ${rec['plan'] ?? 'Membership'} (${titleCase(rec['plan_tier']?.toString())})'),
              Text('Subtotal: ${formatCurrency(rec['subtotal_amount'])}'),
              Text('Discount: -${formatCurrency(rec['discount_amount'])}'),
              Text('GST (${rec['gst_rate'] ?? 18}%): +${formatCurrency(rec['gst_amount'])}'),
              const Divider(),
              Text(
                'Paid: ${formatCurrency(rec['amount_paid'])}',
                style: const TextStyle(fontWeight: FontWeight.w800),
              ),
              Text(
                'Due Remaining: ${formatCurrency(rec['due_remaining'])}',
                style: const TextStyle(color: AppColors.amber, fontWeight: FontWeight.w700),
              ),
            ],
          ),
          actions: [
            TextButton(
              onPressed: () => Navigator.pop(ctx),
              child: const Text('Close'),
            ),
          ],
        ),
      );
    } catch (e) {
      if (!mounted) return;
      setState(() => _error = errorText(e, 'Could not load receipt.'));
    }
  }

  Future<void> _deletePayment(Map<String, dynamic> p) async {
    try {
      await ApiClient.instance.dio.delete('payments/${p['id']}/');
      if (!mounted) return;
      setState(() => _message = 'Payment record deleted.');
      await _loadData();
    } catch (e) {
      if (!mounted) return;
      setState(() => _error = errorText(e, 'Could not delete payment.'));
    }
  }

  @override
  Widget build(BuildContext context) {
    final paidSum = _payments
        .where((p) => p['status'] == 'paid')
        .fold<double>(0, (s, p) => s + asDouble(p['amount']));
    final pendingSum = _payments
        .where((p) => p['status'] == 'pending')
        .fold<double>(0, (s, p) => s + asDouble(p['amount']));
    final visible = _filter == 'all'
        ? _payments
        : _payments.where((p) => p['status'] == _filter).toList();

    return RefreshIndicator(
      onRefresh: _loadData,
      child: ListView(
        padding: const EdgeInsets.all(18),
        children: [
          SectionHeader(
            eyebrow: 'REVENUE & APPROVALS',
            title: 'Payments',
            subtitle: 'Approve pending member payments, record cash/UPI & receipts',
            trailing: ElevatedButton.icon(
              onPressed: _openRecordSheet,
              icon: const Icon(Icons.add, size: 18),
              label: const Text('Record'),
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
          const SizedBox(height: 14),
          Row(
            children: [
              Expanded(
                child: StatCard(
                  icon: Icons.payments_outlined,
                  label: 'Collected',
                  value: formatCurrency(paidSum),
                  color: AppColors.primaryDark,
                  bg: AppColors.primaryLight,
                ),
              ),
              const SizedBox(width: 10),
              Expanded(
                child: StatCard(
                  icon: Icons.pending_actions_outlined,
                  label: 'Pending',
                  value: formatCurrency(pendingSum),
                  color: AppColors.amber,
                  bg: AppColors.amberBg,
                ),
              ),
            ],
          ),
          const SizedBox(height: 14),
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
              icon: Icons.receipt_long_outlined,
              title: 'No Payments Matching Filter',
              description: 'Tap Record above to log a manual or partial payment.',
            )
          else
            ...visible.map((p) {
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
                                (p['member_name'] ?? 'Enrollment #${p['enrollment']}')
                                    .toString(),
                                style: const TextStyle(
                                  fontWeight: FontWeight.w800,
                                  fontSize: 15,
                                ),
                              ),
                            ),
                            AppBadge(
                              label: titleCase(p['status']?.toString()),
                              tone: AppBadge.toneForStatus(p['status']?.toString()),
                            ),
                          ],
                        ),
                        const SizedBox(height: 4),
                        Text(
                          '${p['plan_name'] ?? 'Membership'} · ${titleCase(p['payment_method']?.toString())} · ${formatDate((p['payment_date'] ?? p['created_at'])?.toString())}',
                          style: const TextStyle(
                            fontSize: 12.5,
                            color: AppColors.textMuted,
                          ),
                        ),
                        const SizedBox(height: 8),
                        Row(
                          children: [
                            Text(
                              formatCurrency(p['amount'] ?? 0),
                              style: const TextStyle(
                                fontSize: 17,
                                fontWeight: FontWeight.w800,
                                color: AppColors.primaryDark,
                              ),
                            ),
                            if (asDouble(p['enrollment_due']) > 0) ...[
                              const SizedBox(width: 10),
                              AppBadge(
                                label: 'Due ${formatCurrency(p['enrollment_due'])}',
                                tone: BadgeTone.amber,
                              ),
                            ],
                          ],
                        ),
                        const SizedBox(height: 8),
                        Wrap(
                          spacing: 6,
                          children: [
                            if (p['status'] == 'pending')
                              ElevatedButton.icon(
                                onPressed: () => _approvePayment(p),
                                icon: const Icon(Icons.check, size: 16),
                                label: const Text('Mark Paid'),
                                style: ElevatedButton.styleFrom(
                                  padding: const EdgeInsets.symmetric(
                                    horizontal: 12,
                                    vertical: 8,
                                  ),
                                  minimumSize: Size.zero,
                                ),
                              ),
                            TextButton.icon(
                              onPressed: () => _openReceipt(p),
                              icon: const Icon(Icons.receipt_long_outlined, size: 17),
                              label: const Text('Receipt'),
                            ),
                            TextButton.icon(
                              onPressed: () => _deletePayment(p),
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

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
  static const List<String> _expenseCats = ['rent', 'salaries', 'equipment', 'utilities', 'maintenance', 'other'];

  bool _loading = true;
  String _section = 'payments';
  String _filter = 'all';
  String? _error;
  String? _message;
  List<Map<String, dynamic>> _payments = [];
  List<Map<String, dynamic>> _enrollments = [];
  List<Map<String, dynamic>> _dues = [];
  List<Map<String, dynamic>> _expenses = [];
  Map<String, dynamic>? _cashflow;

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
        ApiClient.instance.dio.get('payments/pending-dues/'),
        ApiClient.instance.fetchAll('expenses/'),
        ApiClient.instance.dio.get('expenses/income-vs-expense/?months=6'),
      ]);
      if (!mounted) return;
      final duesData = (results[2] as dynamic).data as Map<String, dynamic>? ?? {};
      final flowData = (results[4] as dynamic).data as Map<String, dynamic>? ?? {};
      setState(() {
        _payments = results[0] as List<Map<String, dynamic>>;
        _enrollments = results[1] as List<Map<String, dynamic>>;
        _dues = ((duesData['results'] as List?) ?? const [])
            .whereType<Map>()
            .map((e) => Map<String, dynamic>.from(e))
            .toList();
        _expenses = results[3] as List<Map<String, dynamic>>;
        _cashflow = flowData;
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

  Future<void> _openRecordSheet({int? preselectedEnrollmentId, String? prefillAmount}) async {
    if (_enrollments.isEmpty) {
      setState(() => _error = 'Create an enrollment before recording a payment.');
      return;
    }

    var enrollmentId = preselectedEnrollmentId ?? (_enrollments.first['id'] as int);
    final initialDue = prefillAmount ?? _enrollments.first['due_amount'] ?? _enrollments.first['total_amount'] ?? '';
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

  Future<void> _openExpenseSheet() async {
    final titleCtrl = TextEditingController();
    final amountCtrl = TextEditingController();
    final dateCtrl = TextEditingController(
      text: DateTime.now().toIso8601String().split('T').first,
    );
    final notesCtrl = TextEditingController();
    var category = 'rent';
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
            return SingleChildScrollView(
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
                  const Text('Log Gym Expense', style: TextStyle(fontSize: 18, fontWeight: FontWeight.w800)),
                  const SizedBox(height: 10),
                  TextField(controller: titleCtrl, decoration: const InputDecoration(labelText: 'Title *')),
                  const SizedBox(height: 10),
                  Row(
                    children: [
                      Expanded(
                        child: TextField(
                          controller: amountCtrl,
                          keyboardType: const TextInputType.numberWithOptions(decimal: true),
                          decoration: const InputDecoration(labelText: 'Amount (INR) *'),
                        ),
                      ),
                      const SizedBox(width: 8),
                      Expanded(
                        child: TextField(
                          controller: dateCtrl,
                          decoration: const InputDecoration(labelText: 'Date (YYYY-MM-DD)'),
                        ),
                      ),
                    ],
                  ),
                  const SizedBox(height: 10),
                  Wrap(
                    spacing: 6,
                    runSpacing: 6,
                    children: _expenseCats.map((c) {
                      return ChoiceChip(
                        label: Text(titleCase(c)),
                        selected: category == c,
                        onSelected: (_) => setSheetState(() => category = c),
                        selectedColor: AppColors.coralLight,
                        showCheckmark: false,
                      );
                    }).toList(),
                  ),
                  const SizedBox(height: 10),
                  TextField(controller: notesCtrl, decoration: const InputDecoration(labelText: 'Notes')),
                  if (modalError != null) ...[
                    const SizedBox(height: 8),
                    StatusBanner(message: modalError!, isError: true),
                  ],
                  const SizedBox(height: 14),
                  ElevatedButton(
                    onPressed: saving
                        ? null
                        : () async {
                            final amt = double.tryParse(amountCtrl.text.trim());
                            if (titleCtrl.text.trim().isEmpty || amt == null || amt <= 0) {
                              setSheetState(() => modalError = 'Enter title and valid amount.');
                              return;
                            }
                            setSheetState(() => saving = true);
                            try {
                              await ApiClient.instance.dio.post(
                                'expenses/',
                                data: {
                                  'title': titleCtrl.text.trim(),
                                  'category': category,
                                  'amount': amt.toStringAsFixed(2),
                                  'expense_date': dateCtrl.text.trim(),
                                  'notes': notesCtrl.text.trim(),
                                },
                              );
                              if (!ctx.mounted) return;
                              Navigator.pop(ctx);
                              if (!mounted) return;
                              setState(() => _message = 'Expense saved!');
                              await _loadData();
                            } catch (e) {
                              setSheetState(() {
                                saving = false;
                                modalError = errorText(e, 'Could not save expense.');
                              });
                            }
                          },
                    child: Text(saving ? 'Saving...' : 'Save Expense'),
                  ),
                ],
              ),
            );
          },
        );
      },
    );

    titleCtrl.dispose();
    amountCtrl.dispose();
    dateCtrl.dispose();
    notesCtrl.dispose();
  }

  Future<void> _deleteExpense(int id) async {
    try {
      await ApiClient.instance.dio.delete('expenses/$id/');
      if (!mounted) return;
      setState(() => _message = 'Expense deleted.');
      await _loadData();
    } catch (e) {
      if (!mounted) return;
      setState(() => _error = errorText(e, 'Could not delete expense.'));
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
              onPressed: () => _section == 'expenses' ? _openExpenseSheet() : _openRecordSheet(),
              icon: const Icon(Icons.add, size: 18),
              label: Text(_section == 'expenses' ? 'Expense' : 'Record'),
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
          if (_cashflow != null) ...[
            Card(
              child: Padding(
                padding: const EdgeInsets.all(14),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Row(
                      mainAxisAlignment: MainAxisAlignment.spaceBetween,
                      children: [
                        const Text(
                          '6M Income vs Expense',
                          style: TextStyle(fontWeight: FontWeight.w800, fontSize: 14.5),
                        ),
                        AppBadge(
                          label: 'Net ${formatCurrency(_cashflow!['net_profit'] ?? 0)}',
                          tone: BadgeTone.green,
                        ),
                      ],
                    ),
                    const SizedBox(height: 4),
                    Text(
                      'Income ${formatCurrency(_cashflow!['total_income'] ?? 0)} · Expense ${formatCurrency(_cashflow!['total_expense'] ?? 0)}',
                      style: const TextStyle(fontSize: 12, color: AppColors.textMuted),
                    ),
                    const SizedBox(height: 10),
                    Builder(
                      builder: (_) {
                        final series = ((_cashflow!['series'] as List?) ?? const [])
                            .whereType<Map>()
                            .map((e) => Map<String, dynamic>.from(e))
                            .toList();
                        var maxVal = 1.0;
                        for (final s in series) {
                          final inc = asDouble(s['income']);
                          final exp = asDouble(s['expense']);
                          if (inc > maxVal) maxVal = inc;
                          if (exp > maxVal) maxVal = exp;
                        }
                        return Row(
                          mainAxisAlignment: MainAxisAlignment.spaceAround,
                          crossAxisAlignment: CrossAxisAlignment.end,
                          children: series.map((s) {
                            final incH = (asDouble(s['income']) / maxVal * 64).clamp(4.0, 64.0);
                            final expH = (asDouble(s['expense']) / maxVal * 64).clamp(4.0, 64.0);
                            return Column(
                              children: [
                                Row(
                                  crossAxisAlignment: CrossAxisAlignment.end,
                                  children: [
                                    Container(
                                      width: 10,
                                      height: incH,
                                      decoration: BoxDecoration(
                                        color: AppColors.primary,
                                        borderRadius: BorderRadius.circular(3),
                                      ),
                                    ),
                                    const SizedBox(width: 3),
                                    Container(
                                      width: 10,
                                      height: expH,
                                      decoration: BoxDecoration(
                                        color: AppColors.coral,
                                        borderRadius: BorderRadius.circular(3),
                                      ),
                                    ),
                                  ],
                                ),
                                const SizedBox(height: 4),
                                Text(
                                  (s['month'] ?? '').toString().length >= 7
                                      ? s['month'].toString().substring(2)
                                      : '',
                                  style: const TextStyle(fontSize: 10.5, color: AppColors.textMuted),
                                ),
                              ],
                            );
                          }).toList(),
                        );
                      },
                    ),
                  ],
                ),
              ),
            ),
            const SizedBox(height: 12),
          ],
          Wrap(
            spacing: 8,
            children: [
              ChoiceChip(
                label: Text('Payments (${_payments.length})'),
                selected: _section == 'payments',
                onSelected: (_) => setState(() => _section = 'payments'),
                selectedColor: AppColors.primaryLight,
                showCheckmark: false,
              ),
              ChoiceChip(
                label: Text('Pending Dues (${_dues.length})'),
                selected: _section == 'dues',
                onSelected: (_) => setState(() => _section = 'dues'),
                selectedColor: AppColors.amberBg,
                showCheckmark: false,
              ),
              ChoiceChip(
                label: Text('Expenses (${_expenses.length})'),
                selected: _section == 'expenses',
                onSelected: (_) => setState(() => _section = 'expenses'),
                selectedColor: AppColors.coralLight,
                showCheckmark: false,
              ),
            ],
          ),
          const SizedBox(height: 12),
          if (_section == 'dues') ...[
            if (_dues.isEmpty)
              const EmptyCard(
                icon: Icons.check_circle_outline,
                title: 'No Pending Dues',
                description: 'All active and pending enrollments are settled.',
              )
            else
              ..._dues.map((d) {
                return Padding(
                  padding: const EdgeInsets.only(bottom: 10),
                  child: Card(
                    child: ListTile(
                      title: Text(
                        '${d['member_name']} · ${d['plan_name']}',
                        style: const TextStyle(fontWeight: FontWeight.w800),
                      ),
                      subtitle: Text(
                        'Paid ${formatCurrency(d['paid_amount'])} / ${formatCurrency(d['total_amount'])} · Due ${formatCurrency(d['due_amount'])}',
                      ),
                      trailing: ElevatedButton(
                        onPressed: () => _openRecordSheet(
                          preselectedEnrollmentId: d['enrollment_id'] as int,
                          prefillAmount: d['due_amount']?.toString(),
                        ),
                        child: const Text('Pay Due'),
                      ),
                    ),
                  ),
                );
              }),
          ] else if (_section == 'expenses') ...[
            if (_expenses.isEmpty)
              const EmptyCard(
                icon: Icons.account_balance_wallet_outlined,
                title: 'No Expenses Logged',
                description: 'Tap + Expense above to track rent, salaries, equipment & utilities.',
              )
            else
              ..._expenses.map((ex) {
                return Padding(
                  padding: const EdgeInsets.only(bottom: 10),
                  child: Card(
                    child: ListTile(
                      title: Text(
                        '${ex['title']} (${formatCurrency(ex['amount'])})',
                        style: const TextStyle(fontWeight: FontWeight.w700),
                      ),
                      subtitle: Text(
                        '${titleCase(ex['category']?.toString())} · ${formatDate(ex['expense_date']?.toString())}',
                      ),
                      trailing: IconButton(
                        icon: const Icon(Icons.delete_outline, color: AppColors.rose),
                        onPressed: () => _deleteExpense(ex['id'] as int),
                      ),
                    ),
                  ),
                );
              }),
          ] else ...[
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
        ],
      ),
    );
  }
}

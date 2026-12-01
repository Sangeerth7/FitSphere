import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';
import 'package:razorpay_flutter/razorpay_flutter.dart';

import '../../core/theme.dart';
import '../../services/api_client.dart';
import '../../utils/formatters.dart';
import '../../widgets/common.dart';

class MemberMembershipScreen extends StatefulWidget {
  const MemberMembershipScreen({super.key});

  @override
  State<MemberMembershipScreen> createState() => _MemberMembershipScreenState();
}

class _MemberMembershipScreenState extends State<MemberMembershipScreen> {
  static const List<String> _paymentMethods = ['upi', 'card', 'cash'];

  bool _loading = true;
  bool _renewing = false;
  bool _gatewayEnabled = false;
  int? _memberId;
  String? _error;
  String? _message;
  List<Map<String, dynamic>> _enrollments = [];
  List<Map<String, dynamic>> _payments = [];
  List<Map<String, dynamic>> _plans = [];
  Razorpay? _razorpay;

  @override
  void initState() {
    super.initState();
    if (!kIsWeb) {
      _razorpay = Razorpay()
        ..on(Razorpay.EVENT_PAYMENT_SUCCESS, _onRazorpaySuccess)
        ..on(Razorpay.EVENT_PAYMENT_ERROR, _onRazorpayError)
        ..on(Razorpay.EVENT_EXTERNAL_WALLET, (_) {});
    }
    _loadData();
  }

  @override
  void dispose() {
    _razorpay?.clear();
    super.dispose();
  }

  Future<void> _onRazorpaySuccess(PaymentSuccessResponse res) async {
    if (!mounted) return;
    setState(() {
      _error = null;
      _message = 'Verifying online payment...';
    });
    try {
      await ApiClient.instance.dio.post(
        'payments/verify-order/',
        data: {
          'razorpay_order_id': res.orderId ?? '',
          'razorpay_payment_id': res.paymentId ?? '',
          'razorpay_signature': res.signature ?? '',
        },
      );
      if (!mounted) return;
      setState(() {
        _message = 'Payment verified! Membership is now active & receipt issued.';
      });
      await _loadData();
    } catch (e) {
      if (!mounted) return;
      setState(() {
        _message = null;
        _error = errorText(e, 'Online payment verification failed.');
      });
    }
  }

  void _onRazorpayError(PaymentFailureResponse res) {
    if (!mounted) return;
    setState(() {
      _message = null;
      _error = res.message?.isNotEmpty == true
          ? 'Payment cancelled or failed: ${res.message}'
          : 'Online payment was cancelled.';
    });
  }

  Future<void> _startRazorpayCheckout({
    required int enrollmentId,
    double? amountInr,
  }) async {
    if (kIsWeb) {
      setState(
        () => _error =
            'Razorpay native checkout runs on Android/iOS. Use Web browser checkout on the web dashboard, or submit Cash/UPI for admin approval.',
      );
      return;
    }
    setState(() {
      _error = null;
      _message = null;
    });
    try {
      final payload = <String, dynamic>{'enrollment': enrollmentId};
      if (amountInr != null && amountInr > 0) {
        payload['amount'] = amountInr.toStringAsFixed(2);
      }
      final res = await ApiClient.instance.dio.post(
        'payments/create-order/',
        data: payload,
      );
      final order = Map<String, dynamic>.from(res.data as Map);
      final prefill = Map<String, dynamic>.from(
        (order['prefill'] as Map?) ?? const {},
      );
      _razorpay?.open({
        'key': order['key_id'],
        'order_id': order['order_id'],
        'amount': order['amount'],
        'currency': order['currency'] ?? 'INR',
        'name': 'FitSphere Gym',
        'description': (order['plan_name'] ?? 'Membership').toString(),
        'prefill': {
          'name': prefill['name'] ?? '',
          'email': prefill['email'] ?? '',
          'contact': prefill['contact'] ?? '',
        },
      });
    } catch (e) {
      if (!mounted) return;
      setState(() => _error = errorText(e, 'Could not launch online checkout.'));
    }
  }

  Future<void> _loadData() async {
    setState(() {
      _error = null;
      if (_enrollments.isEmpty && _payments.isEmpty && _plans.isEmpty) {
        _loading = true;
      }
    });

    try {
      final results = await Future.wait([
        ApiClient.instance.fetchAll('enrollments/'),
        ApiClient.instance.fetchAll('payments/'),
        ApiClient.instance.fetchAll('plans/'),
        ApiClient.instance.dio.get('me/'),
        ApiClient.instance.dio.get('payments/gateway-config/'),
      ]);
      if (!mounted) return;
      final meData = (results[3] as dynamic).data as Map<String, dynamic>? ?? {};
      final gwData = (results[4] as dynamic).data as Map<String, dynamic>? ?? {};
      final memberMap = meData['member'] as Map<String, dynamic>?;
      setState(() {
        _enrollments = results[0] as List<Map<String, dynamic>>;
        _payments = results[1] as List<Map<String, dynamic>>;
        _plans = (results[2] as List<Map<String, dynamic>>)
            .where((p) => p['active'] != false)
            .toList();
        _memberId = memberMap?['id'] is int ? memberMap!['id'] as int : _memberId;
        _gatewayEnabled = gwData['enabled'] == true;
        _loading = false;
      });
    } catch (e) {
      if (!mounted) return;
      setState(() {
        _error = errorText(e, 'Failed to load membership details.');
        _loading = false;
      });
    }
  }

  Map<String, dynamic>? get _currentEnrollment {
    if (_enrollments.isEmpty) return null;
    for (final e in _enrollments) {
      if (e['status'] == 'active') return e;
    }
    for (final e in _enrollments) {
      if (e['status'] == 'pending_payment') return e;
    }
    return _enrollments.first;
  }

  BadgeTone _tierTone(String? tier) {
    switch ((tier ?? '').toLowerCase()) {
      case 'platinum':
        return BadgeTone.violet;
      case 'gold':
        return BadgeTone.amber;
      default:
        return BadgeTone.slate;
    }
  }

  ({int totalDays, int remainingDays, double fraction})? _computeValidity(
    String? startRaw,
    String? endRaw,
  ) {
    if (startRaw == null || endRaw == null) return null;
    final start = DateTime.tryParse(startRaw.split('T').first);
    final end = DateTime.tryParse(endRaw.split('T').first);
    if (start == null || end == null) return null;
    final now = DateTime.now();
    final today = DateTime(now.year, now.month, now.day);
    final total = end.difference(start).inDays;
    final totalDays = total < 1 ? 1 : total;
    final rem = end.difference(today).inDays;
    final remainingDays = rem < 0 ? 0 : rem;
    final elapsed = today.difference(start).inDays.clamp(0, totalDays);
    final remainingFraction = (1.0 - (elapsed / totalDays)).clamp(0.06, 1.0);
    return (
      totalDays: totalDays,
      remainingDays: remainingDays,
      fraction: remainingFraction,
    );
  }

  Future<void> _handleRenew(Map<String, dynamic> enrollment) async {
    setState(() {
      _renewing = true;
      _error = null;
      _message = null;
    });
    try {
      final res = await ApiClient.instance.dio.post(
        'enrollments/${enrollment['id']}/renew/',
      );
      if (!mounted) return;
      final renewed = Map<String, dynamic>.from(res.data as Map);
      setState(() {
        _message =
            'Renewal created (${formatDate(renewed['start_date']?.toString())} - ${formatDate(renewed['end_date']?.toString())}). Submit payment to activate.';
      });
      await _loadData();
      if (!mounted) return;
      await _openPayDueSheet(renewed);
    } catch (e) {
      if (!mounted) return;
      setState(() => _error = errorText(e, 'Could not renew membership.'));
    } finally {
      if (mounted) setState(() => _renewing = false);
    }
  }

  Future<void> _openEnrollSheet(Map<String, dynamic> plan) async {
    if (_memberId == null) {
      setState(
        () => _error =
            'Your member profile is not linked yet. Ask the gym admin to set it up.',
      );
      return;
    }

    var method = 'upi';
    var submitting = false;
    String? modalError;
    final basePrice = asDouble(plan['price']);
    final gst = basePrice * 0.18;
    final total = basePrice + gst;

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
                      AppBadge(
                        label: '${titleCase(plan['tier']?.toString() ?? 'silver')} Tier',
                        tone: _tierTone(plan['tier']?.toString()),
                      ),
                      const Spacer(),
                      IconButton(
                        onPressed: () => Navigator.pop(ctx),
                        icon: const Icon(Icons.close),
                      ),
                    ],
                  ),
                  Text(
                    'Enroll in ${plan['name']}',
                    style: const TextStyle(
                      fontSize: 19,
                      fontWeight: FontWeight.w800,
                      color: AppColors.text,
                    ),
                  ),
                  const SizedBox(height: 12),
                  Container(
                    padding: const EdgeInsets.all(14),
                    decoration: BoxDecoration(
                      color: AppColors.surfaceAlt,
                      borderRadius: BorderRadius.circular(14),
                      border: Border.all(color: AppColors.borderLight),
                    ),
                    child: Column(
                      children: [
                        _BillingLine('Plan Price', formatCurrency(basePrice)),
                        _BillingLine('GST (18%)', '+${formatCurrency(gst)}'),
                        const Divider(height: 16),
                        _BillingLine(
                          'Estimated Total',
                          formatCurrency(total),
                          bold: true,
                        ),
                      ],
                    ),
                  ),
                  const SizedBox(height: 14),
                  const Text(
                    'Payment Method',
                    style: TextStyle(
                      fontSize: 13,
                      fontWeight: FontWeight.w700,
                      color: AppColors.textSub,
                    ),
                  ),
                  const SizedBox(height: 8),
                  Wrap(
                    spacing: 8,
                    children: _paymentMethods.map((m) {
                      return ChoiceChip(
                        label: Text(m.toUpperCase()),
                        selected: method == m,
                        onSelected: (_) => setSheetState(() => method = m),
                        selectedColor: AppColors.primaryLight,
                        showCheckmark: false,
                      );
                    }).toList(),
                  ),
                  if (modalError != null) ...[
                    const SizedBox(height: 12),
                    StatusBanner(message: modalError!, isError: true),
                  ],
                  const SizedBox(height: 18),
                  if (!kIsWeb && _gatewayEnabled) ...[
                    ElevatedButton.icon(
                      onPressed: submitting
                          ? null
                          : () async {
                              setSheetState(() {
                                submitting = true;
                                modalError = null;
                              });
                              try {
                                final today = DateTime.now()
                                    .toIso8601String()
                                    .split('T')
                                    .first;
                                final enrRes = await ApiClient.instance.dio.post(
                                  'enrollments/',
                                  data: {
                                    'member': _memberId,
                                    'plan': plan['id'],
                                    'start_date': today,
                                  },
                                );
                                final enrId = enrRes.data['id'] as int;
                                if (!ctx.mounted) return;
                                Navigator.pop(ctx);
                                await _loadData();
                                await _startRazorpayCheckout(enrollmentId: enrId);
                              } catch (e) {
                                setSheetState(() {
                                  submitting = false;
                                  modalError = errorText(
                                    e,
                                    'Could not start online checkout.',
                                  );
                                });
                              }
                            },
                      icon: const Icon(Icons.bolt),
                      label: const Text('Pay Online Instantly (Razorpay)'),
                    ),
                    const SizedBox(height: 10),
                  ],
                  OutlinedButton(
                    onPressed: submitting
                        ? null
                        : () async {
                            setSheetState(() {
                              submitting = true;
                              modalError = null;
                            });
                            try {
                              final today =
                                  DateTime.now().toIso8601String().split('T').first;
                              final enrRes = await ApiClient.instance.dio.post(
                                'enrollments/',
                                data: {
                                  'member': _memberId,
                                  'plan': plan['id'],
                                  'start_date': today,
                                },
                              );
                              await ApiClient.instance.dio.post(
                                'payments/',
                                data: {
                                  'enrollment': enrRes.data['id'],
                                  'payment_method': method,
                                },
                              );
                              if (!ctx.mounted) return;
                              Navigator.pop(ctx);
                              if (!mounted) return;
                              setState(() {
                                _message =
                                    'Submitted ${plan['name']} enrollment & payment for admin approval.';
                              });
                              await _loadData();
                            } catch (e) {
                              setSheetState(() {
                                submitting = false;
                                modalError = errorText(
                                  e,
                                  'Could not complete enrollment. Please try again.',
                                );
                              });
                            }
                          },
                    child: submitting
                        ? const SizedBox(
                            height: 20,
                            width: 20,
                            child: CircularProgressIndicator(strokeWidth: 2),
                          )
                        : const Text('Submit Counter Payment (Admin Approval)'),
                  ),
                ],
              ),
            );
          },
        );
      },
    );
  }

  Future<void> _openPayDueSheet(Map<String, dynamic> enrollment) async {
    final amountCtrl = TextEditingController(
      text: (enrollment['due_amount'] ?? enrollment['total_amount'] ?? '').toString(),
    );
    var method = 'upi';
    var submitting = false;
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
                          'Submit Due Payment',
                          style: TextStyle(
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
                  Text(
                    '${enrollment['plan_name'] ?? 'Membership'} · Due ${formatCurrency(enrollment['due_amount'])}',
                    style: const TextStyle(color: AppColors.textMuted),
                  ),
                  const SizedBox(height: 14),
                  TextField(
                    controller: amountCtrl,
                    keyboardType: const TextInputType.numberWithOptions(decimal: true),
                    decoration: const InputDecoration(
                      labelText: 'Amount (INR)',
                      prefixIcon: Icon(Icons.currency_rupee),
                    ),
                  ),
                  const SizedBox(height: 14),
                  const Text(
                    'Payment Method',
                    style: TextStyle(
                      fontSize: 13,
                      fontWeight: FontWeight.w700,
                      color: AppColors.textSub,
                    ),
                  ),
                  const SizedBox(height: 8),
                  Wrap(
                    spacing: 8,
                    children: _paymentMethods.map((m) {
                      return ChoiceChip(
                        label: Text(m.toUpperCase()),
                        selected: method == m,
                        onSelected: (_) => setSheetState(() => method = m),
                        selectedColor: AppColors.primaryLight,
                        showCheckmark: false,
                      );
                    }).toList(),
                  ),
                  if (modalError != null) ...[
                    const SizedBox(height: 12),
                    StatusBanner(message: modalError!, isError: true),
                  ],
                  const SizedBox(height: 18),
                  if (!kIsWeb && _gatewayEnabled) ...[
                    ElevatedButton.icon(
                      onPressed: submitting
                          ? null
                          : () async {
                              final parsedAmt = double.tryParse(amountCtrl.text.trim());
                              Navigator.pop(ctx);
                              await _startRazorpayCheckout(
                                enrollmentId: enrollment['id'] as int,
                                amountInr: parsedAmt,
                              );
                            },
                      icon: const Icon(Icons.bolt),
                      label: const Text('Pay Online Instantly (Razorpay)'),
                    ),
                    const SizedBox(height: 10),
                  ],
                  OutlinedButton(
                    onPressed: submitting
                        ? null
                        : () async {
                            setSheetState(() {
                              submitting = true;
                              modalError = null;
                            });
                            try {
                              final payload = <String, dynamic>{
                                'enrollment': enrollment['id'],
                                'payment_method': method,
                              };
                              final parsedAmt = double.tryParse(amountCtrl.text.trim());
                              if (parsedAmt != null && parsedAmt > 0) {
                                payload['amount'] = parsedAmt.toStringAsFixed(2);
                              }
                              await ApiClient.instance.dio.post('payments/', data: payload);
                              if (!ctx.mounted) return;
                              Navigator.pop(ctx);
                              if (!mounted) return;
                              setState(() {
                                _message =
                                    'Payment submitted as Pending for admin verification.';
                              });
                              await _loadData();
                            } catch (e) {
                              setSheetState(() {
                                submitting = false;
                                modalError = errorText(e, 'Could not submit payment.');
                              });
                            }
                          },
                    child: submitting
                        ? const SizedBox(
                            height: 20,
                            width: 20,
                            child: CircularProgressIndicator(strokeWidth: 2),
                          )
                        : const Text('Submit Counter Payment (Pending Admin)'),
                  ),
                ],
              ),
            );
          },
        );
      },
    );
    amountCtrl.dispose();
  }

  Future<void> _openReceipt(Map<String, dynamic> payment) async {
    setState(() => _error = null);
    try {
      final res = await ApiClient.instance.dio.get('payments/${payment['id']}/receipt/');
      if (!mounted) return;
      final rec = Map<String, dynamic>.from(res.data as Map);
      await showDialog<void>(
        context: context,
        builder: (ctx) => AlertDialog(
          title: Text(rec['receipt_number']?.toString() ?? 'Payment Receipt'),
          content: SingleChildScrollView(
            child: Column(
              mainAxisSize: MainAxisSize.min,
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                if (rec['transaction_id'] != null)
                  Padding(
                    padding: const EdgeInsets.only(bottom: 10),
                    child: Text(
                      'Txn: ${rec['transaction_id']}',
                      style: const TextStyle(
                        fontSize: 12,
                        color: AppColors.textMuted,
                      ),
                    ),
                  ),
                _BillingLine(
                  'Plan',
                  '${rec['plan'] ?? 'Membership'} (${titleCase(rec['plan_tier']?.toString())})',
                ),
                _BillingLine('Subtotal', formatCurrency(rec['subtotal_amount'])),
                _BillingLine('Discount', '-${formatCurrency(rec['discount_amount'])}'),
                _BillingLine(
                  'GST (${rec['gst_rate'] ?? 18}%)',
                  '+${formatCurrency(rec['gst_amount'])}',
                ),
                const Divider(height: 14),
                _BillingLine(
                  'Paid',
                  formatCurrency(rec['amount_paid']),
                  valueColor: AppColors.primaryDark,
                  bold: true,
                ),
                _BillingLine(
                  'Due Remaining',
                  formatCurrency(rec['due_remaining']),
                  valueColor: AppColors.amber,
                ),
                _BillingLine('Status', titleCase(rec['status']?.toString())),
              ],
            ),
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
      setState(() => _error = errorText(e, 'Unable to load receipt.'));
    }
  }

  @override
  Widget build(BuildContext context) {
    final current = _currentEnrollment;
    final totalPaid = _payments
        .where((p) => p['status'] == 'paid')
        .fold<double>(0, (sum, p) => sum + asDouble(p['amount']));
    final validity = current == null
        ? null
        : _computeValidity(
            current['start_date']?.toString(),
            current['end_date']?.toString(),
          );
    final dueAmt = asDouble(current?['due_amount']);
    final showPlans =
        current == null || (current['status'] != 'active' && current['status'] != 'pending_payment');

    return Scaffold(
      appBar: AppBar(title: const Text('My Membership')),
      body: RefreshIndicator(
        onRefresh: _loadData,
        child: ListView(
          padding: const EdgeInsets.all(18),
          children: [
            const SectionHeader(
              eyebrow: 'MEMBERSHIP & BILLING',
              title: 'Subscription Overview',
              subtitle: 'Track your tier, GST billing, due balance, renewals, and receipts',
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
            if (_loading)
              const Padding(
                padding: EdgeInsets.symmetric(vertical: 48),
                child: Center(child: CircularProgressIndicator()),
              )
            else ...[
              if (current != null) ...[
                Card(
                  child: Padding(
                    padding: const EdgeInsets.all(18),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.stretch,
                      children: [
                        Row(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Container(
                              padding: const EdgeInsets.all(11),
                              decoration: BoxDecoration(
                                color: AppColors.primaryLight,
                                borderRadius: BorderRadius.circular(12),
                              ),
                              child: const Icon(
                                Icons.workspace_premium_outlined,
                                color: AppColors.primaryDark,
                              ),
                            ),
                            const SizedBox(width: 12),
                            Expanded(
                              child: Column(
                                crossAxisAlignment: CrossAxisAlignment.start,
                                children: [
                                  Wrap(
                                    spacing: 6,
                                    runSpacing: 4,
                                    children: [
                                      if (current['plan_tier'] != null)
                                        AppBadge(
                                          label: titleCase(current['plan_tier'].toString()),
                                          tone: _tierTone(current['plan_tier'].toString()),
                                        ),
                                      AppBadge(
                                        label: titleCase(current['status']?.toString()),
                                        tone: AppBadge.toneForStatus(current['status']?.toString()),
                                      ),
                                    ],
                                  ),
                                  const SizedBox(height: 6),
                                  Text(
                                    (current['plan_name'] ?? 'Membership').toString(),
                                    style: const TextStyle(
                                      fontSize: 18,
                                      fontWeight: FontWeight.w800,
                                      color: AppColors.text,
                                    ),
                                  ),
                                  const SizedBox(height: 2),
                                  Text(
                                    '${formatDate(current['start_date']?.toString())} – ${formatDate(current['end_date']?.toString())}',
                                    style: const TextStyle(
                                      fontSize: 12.5,
                                      color: AppColors.textMuted,
                                    ),
                                  ),
                                ],
                              ),
                            ),
                          ],
                        ),
                        if (current['status'] == 'pending_payment') ...[
                          const SizedBox(height: 12),
                          const StatusBanner(
                            message:
                                'Awaiting payment confirmation by admin before gym check-in activates.',
                          ),
                        ],
                        if (validity != null && current['status'] == 'active') ...[
                          const SizedBox(height: 14),
                          Container(
                            padding: const EdgeInsets.all(12),
                            decoration: BoxDecoration(
                              color: AppColors.surfaceAlt,
                              borderRadius: BorderRadius.circular(12),
                              border: Border.all(color: AppColors.borderLight),
                            ),
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.stretch,
                              children: [
                                Row(
                                  mainAxisAlignment: MainAxisAlignment.spaceBetween,
                                  children: [
                                    const Text(
                                      'Membership Validity',
                                      style: TextStyle(
                                        fontSize: 12.5,
                                        fontWeight: FontWeight.w600,
                                        color: AppColors.textSub,
                                      ),
                                    ),
                                    Text(
                                      validity.remainingDays == 0
                                          ? 'Expires today'
                                          : '${validity.remainingDays} days left',
                                      style: TextStyle(
                                        fontSize: 12.5,
                                        fontWeight: FontWeight.w800,
                                        color: validity.remainingDays <= 7
                                            ? AppColors.amber
                                            : AppColors.primaryDark,
                                      ),
                                    ),
                                  ],
                                ),
                                const SizedBox(height: 8),
                                ClipRRect(
                                  borderRadius: BorderRadius.circular(6),
                                  child: LinearProgressIndicator(
                                    value: validity.fraction,
                                    minHeight: 8,
                                    backgroundColor: AppColors.border,
                                    color: validity.remainingDays <= 7
                                        ? AppColors.amber
                                        : AppColors.primary,
                                  ),
                                ),
                              ],
                            ),
                          ),
                        ],
                        const SizedBox(height: 14),
                        Container(
                          padding: const EdgeInsets.all(14),
                          decoration: BoxDecoration(
                            color: AppColors.surfaceAlt,
                            borderRadius: BorderRadius.circular(12),
                            border: Border.all(color: AppColors.borderLight),
                          ),
                          child: Column(
                            children: [
                              _BillingLine(
                                'Plan Price',
                                formatCurrency(
                                  current['subtotal_amount'] ?? current['plan_price'] ?? 0,
                                ),
                              ),
                              _BillingLine(
                                'Discount',
                                '-${formatCurrency(current['discount_amount'] ?? 0)}',
                              ),
                              _BillingLine(
                                'GST (${current['gst_rate'] ?? 18}%)',
                                '+${formatCurrency(current['gst_amount'] ?? 0)}',
                              ),
                              const Divider(height: 14),
                              _BillingLine(
                                'Paid / Total',
                                '${formatCurrency(current['paid_amount'] ?? 0)} / ${formatCurrency(current['total_amount'] ?? current['plan_price'] ?? 0)}',
                                bold: true,
                              ),
                              if (dueAmt > 0)
                                _BillingLine(
                                  'Due Remaining',
                                  formatCurrency(dueAmt),
                                  valueColor: AppColors.amber,
                                  bold: true,
                                ),
                            ],
                          ),
                        ),
                        const SizedBox(height: 14),
                        Row(
                          children: [
                            if (dueAmt > 0)
                              Expanded(
                                child: ElevatedButton(
                                  onPressed: () => _openPayDueSheet(current),
                                  child: Text('Pay Due ${formatCurrency(dueAmt)}'),
                                ),
                              ),
                            if (dueAmt > 0) const SizedBox(width: 10),
                            Expanded(
                              child: OutlinedButton.icon(
                                onPressed: _renewing ? null : () => _handleRenew(current),
                                icon: _renewing
                                    ? const SizedBox(
                                        width: 16,
                                        height: 16,
                                        child: CircularProgressIndicator(strokeWidth: 2),
                                      )
                                    : const Icon(Icons.autorenew),
                                label: const Text('Renew Plan'),
                              ),
                            ),
                          ],
                        ),
                      ],
                    ),
                  ),
                ),
                const SizedBox(height: 20),
              ],
              if (showPlans) ...[
                Row(
                  mainAxisAlignment: MainAxisAlignment.spaceBetween,
                  children: [
                    const Text(
                      'Gym Subscription Tiers',
                      style: TextStyle(
                        fontSize: 16,
                        fontWeight: FontWeight.w800,
                        color: AppColors.text,
                      ),
                    ),
                    AppBadge(
                      label: '${_plans.length} Plans',
                      tone: BadgeTone.green,
                    ),
                  ],
                ),
                const SizedBox(height: 10),
                if (_plans.isEmpty)
                  const EmptyCard(
                    icon: Icons.layers_outlined,
                    title: 'No Plans Available',
                    description: 'Ask the gym admin to publish membership tiers.',
                  )
                else
                  ..._plans.map((plan) {
                    return Padding(
                      padding: const EdgeInsets.only(bottom: 12),
                      child: Card(
                        child: Padding(
                          padding: const EdgeInsets.all(16),
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.stretch,
                            children: [
                              Row(
                                crossAxisAlignment: CrossAxisAlignment.start,
                                children: [
                                  Expanded(
                                    child: Column(
                                      crossAxisAlignment: CrossAxisAlignment.start,
                                      children: [
                                        AppBadge(
                                          label: titleCase(
                                            plan['tier']?.toString() ?? 'silver',
                                          ),
                                          tone: _tierTone(plan['tier']?.toString()),
                                        ),
                                        const SizedBox(height: 6),
                                        Text(
                                          (plan['name'] ?? 'Plan').toString(),
                                          style: const TextStyle(
                                            fontSize: 16,
                                            fontWeight: FontWeight.w800,
                                            color: AppColors.text,
                                          ),
                                        ),
                                      ],
                                    ),
                                  ),
                                  Column(
                                    crossAxisAlignment: CrossAxisAlignment.end,
                                    children: [
                                      Text(
                                        formatCurrency(plan['price'] ?? 0),
                                        style: const TextStyle(
                                          fontSize: 18,
                                          fontWeight: FontWeight.w800,
                                          color: AppColors.primaryDark,
                                        ),
                                      ),
                                      Text(
                                        '${plan['duration_months']} mo · +18% GST',
                                        style: const TextStyle(
                                          fontSize: 12,
                                          color: AppColors.textMuted,
                                        ),
                                      ),
                                    ],
                                  ),
                                ],
                              ),
                              if ((plan['description'] ?? '').toString().isNotEmpty) ...[
                                const SizedBox(height: 8),
                                Text(
                                  plan['description'].toString(),
                                  style: const TextStyle(
                                    fontSize: 13,
                                    color: AppColors.textSub,
                                  ),
                                ),
                              ],
                              const SizedBox(height: 12),
                              ElevatedButton(
                                onPressed: () => _openEnrollSheet(plan),
                                child: const Text('Enroll Now'),
                              ),
                            ],
                          ),
                        ),
                      ),
                    );
                  }),
                const SizedBox(height: 12),
              ],
              Row(
                mainAxisAlignment: MainAxisAlignment.spaceBetween,
                children: [
                  const Text(
                    'Payment History',
                    style: TextStyle(
                      fontSize: 16,
                      fontWeight: FontWeight.w800,
                      color: AppColors.text,
                    ),
                  ),
                  if (_payments.isNotEmpty)
                    AppBadge(
                      label: 'Paid ${formatCurrency(totalPaid)}',
                      tone: BadgeTone.slate,
                    ),
                ],
              ),
              const SizedBox(height: 10),
              if (_payments.isEmpty)
                const EmptyCard(
                  icon: Icons.receipt_long_outlined,
                  title: 'No Payments Yet',
                  description: 'Your membership payment receipts will appear here.',
                )
              else
                ..._payments.map((p) {
                  return Padding(
                    padding: const EdgeInsets.only(bottom: 10),
                    child: Card(
                      child: ListTile(
                        onTap: () => _openReceipt(p),
                        leading: Container(
                          padding: const EdgeInsets.all(9),
                          decoration: BoxDecoration(
                            color: AppColors.primaryLight,
                            borderRadius: BorderRadius.circular(10),
                          ),
                          child: const Icon(
                            Icons.receipt_long_outlined,
                            color: AppColors.primaryDark,
                            size: 20,
                          ),
                        ),
                        title: Text(
                          '${p['plan_name'] ?? 'Membership'}${p['receipt_number'] != null ? ' · ${p['receipt_number']}' : ''}',
                          style: const TextStyle(fontWeight: FontWeight.w700, fontSize: 14),
                        ),
                        subtitle: Text(
                          '${titleCase(p['payment_method']?.toString())} · ${formatDate((p['payment_date'] ?? p['created_at'])?.toString())} · Tap for receipt',
                          style: const TextStyle(fontSize: 12, color: AppColors.textMuted),
                        ),
                        trailing: Column(
                          mainAxisAlignment: MainAxisAlignment.center,
                          crossAxisAlignment: CrossAxisAlignment.end,
                          children: [
                            Text(
                              formatCurrency(p['amount'] ?? 0),
                              style: const TextStyle(
                                fontWeight: FontWeight.w800,
                                color: AppColors.text,
                              ),
                            ),
                            const SizedBox(height: 3),
                            AppBadge(
                              label: titleCase(p['status']?.toString()),
                              tone: AppBadge.toneForStatus(p['status']?.toString()),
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
      ),
    );
  }
}

class _BillingLine extends StatelessWidget {
  const _BillingLine(
    this.label,
    this.value, {
    this.bold = false,
    this.valueColor,
  });

  final String label;
  final String value;
  final bool bold;
  final Color? valueColor;

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: 3),
      child: Row(
        mainAxisAlignment: MainAxisAlignment.spaceBetween,
        children: [
          Text(
            label,
            style: TextStyle(
              fontSize: 13,
              fontWeight: bold ? FontWeight.w700 : FontWeight.w500,
              color: bold ? AppColors.text : AppColors.textMuted,
            ),
          ),
          Text(
            value,
            style: TextStyle(
              fontSize: 13.5,
              fontWeight: bold ? FontWeight.w800 : FontWeight.w700,
              color: valueColor ?? AppColors.text,
            ),
          ),
        ],
      ),
    );
  }
}

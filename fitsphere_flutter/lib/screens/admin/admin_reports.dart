import 'dart:io';

import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import '../../core/theme.dart';
import '../../services/api_client.dart';
import '../../utils/formatters.dart';
import '../../widgets/common.dart';

class AdminReportsScreen extends StatefulWidget {
  const AdminReportsScreen({super.key});

  @override
  State<AdminReportsScreen> createState() => _AdminReportsScreenState();
}

class _AdminReportsScreenState extends State<AdminReportsScreen> {
  bool _loading = true;
  String? _exportingType;
  String _selectedMonth = 'all';
  String? _error;
  String? _message;
  Map<String, dynamic> _summary = {};

  @override
  void initState() {
    super.initState();
    _loadSummary();
  }

  Future<void> _loadSummary([String? monthOverride]) async {
    final targetMonth = monthOverride ?? _selectedMonth;
    setState(() {
      _selectedMonth = targetMonth;
      _error = null;
      if (_summary.isEmpty) _loading = true;
    });
    try {
      final res = await ApiClient.instance.dio.get(
        'reports/summary/',
        queryParameters: targetMonth == 'all' ? null : {'month': targetMonth},
      );
      if (!mounted) return;
      setState(() {
        _summary = Map<String, dynamic>.from(res.data as Map);
        _loading = false;
      });
    } catch (e) {
      if (!mounted) return;
      setState(() {
        _error = errorText(e, 'Could not load admin analytics.');
        _loading = false;
      });
    }
  }

  Future<void> _exportCsv(String type, String label, {String? monthOverride}) async {
    final monthParam = monthOverride ?? _selectedMonth;
    setState(() {
      _exportingType = type;
      _error = null;
      _message = null;
    });
    try {
      final res = await ApiClient.instance.dio.get<String>(
        'reports/export/',
        queryParameters: {
          'type': type,
          if (monthParam != 'all') 'month': monthParam,
        },
      );
      if (!mounted) return;
      final csvText = res.data ?? '';
      setState(() => _exportingType = null);
      if (csvText.trim().isEmpty) {
        setState(() => _message = 'No records available for $label export.');
        return;
      }
      _showCsvPreview(label, csvText);
    } catch (e) {
      if (!mounted) return;
      setState(() {
        _exportingType = null;
        _error = errorText(e, 'Could not export $label CSV.');
      });
    }
  }

  Future<void> _exportPdf(String type, String label, {String? monthOverride}) async {
    final monthParam = monthOverride ?? _selectedMonth;
    setState(() {
      _exportingType = '$type:pdf';
      _error = null;
      _message = null;
    });
    try {
      final res = await ApiClient.instance.dio.get<List<int>>(
        'reports/export/',
        queryParameters: {
          'type': type,
          'export_format': 'pdf',
          if (monthParam != 'all') 'month': monthParam,
        },
        options: Options(responseType: ResponseType.bytes),
      );
      if (!mounted) return;
      final bytes = res.data ?? const <int>[];
      setState(() => _exportingType = null);
      if (bytes.isEmpty) {
        setState(() => _message = 'No records available for $label PDF.');
        return;
      }
      final fileTag = monthParam == 'all' ? 'all' : monthParam;
      final fileName = 'fitsphere_${type}_$fileTag.pdf';
      Directory targetDir = Directory.systemTemp;
      try {
        final androidDownload = Directory('/storage/emulated/0/Download');
        if (Platform.isAndroid && await androidDownload.exists()) {
          targetDir = androidDownload;
        }
      } catch (_) {}
      final savedFile = File('${targetDir.path}${Platform.pathSeparator}$fileName');
      await savedFile.writeAsBytes(bytes, flush: true);
      if (!mounted) return;
      setState(() {
        _message = '$label PDF saved (${(bytes.length / 1024).toStringAsFixed(1)} KB) to ${savedFile.path}';
      });
    } catch (e) {
      if (!mounted) return;
      setState(() {
        _exportingType = null;
        _error = errorText(e, 'Could not export $label PDF.');
      });
    }
  }

  void _showCsvPreview(String label, String csvText) {
    final lines = csvText.trim().split('\n');
    showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      builder: (ctx) => Padding(
        padding: EdgeInsets.fromLTRB(
          18,
          18,
          18,
          18 + MediaQuery.of(ctx).viewInsets.bottom,
        ),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Row(
              children: [
                Expanded(
                  child: Text(
                    '$label CSV (${lines.length} rows)',
                    style: const TextStyle(
                      fontSize: 17,
                      fontWeight: FontWeight.w800,
                      color: AppColors.text,
                    ),
                  ),
                ),
                ElevatedButton.icon(
                  onPressed: () async {
                    await Clipboard.setData(ClipboardData(text: csvText));
                    if (!ctx.mounted) return;
                    Navigator.pop(ctx);
                    if (!mounted) return;
                    setState(() => _message = '$label CSV copied to clipboard.');
                  },
                  icon: const Icon(Icons.copy, size: 16),
                  label: const Text('Copy CSV'),
                ),
              ],
            ),
            const SizedBox(height: 12),
            ConstrainedBox(
              constraints: const BoxConstraints(maxHeight: 340),
              child: Container(
                padding: const EdgeInsets.all(12),
                decoration: BoxDecoration(
                  color: AppColors.surfaceAlt,
                  borderRadius: BorderRadius.circular(12),
                  border: Border.all(color: AppColors.border),
                ),
                child: SingleChildScrollView(
                  child: SingleChildScrollView(
                    scrollDirection: Axis.horizontal,
                    child: SelectableText(
                      csvText,
                      style: const TextStyle(
                        fontFamily: 'monospace',
                        fontSize: 12,
                        color: AppColors.text,
                      ),
                    ),
                  ),
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final revenue = Map<String, dynamic>.from(
      (_summary['revenue'] as Map?) ?? const {},
    );
    final memberships = Map<String, dynamic>.from(
      (_summary['memberships'] as Map?) ?? const {},
    );
    final operations = Map<String, dynamic>.from(
      (_summary['operations'] as Map?) ?? const {},
    );
    final byMethod = ((revenue['by_method'] as List?) ?? const [])
        .whereType<Map>()
        .map((e) => Map<String, dynamic>.from(e))
        .toList();
    final planBreakdown = ((memberships['plan_breakdown'] as List?) ?? const [])
        .whereType<Map>()
        .map((e) => Map<String, dynamic>.from(e))
        .toList();
    final monthlyBreakdown = ((_summary['monthly_breakdown'] as List?) ?? const [])
        .whereType<Map>()
        .map((e) => Map<String, dynamic>.from(e))
        .toList();
    final availableMonths = ((_summary['available_months'] as List?) ?? const [])
        .map((e) => e.toString())
        .toList();

    return Scaffold(
      appBar: AppBar(title: const Text('Reports & CSV Exports')),
      body: RefreshIndicator(
        onRefresh: () => _loadSummary(),
        child: ListView(
          padding: const EdgeInsets.all(18),
          children: [
            SectionHeader(
              eyebrow: 'ADMIN ANALYTICS',
              title: 'Monthly Reports',
              subtitle: _summary['generated_on'] != null
                  ? 'Period: ${_selectedMonth == 'all' ? 'All Time' : _selectedMonth} · As of ${_summary['generated_on']}'
                  : 'Revenue, membership retention & monthly CSV exports',
            ),
            if (availableMonths.isNotEmpty) ...[
              const SizedBox(height: 12),
              SizedBox(
                height: 38,
                child: ListView(
                  scrollDirection: Axis.horizontal,
                  children: [
                    Padding(
                      padding: const EdgeInsets.only(right: 8),
                      child: ChoiceChip(
                        label: const Text('All Months'),
                        selected: _selectedMonth == 'all',
                        onSelected: (_) => _loadSummary('all'),
                        selectedColor: AppColors.primaryLight,
                        showCheckmark: false,
                      ),
                    ),
                    ...availableMonths.map(
                      (ym) => Padding(
                        padding: const EdgeInsets.only(right: 8),
                        child: ChoiceChip(
                          label: Text(ym),
                          selected: _selectedMonth == ym,
                          onSelected: (_) => _loadSummary(ym),
                          selectedColor: AppColors.primaryLight,
                          showCheckmark: false,
                        ),
                      ),
                    ),
                  ],
                ),
              ),
            ],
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
              GridView.count(
                crossAxisCount: 2,
                shrinkWrap: true,
                physics: const NeverScrollableScrollPhysics(),
                mainAxisSpacing: 10,
                crossAxisSpacing: 10,
                childAspectRatio: 1.38,
                children: [
                  StatCard(
                    icon: Icons.payments_outlined,
                    label: 'Collected',
                    value: formatCurrency(revenue['total_collected'] ?? 0),
                    color: AppColors.primaryDark,
                    bg: AppColors.primaryLight,
                  ),
                  StatCard(
                    icon: Icons.hourglass_top_outlined,
                    label: 'Pending Dues',
                    value: formatCurrency(revenue['total_pending'] ?? 0),
                    color: AppColors.amber,
                    bg: AppColors.amberBg,
                  ),
                  StatCard(
                    icon: Icons.card_membership_outlined,
                    label: 'Active Plans',
                    value: '${memberships['active'] ?? 0}',
                    color: AppColors.sky,
                    bg: AppColors.skyBg,
                  ),
                  StatCard(
                    icon: Icons.warning_amber_outlined,
                    label: 'Expiring (7d)',
                    value: '${memberships['expiring_in_7_days'] ?? 0}',
                    color: AppColors.rose,
                    bg: AppColors.roseBg,
                  ),
                ],
              ),
              const SizedBox(height: 14),
              Card(
                child: Padding(
                  padding: const EdgeInsets.all(16),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      const Text(
                        'Operations (Last 30 Days)',
                        style: TextStyle(
                          fontSize: 15.5,
                          fontWeight: FontWeight.w800,
                          color: AppColors.text,
                        ),
                      ),
                      const SizedBox(height: 10),
                      Wrap(
                        spacing: 8,
                        runSpacing: 8,
                        children: [
                          AppBadge(
                            label: 'Members: ${operations['active_members'] ?? 0}',
                            tone: BadgeTone.green,
                          ),
                          AppBadge(
                            label: 'Trainers: ${operations['active_trainers'] ?? 0}',
                            tone: BadgeTone.slate,
                          ),
                          AppBadge(
                            label: '30d Check-ins: ${operations['attendance_present_30d'] ?? 0}',
                            tone: BadgeTone.sky,
                          ),
                          AppBadge(
                            label: 'Sessions: ${operations['upcoming_sessions'] ?? 0}',
                            tone: BadgeTone.amber,
                          ),
                          AppBadge(
                            label: 'Bookings: ${operations['total_bookings'] ?? 0}',
                            tone: BadgeTone.slate,
                          ),
                        ],
                      ),
                    ],
                  ),
                ),
              ),
              const SizedBox(height: 14),
              Card(
                child: Padding(
                  padding: const EdgeInsets.all(16),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        'Revenue by Payment Method (${revenue['paid_count'] ?? 0} paid)',
                        style: const TextStyle(
                          fontSize: 15.5,
                          fontWeight: FontWeight.w800,
                          color: AppColors.text,
                        ),
                      ),
                      const SizedBox(height: 10),
                      if (byMethod.isEmpty)
                        const Text(
                          'No paid transactions recorded yet.',
                          style: TextStyle(color: AppColors.textMuted),
                        )
                      else
                        ...byMethod.map(
                          (row) => Padding(
                            padding: const EdgeInsets.only(bottom: 8),
                            child: Row(
                              children: [
                                Expanded(
                                  child: Text(
                                    '${titleCase(row['payment_method']?.toString())} (${row['count'] ?? 0})',
                                    style: const TextStyle(
                                      fontWeight: FontWeight.w700,
                                      color: AppColors.text,
                                    ),
                                  ),
                                ),
                                Text(
                                  formatCurrency(row['total'] ?? 0),
                                  style: const TextStyle(
                                    fontWeight: FontWeight.w800,
                                    color: AppColors.primaryDark,
                                  ),
                                ),
                              ],
                            ),
                          ),
                        ),
                    ],
                  ),
                ),
              ),
              const SizedBox(height: 14),
              Card(
                child: Padding(
                  padding: const EdgeInsets.all(16),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      const Text(
                        'Active Membership Plan Mix',
                        style: TextStyle(
                          fontSize: 15.5,
                          fontWeight: FontWeight.w800,
                          color: AppColors.text,
                        ),
                      ),
                      const SizedBox(height: 10),
                      if (planBreakdown.isEmpty)
                        const Text(
                          'No active plan enrollments yet.',
                          style: TextStyle(color: AppColors.textMuted),
                        )
                      else
                        ...planBreakdown.map(
                          (row) => Padding(
                            padding: const EdgeInsets.only(bottom: 8),
                            child: Row(
                              children: [
                                Expanded(
                                  child: Text(
                                    '${row['plan']} (${titleCase(row['tier']?.toString())})',
                                    style: const TextStyle(
                                      fontWeight: FontWeight.w700,
                                      color: AppColors.text,
                                    ),
                                  ),
                                ),
                                AppBadge(
                                  label: '${row['enrollments'] ?? 0} active',
                                  tone: BadgeTone.green,
                                ),
                                const SizedBox(width: 8),
                                Text(
                                  formatCurrency(row['revenue'] ?? 0),
                                  style: const TextStyle(
                                    fontWeight: FontWeight.w700,
                                    color: AppColors.textSub,
                                  ),
                                ),
                              ],
                            ),
                          ),
                        ),
                    ],
                  ),
                ),
              ),
              const SizedBox(height: 14),
              Card(
                child: Padding(
                  padding: const EdgeInsets.all(16),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.stretch,
                    children: [
                      const Text(
                        'Per-Month Breakdown',
                        style: TextStyle(
                          fontSize: 15.5,
                          fontWeight: FontWeight.w800,
                          color: AppColors.text,
                        ),
                      ),
                      const SizedBox(height: 10),
                      if (monthlyBreakdown.isEmpty)
                        const Text(
                          'No monthly activity recorded yet.',
                          style: TextStyle(color: AppColors.textMuted),
                        )
                      else
                        ...monthlyBreakdown.map(
                          (row) => Padding(
                            padding: const EdgeInsets.only(bottom: 10),
                            child: Container(
                              padding: const EdgeInsets.all(12),
                              decoration: BoxDecoration(
                                color: AppColors.bg,
                                borderRadius: BorderRadius.circular(14),
                                border: Border.all(color: AppColors.borderLight),
                              ),
                              child: Column(
                                crossAxisAlignment: CrossAxisAlignment.start,
                                children: [
                                  Row(
                                    children: [
                                      Expanded(
                                        child: Text(
                                          '${row['month_label'] ?? row['month']}',
                                          style: const TextStyle(
                                            fontWeight: FontWeight.w800,
                                            color: AppColors.text,
                                          ),
                                        ),
                                      ),
                                      Text(
                                        formatCurrency(row['collected'] ?? 0),
                                        style: const TextStyle(
                                          fontWeight: FontWeight.w900,
                                          color: AppColors.primaryDark,
                                        ),
                                      ),
                                      const SizedBox(width: 8),
                                      TextButton(
                                        onPressed: _exportingType != null
                                            ? null
                                            : () => _exportCsv(
                                                  'monthly',
                                                  '${row['month_label'] ?? row['month']}',
                                                  monthOverride: row['month']?.toString(),
                                                ),
                                        child: const Text('CSV'),
                                      ),
                                      const SizedBox(width: 6),
                                      OutlinedButton(
                                        style: OutlinedButton.styleFrom(
                                          padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 6),
                                          minimumSize: Size.zero,
                                        ),
                                        onPressed: _exportingType != null
                                            ? null
                                            : () => _exportPdf(
                                                  'monthly',
                                                  '${row['month_label'] ?? row['month']}',
                                                  monthOverride: row['month']?.toString(),
                                                ),
                                        child: const Text('PDF'),
                                      ),
                                    ],
                                  ),
                                  Text(
                                    'Pending: ${formatCurrency(row['pending'] ?? 0)} · Enrollments: ${row['enrollments'] ?? 0} · Check-ins: ${row['attendance_present'] ?? 0}',
                                    style: const TextStyle(
                                      fontSize: 12,
                                      color: AppColors.textMuted,
                                    ),
                                  ),
                                ],
                              ),
                            ),
                          ),
                        ),
                    ],
                  ),
                ),
              ),
              const SizedBox(height: 14),
              Card(
                child: Padding(
                  padding: const EdgeInsets.all(16),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.stretch,
                    children: [
                      const Text(
                        'Export Gym Records (CSV & PDF)',
                        style: TextStyle(
                          fontSize: 15.5,
                          fontWeight: FontWeight.w800,
                          color: AppColors.text,
                        ),
                      ),
                      const SizedBox(height: 6),
                      Text(
                        'Filter: ${_selectedMonth == 'all' ? 'All Months' : _selectedMonth} — preview CSV sheets or download printable ReportLab PDFs.',
                        style: const TextStyle(fontSize: 12.5, color: AppColors.textMuted),
                      ),
                      const SizedBox(height: 12),
                      Wrap(
                        spacing: 8,
                        runSpacing: 8,
                        children: [
                          ElevatedButton.icon(
                            style: ElevatedButton.styleFrom(backgroundColor: AppColors.coral),
                            onPressed: _exportingType != null
                                ? null
                                : () => _exportCsv('monthly', 'Monthly Summary'),
                            icon: const Icon(Icons.calendar_month_outlined, size: 17),
                            label: Text(
                              _exportingType == 'monthly' ? 'Loading...' : 'Monthly CSV',
                            ),
                          ),
                          ElevatedButton.icon(
                            style: ElevatedButton.styleFrom(backgroundColor: AppColors.coral),
                            onPressed: _exportingType != null
                                ? null
                                : () => _exportPdf('monthly', 'Monthly Summary'),
                            icon: const Icon(Icons.picture_as_pdf_outlined, size: 17),
                            label: Text(
                              _exportingType == 'monthly:pdf' ? 'Saving...' : 'Monthly PDF',
                            ),
                          ),
                          ElevatedButton.icon(
                            onPressed: _exportingType != null
                                ? null
                                : () => _exportCsv('payments', 'Payments'),
                            icon: const Icon(Icons.receipt_long_outlined, size: 17),
                            label: Text(
                              _exportingType == 'payments' ? 'Loading...' : 'Payments CSV',
                            ),
                          ),
                          ElevatedButton.icon(
                            onPressed: _exportingType != null
                                ? null
                                : () => _exportPdf('payments', 'Payments'),
                            icon: const Icon(Icons.picture_as_pdf_outlined, size: 17),
                            label: Text(
                              _exportingType == 'payments:pdf' ? 'Saving...' : 'Payments PDF',
                            ),
                          ),
                          OutlinedButton.icon(
                            onPressed: _exportingType != null
                                ? null
                                : () => _exportPdf('enrollments', 'Enrollments'),
                            icon: const Icon(Icons.picture_as_pdf_outlined, size: 17),
                            label: Text(
                              _exportingType == 'enrollments:pdf' ? 'Saving...' : 'Enrollments PDF',
                            ),
                          ),
                          OutlinedButton.icon(
                            onPressed: _exportingType != null
                                ? null
                                : () => _exportPdf('attendance', 'Attendance'),
                            icon: const Icon(Icons.picture_as_pdf_outlined, size: 17),
                            label: Text(
                              _exportingType == 'attendance:pdf' ? 'Saving...' : 'Attendance PDF',
                            ),
                          ),
                          OutlinedButton.icon(
                            onPressed: _exportingType != null
                                ? null
                                : () => _exportPdf('expenses', 'Expenses'),
                            icon: const Icon(Icons.picture_as_pdf_outlined, size: 17),
                            label: Text(
                              _exportingType == 'expenses:pdf' ? 'Saving...' : 'Expenses PDF',
                            ),
                          ),
                        ],
                      ),
                    ],
                  ),
                ),
              ),
            ],
          ],
        ),
      ),
    );
  }
}

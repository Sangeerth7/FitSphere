import 'dart:math' as math;

import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:image_picker/image_picker.dart';

import '../../core/theme.dart';
import '../../services/api_client.dart';
import '../../utils/formatters.dart';
import '../../widgets/common.dart';

class _MetricSpec {
  const _MetricSpec({
    required this.key,
    required this.label,
    required this.unit,
    required this.color,
  });

  final String key;
  final String label;
  final String unit;
  final Color color;
}

const _metrics = [
  _MetricSpec(key: 'weight', label: 'Weight', unit: 'kg', color: AppColors.primary),
  _MetricSpec(key: 'bmi', label: 'BMI', unit: '', color: AppColors.violet),
  _MetricSpec(key: 'body_fat_pct', label: 'Body Fat', unit: '%', color: AppColors.coral),
  _MetricSpec(key: 'waist_cm', label: 'Waist', unit: 'cm', color: AppColors.amber),
];

const _ranges = [
  (key: '30', label: '30D'),
  (key: '90', label: '90D'),
  (key: '180', label: '6M'),
  (key: 'all', label: 'All'),
];

class MemberProgressScreen extends StatefulWidget {
  const MemberProgressScreen({super.key});

  @override
  State<MemberProgressScreen> createState() => _MemberProgressScreenState();
}

class _MemberProgressScreenState extends State<MemberProgressScreen> {
  bool _loading = true;
  String? _error;
  String? _message;
  Map<String, dynamic>? _profile;
  Map<String, dynamic>? _summary;
  List<Map<String, dynamic>> _goals = [];
  List<Map<String, dynamic>> _photos = [];
  String _selectedRange = 'all';
  String _selectedMetricKey = 'weight';

  @override
  void initState() {
    super.initState();
    _loadData();
  }

  Future<void> _loadData() async {
    setState(() {
      _error = null;
      if (_profile == null && _summary == null) _loading = true;
    });
    try {
      final queryParams =
          _selectedRange == 'all' ? null : {'days': _selectedRange};
      final results = await Future.wait([
        ApiClient.instance.dio.get('me/'),
        ApiClient.instance.dio.get('progress/summary/', queryParameters: queryParams),
        ApiClient.instance.fetchAll('goals/').catchError((_) => <Map<String, dynamic>>[]),
        ApiClient.instance.fetchAll('progress-photos/').catchError((_) => <Map<String, dynamic>>[]),
      ]);
      if (!mounted) return;
      final meData = (results[0] as dynamic).data as Map<String, dynamic>? ?? {};
      final progData = (results[1] as dynamic).data as Map<String, dynamic>? ?? {};
      setState(() {
        _profile = meData['member'] as Map<String, dynamic>?;
        _summary = progData;
        _goals = results[2] as List<Map<String, dynamic>>;
        _photos = results[3] as List<Map<String, dynamic>>;
        _loading = false;
      });
    } catch (e) {
      if (!mounted) return;
      setState(() {
        _error = errorText(e, 'Failed to load progress records.');
        _loading = false;
      });
    }
  }

  String _formatSigned(dynamic val, [String unit = '']) {
    if (val == null) return '—';
    final numVal = double.tryParse(val.toString());
    if (numVal == null) return '—';
    final prefix = numVal > 0 ? '+' : '';
    return '$prefix${numVal.toStringAsFixed(1)}${unit.isNotEmpty ? ' $unit' : ''}';
  }

  Future<void> _openLogSheet({Map<String, dynamic>? existing}) async {
    if (_profile?['id'] == null) {
      setState(() => _error = 'Member profile is not linked yet.');
      return;
    }

    final isEditing = existing != null;
    final dateCtrl = TextEditingController(
      text: (existing?['recorded_at'] ?? DateTime.now().toIso8601String().split('T').first)
          .toString(),
    );
    final weightCtrl = TextEditingController(
      text: (existing?['weight'] ?? _profile?['weight'] ?? '').toString(),
    );
    final heightCtrl = TextEditingController(
      text: (existing?['height'] ?? _profile?['height'] ?? '').toString(),
    );
    final bfCtrl = TextEditingController(
      text: (existing?['body_fat_pct'] ?? '').toString(),
    );
    final waistCtrl = TextEditingController(
      text: (existing?['waist_cm'] ?? '').toString(),
    );
    final chestCtrl = TextEditingController(
      text: (existing?['chest_cm'] ?? '').toString(),
    );
    final hipsCtrl = TextEditingController(
      text: (existing?['hips_cm'] ?? '').toString(),
    );
    final armsCtrl = TextEditingController(
      text: (existing?['arms_cm'] ?? '').toString(),
    );
    final notesCtrl = TextEditingController(
      text: (existing?['notes'] ?? '').toString(),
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
                  Row(
                    children: [
                      Expanded(
                        child: Text(
                          isEditing ? 'Edit Measurement' : 'Log Measurements',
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
                  Row(
                    children: [
                      Expanded(
                        child: TextField(
                          controller: dateCtrl,
                          decoration: const InputDecoration(labelText: 'Date (YYYY-MM-DD)'),
                        ),
                      ),
                      const SizedBox(width: 10),
                      Expanded(
                        child: TextField(
                          controller: weightCtrl,
                          keyboardType: const TextInputType.numberWithOptions(decimal: true),
                          decoration: const InputDecoration(labelText: 'Weight (kg) *'),
                        ),
                      ),
                    ],
                  ),
                  const SizedBox(height: 10),
                  Row(
                    children: [
                      Expanded(
                        child: TextField(
                          controller: heightCtrl,
                          keyboardType: const TextInputType.numberWithOptions(decimal: true),
                          decoration: const InputDecoration(labelText: 'Height (cm)'),
                        ),
                      ),
                      const SizedBox(width: 10),
                      Expanded(
                        child: TextField(
                          controller: bfCtrl,
                          keyboardType: const TextInputType.numberWithOptions(decimal: true),
                          decoration: const InputDecoration(labelText: 'Body Fat %'),
                        ),
                      ),
                    ],
                  ),
                  const SizedBox(height: 10),
                  Row(
                    children: [
                      Expanded(
                        child: TextField(
                          controller: waistCtrl,
                          keyboardType: const TextInputType.numberWithOptions(decimal: true),
                          decoration: const InputDecoration(labelText: 'Waist (cm)'),
                        ),
                      ),
                      const SizedBox(width: 8),
                      Expanded(
                        child: TextField(
                          controller: chestCtrl,
                          keyboardType: const TextInputType.numberWithOptions(decimal: true),
                          decoration: const InputDecoration(labelText: 'Chest (cm)'),
                        ),
                      ),
                    ],
                  ),
                  const SizedBox(height: 10),
                  Row(
                    children: [
                      Expanded(
                        child: TextField(
                          controller: hipsCtrl,
                          keyboardType: const TextInputType.numberWithOptions(decimal: true),
                          decoration: const InputDecoration(labelText: 'Hips (cm)'),
                        ),
                      ),
                      const SizedBox(width: 8),
                      Expanded(
                        child: TextField(
                          controller: armsCtrl,
                          keyboardType: const TextInputType.numberWithOptions(decimal: true),
                          decoration: const InputDecoration(labelText: 'Arms (cm)'),
                        ),
                      ),
                    ],
                  ),
                  const SizedBox(height: 10),
                  TextField(
                    controller: notesCtrl,
                    decoration: const InputDecoration(
                      labelText: 'Notes (optional)',
                      hintText: 'Energy levels, PRs, etc.',
                    ),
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
                            final w = double.tryParse(weightCtrl.text.trim());
                            if (w == null || w <= 0) {
                              setSheetState(() {
                                modalError = 'Enter a valid weight in kg.';
                              });
                              return;
                            }
                            setSheetState(() {
                              saving = true;
                              modalError = null;
                            });
                            try {
                              final payload = <String, dynamic>{
                                'member': _profile!['id'],
                                'recorded_at': dateCtrl.text.trim(),
                                'weight': w,
                                'notes': notesCtrl.text.trim(),
                              };
                              void setOpt(String key, TextEditingController c) {
                                final raw = c.text.trim();
                                final v = double.tryParse(raw);
                                if (v != null && v > 0) {
                                  payload[key] = v;
                                } else if (isEditing && raw.isEmpty) {
                                  payload[key] = null;
                                }
                              }

                              setOpt('height', heightCtrl);
                              setOpt('body_fat_pct', bfCtrl);
                              setOpt('waist_cm', waistCtrl);
                              setOpt('chest_cm', chestCtrl);
                              setOpt('hips_cm', hipsCtrl);
                              setOpt('arms_cm', armsCtrl);

                              if (isEditing) {
                                await ApiClient.instance.dio.patch(
                                  'progress/${existing['id']}/',
                                  data: payload,
                                );
                              } else {
                                await ApiClient.instance.dio.post(
                                  'progress/',
                                  data: payload,
                                );
                              }
                              if (!ctx.mounted) return;
                              Navigator.pop(ctx);
                              if (!mounted) return;
                              setState(() => _message = isEditing
                                  ? 'Progress measurement updated!'
                                  : 'Progress measurement logged!');
                              await _loadData();
                            } catch (e) {
                              setSheetState(() {
                                saving = false;
                                modalError = errorText(
                                  e,
                                  'Could not save measurement.',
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
                        : Text(isEditing ? 'Update Measurement' : 'Save Measurement'),
                  ),
                ],
              ),
            );
          },
        );
      },
    );

    dateCtrl.dispose();
    weightCtrl.dispose();
    heightCtrl.dispose();
    bfCtrl.dispose();
    waistCtrl.dispose();
    chestCtrl.dispose();
    hipsCtrl.dispose();
    armsCtrl.dispose();
    notesCtrl.dispose();
  }

  Future<void> _deleteLog(Map<String, dynamic> log) async {
    final confirm = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text('Delete entry?'),
        content: Text(
          'Remove ${log['weight']} kg record from ${formatDate(log['recorded_at']?.toString())}?',
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(ctx, false),
            child: const Text('Cancel'),
          ),
          TextButton(
            onPressed: () => Navigator.pop(ctx, true),
            style: TextButton.styleFrom(foregroundColor: AppColors.rose),
            child: const Text('Delete'),
          ),
        ],
      ),
    );
    if (confirm != true) return;
    try {
      await ApiClient.instance.dio.delete('progress/${log['id']}/');
      if (!mounted) return;
      setState(() => _message = 'Measurement entry deleted.');
      await _loadData();
    } catch (e) {
      if (!mounted) return;
      setState(() => _error = errorText(e, 'Could not delete entry.'));
    }
  }

  Future<void> _openGoalSheet() async {
    final titleCtrl = TextEditingController();
    final curCtrl = TextEditingController(text: (_profile?['weight'] ?? '').toString());
    final targetCtrl = TextEditingController();
    final unitCtrl = TextEditingController(text: 'kg');
    final dateCtrl = TextEditingController(
      text: DateTime.now().add(const Duration(days: 30)).toIso8601String().split('T').first,
    );
    var saving = false;

    await showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      backgroundColor: AppColors.surface,
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(24)),
      ),
      builder: (ctx) => StatefulBuilder(
        builder: (ctx, setSheetState) => SingleChildScrollView(
          padding: EdgeInsets.fromLTRB(20, 20, 20, MediaQuery.of(ctx).viewInsets.bottom + 24),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              const Text('New Goal & Target Date', style: TextStyle(fontSize: 18, fontWeight: FontWeight.w800)),
              const SizedBox(height: 10),
              TextField(controller: titleCtrl, decoration: const InputDecoration(labelText: 'Goal Title *')),
              const SizedBox(height: 8),
              Row(
                children: [
                  Expanded(child: TextField(controller: curCtrl, keyboardType: const TextInputType.numberWithOptions(decimal: true), decoration: const InputDecoration(labelText: 'Current'))),
                  const SizedBox(width: 8),
                  Expanded(child: TextField(controller: targetCtrl, keyboardType: const TextInputType.numberWithOptions(decimal: true), decoration: const InputDecoration(labelText: 'Target *'))),
                  const SizedBox(width: 8),
                  Expanded(child: TextField(controller: unitCtrl, decoration: const InputDecoration(labelText: 'Unit'))),
                ],
              ),
              const SizedBox(height: 8),
              TextField(controller: dateCtrl, decoration: const InputDecoration(labelText: 'Target Date (YYYY-MM-DD)')),
              const SizedBox(height: 14),
              ElevatedButton(
                onPressed: saving
                    ? null
                    : () async {
                        final tVal = double.tryParse(targetCtrl.text.trim());
                        if (titleCtrl.text.trim().isEmpty || tVal == null) return;
                        setSheetState(() => saving = true);
                        try {
                          await ApiClient.instance.dio.post(
                            'goals/',
                            data: {
                              'title': titleCtrl.text.trim(),
                              'current_value': double.tryParse(curCtrl.text.trim()) ?? 0,
                              'target_value': tVal,
                              'unit': unitCtrl.text.trim().isEmpty ? 'kg' : unitCtrl.text.trim(),
                              'target_date': dateCtrl.text.trim(),
                            },
                          );
                          if (!ctx.mounted) return;
                          Navigator.pop(ctx);
                          if (!mounted) return;
                          setState(() => _message = 'Goal saved!');
                          await _loadData();
                        } catch (_) {
                          setSheetState(() => saving = false);
                        }
                      },
                child: Text(saving ? 'Saving...' : 'Save Goal'),
              ),
            ],
          ),
        ),
      ),
    );
    titleCtrl.dispose();
    curCtrl.dispose();
    targetCtrl.dispose();
    unitCtrl.dispose();
    dateCtrl.dispose();
  }

  Future<void> _toggleGoalComplete(Map<String, dynamic> g) async {
    try {
      final next = g['status'] == 'completed' ? 'active' : 'completed';
      await ApiClient.instance.dio.patch('goals/${g['id']}/', data: {'status': next});
      await _loadData();
    } catch (e) {
      if (!mounted) return;
      setState(() => _error = errorText(e, 'Could not update goal.'));
    }
  }

  Future<void> _pickAndUploadPhoto() async {
    try {
      final picker = ImagePicker();
      final picked = await picker.pickImage(source: ImageSource.gallery, imageQuality: 85);
      if (picked == null) return;
      final formData = FormData.fromMap({
        'image': await MultipartFile.fromFile(picked.path, filename: picked.name),
        'caption': 'Progress photo',
      });
      await ApiClient.instance.dio.post('progress-photos/', data: formData);
      if (!mounted) return;
      setState(() => _message = 'Progress photo uploaded!');
      await _loadData();
    } catch (e) {
      if (!mounted) return;
      setState(() => _error = errorText(e, 'Could not upload photo.'));
    }
  }

  Future<void> _deletePhoto(int id) async {
    try {
      await ApiClient.instance.dio.delete('progress-photos/$id/');
      if (!mounted) return;
      setState(() => _message = 'Photo deleted.');
      await _loadData();
    } catch (e) {
      if (!mounted) return;
      setState(() => _error = errorText(e, 'Could not delete photo.'));
    }
  }

  @override
  Widget build(BuildContext context) {
    final series = ((_summary?['series'] as List?) ?? const [])
        .whereType<Map>()
        .map((e) => Map<String, dynamic>.from(e))
        .toList();
    final recentDesc = series.reversed.toList();
    final attendance = (_summary?['attendance'] as Map?)?.cast<String, dynamic>() ?? {};
    final latestLog = (_summary?['latest'] as Map?)?.cast<String, dynamic>();

    final activeMetric = _metrics.firstWhere(
      (m) => m.key == _selectedMetricKey,
      orElse: () => _metrics.first,
    );
    final chartPoints = series
        .where((e) => e[activeMetric.key] != null && double.tryParse('${e[activeMetric.key]}') != null)
        .toList();

    final heightCm = asDouble(_profile?['height']);
    final weightKg = asDouble(_profile?['weight']);
    double? bmiVal;
    var bmiCategory = 'Not calculated';
    var bmiTone = BadgeTone.slate;
    if (heightCm > 0 && weightKg > 0) {
      final hM = heightCm / 100.0;
      bmiVal = weightKg / (hM * hM);
      if (bmiVal < 18.5) {
        bmiCategory = 'Underweight';
        bmiTone = BadgeTone.amber;
      } else if (bmiVal < 25) {
        bmiCategory = 'Normal Weight';
        bmiTone = BadgeTone.green;
      } else if (bmiVal < 30) {
        bmiCategory = 'Overweight';
        bmiTone = BadgeTone.amber;
      } else {
        bmiCategory = 'Obese';
        bmiTone = BadgeTone.rose;
      }
    }

    final sessionsAttended = attendance['total_present'] ?? 0;
    final streak = attendance['current_streak'] ?? 0;
    final bestStreak = attendance['best_streak'] ?? 0;
    final weightChange = _summary?['weight_change'];
    final totalEntries = (_summary?['total_entries'] as num?)?.toInt() ?? series.length;

    final deltas = [
      (label: 'Body Fat', val: latestLog?['body_fat_pct'], suffix: '%', delta: _summary?['body_fat_change']),
      (label: 'Waist', val: latestLog?['waist_cm'], suffix: 'cm', delta: _summary?['waist_change']),
      (label: 'Chest', val: latestLog?['chest_cm'], suffix: 'cm', delta: _summary?['chest_change']),
      (label: 'Arms', val: latestLog?['arms_cm'], suffix: 'cm', delta: _summary?['arms_change']),
      (label: 'Hips', val: latestLog?['hips_cm'], suffix: 'cm', delta: _summary?['hips_change']),
    ].where((d) => d.val != null).toList();

    return Scaffold(
      appBar: AppBar(
        title: const Text('My Progress'),
        actions: [
          TextButton.icon(
            onPressed: () => _openLogSheet(),
            icon: const Icon(Icons.add),
            label: const Text('Log'),
          ),
        ],
      ),
      body: RefreshIndicator(
        onRefresh: _loadData,
        child: ListView(
          padding: const EdgeInsets.all(18),
          children: [
            SectionHeader(
              eyebrow: 'BODY METRICS & TRENDS',
              title: 'Progress Tracker',
              subtitle: 'Weight trends, BMI assessment, tape deltas & streaks',
              trailing: ElevatedButton.icon(
                onPressed: () => _openLogSheet(),
                icon: const Icon(Icons.add, size: 18),
                label: const Text('Log Entry'),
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
            const SizedBox(height: 16),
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
                      icon: Icons.fitness_center_outlined,
                      label: 'Sessions',
                      value: '$sessionsAttended',
                      color: AppColors.primaryDark,
                      bg: AppColors.primaryLight,
                    ),
                  ),
                  const SizedBox(width: 10),
                  Expanded(
                    child: StatCard(
                      icon: Icons.local_fire_department_outlined,
                      label: 'Streak (Best ${bestStreak}d)',
                      value: '${streak}d',
                      color: AppColors.violet,
                      bg: AppColors.violetBg,
                    ),
                  ),
                  const SizedBox(width: 10),
                  Expanded(
                    child: StatCard(
                      icon: Icons.monitor_weight_outlined,
                      label: 'Change',
                      value: _formatSigned(weightChange, 'kg'),
                      color: AppColors.amber,
                      bg: AppColors.amberBg,
                    ),
                  ),
                ],
              ),
              const SizedBox(height: 16),
              SizedBox(
                height: 36,
                child: ListView.separated(
                  scrollDirection: Axis.horizontal,
                  itemCount: _ranges.length,
                  separatorBuilder: (_, __) => const SizedBox(width: 8),
                  itemBuilder: (_, idx) {
                    final r = _ranges[idx];
                    return ChoiceChip(
                      label: Text(r.label),
                      selected: _selectedRange == r.key,
                      onSelected: (_) {
                        setState(() => _selectedRange = r.key);
                        _loadData();
                      },
                      selectedColor: AppColors.primaryLight,
                      showCheckmark: false,
                    );
                  },
                ),
              ),
              const SizedBox(height: 10),
              SizedBox(
                height: 36,
                child: ListView.separated(
                  scrollDirection: Axis.horizontal,
                  itemCount: _metrics.length,
                  separatorBuilder: (_, __) => const SizedBox(width: 8),
                  itemBuilder: (_, idx) {
                    final m = _metrics[idx];
                    return ChoiceChip(
                      label: Text(m.label),
                      selected: _selectedMetricKey == m.key,
                      onSelected: (_) => setState(() => _selectedMetricKey = m.key),
                      selectedColor: AppColors.coralLight,
                      showCheckmark: false,
                    );
                  },
                ),
              ),
              const SizedBox(height: 12),
              Row(
                mainAxisAlignment: MainAxisAlignment.spaceBetween,
                children: [
                  Text(
                    '${activeMetric.label} Trend Chart',
                    style: const TextStyle(
                      fontSize: 16,
                      fontWeight: FontWeight.w800,
                      color: AppColors.text,
                    ),
                  ),
                  if (chartPoints.isNotEmpty)
                    AppBadge(
                      label:
                          'Now ${chartPoints.last[activeMetric.key]}${activeMetric.unit.isNotEmpty ? ' ${activeMetric.unit}' : ''}',
                      tone: BadgeTone.green,
                    ),
                ],
              ),
              const SizedBox(height: 10),
              Card(
                child: Padding(
                  padding: const EdgeInsets.all(16),
                  child: chartPoints.isEmpty
                      ? Padding(
                          padding: const EdgeInsets.symmetric(vertical: 16),
                          child: Text(
                            'No ${activeMetric.label.toLowerCase()} measurements recorded in this timeframe.',
                            textAlign: TextAlign.center,
                            style: const TextStyle(color: AppColors.textMuted),
                          ),
                        )
                      : Column(
                          crossAxisAlignment: CrossAxisAlignment.stretch,
                          children: [
                            SizedBox(
                              height: 175,
                              child: CustomPaint(
                                painter: _MetricTrendPainter(
                                  points: chartPoints.length > 10
                                      ? chartPoints.sublist(chartPoints.length - 10)
                                      : chartPoints,
                                  metricKey: activeMetric.key,
                                  lineColor: activeMetric.color,
                                ),
                                child: const SizedBox.expand(),
                              ),
                            ),
                            const SizedBox(height: 10),
                            Text(
                              'Last ${math.min(10, chartPoints.length)} log(s) · Start ${chartPoints.first[activeMetric.key]}${activeMetric.unit} → Now ${chartPoints.last[activeMetric.key]}${activeMetric.unit}',
                              textAlign: TextAlign.center,
                              style: const TextStyle(
                                fontSize: 12,
                                color: AppColors.textMuted,
                              ),
                            ),
                          ],
                        ),
                ),
              ),
              const SizedBox(height: 18),
              const Text(
                'Body Mass Index & Snapshot',
                style: TextStyle(
                  fontSize: 16,
                  fontWeight: FontWeight.w800,
                  color: AppColors.text,
                ),
              ),
              const SizedBox(height: 10),
              Card(
                child: Padding(
                  padding: const EdgeInsets.all(16),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.stretch,
                    children: [
                      Row(
                        children: [
                          Expanded(
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                const Text(
                                  'Body Mass Index (BMI)',
                                  style: TextStyle(
                                    fontWeight: FontWeight.w800,
                                    fontSize: 15,
                                    color: AppColors.text,
                                  ),
                                ),
                                const SizedBox(height: 2),
                                Text(
                                  bmiVal != null
                                      ? 'From ${heightCm.toStringAsFixed(0)} cm & ${weightKg.toStringAsFixed(1)} kg'
                                      : 'Update height & weight to compute BMI',
                                  style: const TextStyle(
                                    fontSize: 12,
                                    color: AppColors.textMuted,
                                  ),
                                ),
                              ],
                            ),
                          ),
                          AppBadge(label: bmiCategory, tone: bmiTone),
                        ],
                      ),
                      const SizedBox(height: 12),
                      Row(
                        crossAxisAlignment: CrossAxisAlignment.baseline,
                        textBaseline: TextBaseline.alphabetic,
                        children: [
                          Text(
                            bmiVal != null ? bmiVal.toStringAsFixed(1) : '—',
                            style: const TextStyle(
                              fontSize: 32,
                              fontWeight: FontWeight.w800,
                              color: AppColors.primaryDark,
                            ),
                          ),
                          const SizedBox(width: 6),
                          const Text(
                            'kg/m²',
                            style: TextStyle(
                              fontSize: 13,
                              fontWeight: FontWeight.w600,
                              color: AppColors.textMuted,
                            ),
                          ),
                        ],
                      ),
                      if (bmiVal != null) ...[
                        const SizedBox(height: 10),
                        LayoutBuilder(
                          builder: (_, constraints) {
                            final norm = ((bmiVal! - 15) / 20).clamp(0.0, 1.0);
                            return Stack(
                              clipBehavior: Clip.none,
                              children: [
                                Container(
                                  height: 10,
                                  decoration: BoxDecoration(
                                    borderRadius: BorderRadius.circular(999),
                                    gradient: const LinearGradient(
                                      colors: [
                                        AppColors.amber,
                                        AppColors.primary,
                                        AppColors.rose,
                                      ],
                                    ),
                                  ),
                                ),
                                Positioned(
                                  left: (constraints.maxWidth - 14) * norm,
                                  top: -3,
                                  child: Container(
                                    width: 14,
                                    height: 14,
                                    decoration: BoxDecoration(
                                      color: AppColors.text,
                                      shape: BoxShape.circle,
                                      border: Border.all(color: Colors.white, width: 2),
                                    ),
                                  ),
                                ),
                              ],
                            );
                          },
                        ),
                      ],
                      if (deltas.isNotEmpty) ...[
                        const SizedBox(height: 16),
                        Wrap(
                          spacing: 8,
                          runSpacing: 8,
                          children: deltas.map((d) {
                            return Container(
                              padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 8),
                              decoration: BoxDecoration(
                                color: AppColors.bg,
                                borderRadius: BorderRadius.circular(12),
                                border: Border.all(color: AppColors.border),
                              ),
                              child: Column(
                                crossAxisAlignment: CrossAxisAlignment.start,
                                children: [
                                  Text(
                                    d.label,
                                    style: const TextStyle(
                                      fontSize: 11,
                                      color: AppColors.textMuted,
                                    ),
                                  ),
                                  Text(
                                    '${d.val} ${d.suffix}',
                                    style: const TextStyle(
                                      fontWeight: FontWeight.w800,
                                      fontSize: 13.5,
                                      color: AppColors.text,
                                    ),
                                  ),
                                  if (d.delta != null)
                                    Text(
                                      _formatSigned(d.delta, d.suffix),
                                      style: const TextStyle(
                                        fontSize: 11,
                                        fontWeight: FontWeight.w700,
                                        color: AppColors.primaryDark,
                                      ),
                                    ),
                                ],
                              ),
                            );
                          }).toList(),
                        ),
                      ],
                    ],
                  ),
                ),
              ),
              const SizedBox(height: 18),
              Row(
                mainAxisAlignment: MainAxisAlignment.spaceBetween,
                children: [
                  Text(
                    'Measurement History (${recentDesc.length}${totalEntries > recentDesc.length ? ' of $totalEntries' : ''})',
                    style: const TextStyle(
                      fontSize: 16,
                      fontWeight: FontWeight.w800,
                      color: AppColors.text,
                    ),
                  ),
                ],
              ),
              const SizedBox(height: 10),
              if (recentDesc.isEmpty)
                EmptyCard(
                  icon: Icons.straighten_outlined,
                  title: totalEntries > 0 ? 'No Logs in Range' : 'No Logged Measurements',
                  description: totalEntries > 0
                      ? 'Switch timeframe to All to inspect older measurements.'
                      : 'Record weight, body fat %, or tape measurements anytime.',
                )
              else
                ...recentDesc.map((entry) {
                  final extras = <String>[
                    if (entry['bmi'] != null) 'BMI ${entry['bmi']}',
                    if (entry['body_fat_pct'] != null) 'BF ${entry['body_fat_pct']}%',
                    if (entry['waist_cm'] != null) 'Waist ${entry['waist_cm']}cm',
                    if (entry['chest_cm'] != null) 'Chest ${entry['chest_cm']}cm',
                    if (entry['hips_cm'] != null) 'Hips ${entry['hips_cm']}cm',
                    if (entry['arms_cm'] != null) 'Arms ${entry['arms_cm']}cm',
                  ];
                  return Padding(
                    padding: const EdgeInsets.only(bottom: 10),
                    child: Card(
                      child: ListTile(
                        leading: Container(
                          padding: const EdgeInsets.all(9),
                          decoration: BoxDecoration(
                            color: AppColors.primaryLight,
                            borderRadius: BorderRadius.circular(10),
                          ),
                          child: const Icon(
                            Icons.monitor_weight_outlined,
                            color: AppColors.primaryDark,
                            size: 20,
                          ),
                        ),
                        title: Text(
                          '${entry['weight']} kg · ${formatDate(entry['recorded_at']?.toString())}',
                          style: const TextStyle(fontWeight: FontWeight.w700, fontSize: 14),
                        ),
                        subtitle: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            if (extras.isNotEmpty)
                              Text(
                                extras.join(' · '),
                                style: const TextStyle(
                                  fontSize: 12,
                                  color: AppColors.textSub,
                                ),
                              ),
                            if ((entry['notes'] ?? '').toString().isNotEmpty)
                              Text(
                                entry['notes'].toString(),
                                style: const TextStyle(
                                  fontSize: 12,
                                  color: AppColors.textMuted,
                                ),
                              ),
                          ],
                        ),
                        trailing: Row(
                          mainAxisSize: MainAxisSize.min,
                          children: [
                            IconButton(
                              icon: const Icon(Icons.edit_outlined, color: AppColors.primaryDark),
                              onPressed: () => _openLogSheet(existing: entry),
                            ),
                            IconButton(
                              icon: const Icon(Icons.delete_outline, color: AppColors.rose),
                              onPressed: () => _deleteLog(entry),
                            ),
                          ],
                        ),
                      ),
                    ),
                  );
                }),
              const SizedBox(height: 18),
              Row(
                mainAxisAlignment: MainAxisAlignment.spaceBetween,
                children: [
                  const Text(
                    'Goals & Target Dates',
                    style: TextStyle(fontSize: 16, fontWeight: FontWeight.w800, color: AppColors.text),
                  ),
                  TextButton.icon(
                    onPressed: _openGoalSheet,
                    icon: const Icon(Icons.add, size: 17),
                    label: const Text('Add Goal'),
                  ),
                ],
              ),
              const SizedBox(height: 6),
              if (_goals.isEmpty)
                const EmptyCard(
                  icon: Icons.flag_outlined,
                  title: 'No Goals Yet',
                  description: 'Add weight, strength, or visit targets with target dates.',
                )
              else
                ..._goals.map((g) {
                  final done = g['status'] == 'completed';
                  return Padding(
                    padding: const EdgeInsets.only(bottom: 8),
                    child: Card(
                      child: ListTile(
                        title: Text((g['title'] ?? '').toString(), style: const TextStyle(fontWeight: FontWeight.w700)),
                        subtitle: Text('${g['current_value']} / ${g['target_value']} ${g['unit']} · Target ${formatDate(g['target_date']?.toString())}'),
                        trailing: TextButton(
                          onPressed: () => _toggleGoalComplete(g),
                          child: Text(done ? 'Done' : 'Complete'),
                        ),
                      ),
                    ),
                  );
                }),
              const SizedBox(height: 18),
              Row(
                mainAxisAlignment: MainAxisAlignment.spaceBetween,
                children: [
                  Text(
                    'Progress Photos (${_photos.length})',
                    style: const TextStyle(fontSize: 16, fontWeight: FontWeight.w800, color: AppColors.text),
                  ),
                  TextButton.icon(
                    onPressed: _pickAndUploadPhoto,
                    icon: const Icon(Icons.add_a_photo_outlined, size: 17),
                    label: const Text('Upload'),
                  ),
                ],
              ),
              const SizedBox(height: 8),
              if (_photos.isEmpty)
                const EmptyCard(
                  icon: Icons.photo_camera_outlined,
                  title: 'No Progress Photos',
                  description: 'Tap Upload above to save visual check-in photos.',
                )
              else
                GridView.builder(
                  shrinkWrap: true,
                  physics: const NeverScrollableScrollPhysics(),
                  itemCount: _photos.length,
                  gridDelegate: const SliverGridDelegateWithFixedCrossAxisCount(
                    crossAxisCount: 2,
                    crossAxisSpacing: 10,
                    mainAxisSpacing: 10,
                    childAspectRatio: 0.9,
                  ),
                  itemBuilder: (_, idx) {
                    final ph = _photos[idx];
                    return Card(
                      clipBehavior: Clip.antiAlias,
                      child: Stack(
                        fit: StackFit.expand,
                        children: [
                          Image.network(
                            (ph['image_url'] ?? '').toString(),
                            fit: BoxFit.cover,
                            errorBuilder: (_, _, _) => const Center(child: Icon(Icons.broken_image)),
                          ),
                          Positioned(
                            right: 4,
                            top: 4,
                            child: CircleAvatar(
                              radius: 15,
                              backgroundColor: Colors.white,
                              child: IconButton(
                                padding: EdgeInsets.zero,
                                icon: const Icon(Icons.delete_outline, size: 16, color: AppColors.rose),
                                onPressed: () => _deletePhoto(ph['id'] as int),
                              ),
                            ),
                          ),
                        ],
                      ),
                    );
                  },
                ),
            ],
          ],
        ),
      ),
    );
  }
}

class _MetricTrendPainter extends CustomPainter {
  _MetricTrendPainter({
    required this.points,
    required this.metricKey,
    required this.lineColor,
  });

  final List<Map<String, dynamic>> points;
  final String metricKey;
  final Color lineColor;

  @override
  void paint(Canvas canvas, Size size) {
    if (points.isEmpty) return;

    const topPad = 24.0;
    const bottomPad = 26.0;
    const sidePad = 22.0;
    final chartW = size.width - sidePad * 2;
    final chartH = math.max(20.0, size.height - topPad - bottomPad);

    final values = points.map((p) => asDouble(p[metricKey])).toList();
    final minV = values.reduce(math.min);
    final maxV = values.reduce(math.max);
    final span = math.max(0.5, maxV - minV);
    final minIdx = values.indexOf(minV);
    final maxIdx = values.indexOf(maxV);

    final gridPaint = Paint()
      ..color = AppColors.border
      ..strokeWidth = 1;
    for (var i = 0; i <= 2; i++) {
      final y = topPad + (chartH / 2) * i;
      canvas.drawLine(
        Offset(sidePad, y),
        Offset(size.width - sidePad, y),
        gridPaint,
      );
    }

    final coords = <Offset>[];
    for (var i = 0; i < points.length; i++) {
      final x = points.length == 1
          ? sidePad + chartW / 2
          : sidePad + (chartW * i / (points.length - 1));
      final norm = (values[i] - minV) / span;
      final y = points.length == 1
          ? topPad + chartH / 2
          : topPad + chartH - (norm * chartH);
      coords.add(Offset(x, y));
    }

    if (coords.length >= 2) {
      final areaPath = Path()..moveTo(coords.first.dx, topPad + chartH);
      for (final c in coords) {
        areaPath.lineTo(c.dx, c.dy);
      }
      areaPath.lineTo(coords.last.dx, topPad + chartH);
      areaPath.close();

      final areaPaint = Paint()
        ..shader = LinearGradient(
          begin: Alignment.topCenter,
          end: Alignment.bottomCenter,
          colors: [
            lineColor.withValues(alpha: 0.28),
            lineColor.withValues(alpha: 0.02),
          ],
        ).createShader(Rect.fromLTWH(sidePad, topPad, chartW, chartH));
      canvas.drawPath(areaPath, areaPaint);

      final linePath = Path()..moveTo(coords.first.dx, coords.first.dy);
      for (var i = 1; i < coords.length; i++) {
        linePath.lineTo(coords[i].dx, coords[i].dy);
      }
      final linePaint = Paint()
        ..color = lineColor
        ..strokeWidth = 2.6
        ..style = PaintingStyle.stroke
        ..strokeCap = StrokeCap.round
        ..strokeJoin = StrokeJoin.round;
      canvas.drawPath(linePath, linePaint);
    }

    final dotFill = Paint()..color = AppColors.surface;
    final dotStroke = Paint()
      ..color = lineColor
      ..strokeWidth = 2.5
      ..style = PaintingStyle.stroke;

    for (var i = 0; i < coords.length; i++) {
      final c = coords[i];
      canvas.drawCircle(c, i == coords.length - 1 ? 5.5 : 4.5, dotFill);
      canvas.drawCircle(c, i == coords.length - 1 ? 5.5 : 4.5, dotStroke);

      final showLabel = points.length <= 6 ||
          i == 0 ||
          i == points.length - 1 ||
          i == minIdx ||
          i == maxIdx;
      if (showLabel) {
        final wText = TextPainter(
          text: TextSpan(
            text: values[i].toStringAsFixed(1),
            style: TextStyle(
              fontSize: 10.5,
              fontWeight: FontWeight.w700,
              color: lineColor,
            ),
          ),
          textDirection: TextDirection.ltr,
        )..layout();
        wText.paint(canvas, Offset(c.dx - wText.width / 2, c.dy - 18));
      }

      if (points.length <= 6 || i == 0 || i == points.length - 1 || i % 2 == 0) {
        final rawDate = (points[i]['recorded_at'] ?? '').toString();
        final shortDate = rawDate.length >= 10 ? rawDate.substring(5, 10) : rawDate;
        final dText = TextPainter(
          text: TextSpan(
            text: shortDate,
            style: const TextStyle(
              fontSize: 10,
              color: AppColors.textMuted,
            ),
          ),
          textDirection: TextDirection.ltr,
        )..layout();
        dText.paint(canvas, Offset(c.dx - dText.width / 2, topPad + chartH + 8));
      }
    }
  }

  @override
  bool shouldRepaint(covariant _MetricTrendPainter oldDelegate) =>
      oldDelegate.points != points ||
      oldDelegate.metricKey != metricKey ||
      oldDelegate.lineColor != lineColor;
}

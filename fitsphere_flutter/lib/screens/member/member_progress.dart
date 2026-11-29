import 'dart:math' as math;

import 'package:flutter/material.dart';

import '../../core/theme.dart';
import '../../services/api_client.dart';
import '../../utils/formatters.dart';
import '../../widgets/common.dart';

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
  List<Map<String, dynamic>> _attendance = [];
  Map<String, dynamic>? _summary;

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
      final results = await Future.wait([
        ApiClient.instance.dio.get('me/'),
        ApiClient.instance.fetchAll('attendance/'),
        ApiClient.instance.dio.get('progress/summary/'),
      ]);
      if (!mounted) return;
      final meData = (results[0] as dynamic).data as Map<String, dynamic>? ?? {};
      final progData = (results[2] as dynamic).data as Map<String, dynamic>? ?? {};
      setState(() {
        _profile = meData['member'] as Map<String, dynamic>?;
        _attendance = results[1] as List<Map<String, dynamic>>;
        _summary = progData;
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

  int _calculateStreak(List<Map<String, dynamic>> records) {
    final presentDates = records
        .where((a) => a['status'] == 'present' && a['date'] != null)
        .map((a) => a['date'].toString().substring(0, 10))
        .toSet()
        .toList()
      ..sort((a, b) => b.compareTo(a));
    if (presentDates.isEmpty) return 0;

    final now = DateTime.now();
    final today = DateTime(now.year, now.month, now.day);
    var current = DateTime.tryParse(presentDates.first);
    if (current == null || today.difference(current).inDays > 1) return 0;

    var streak = 1;
    for (var i = 1; i < presentDates.length; i++) {
      final prev = DateTime.tryParse(presentDates[i]);
      if (prev == null) break;
      if (current!.difference(prev).inDays == 1) {
        streak += 1;
        current = prev;
      } else {
        break;
      }
    }
    return streak;
  }

  Future<void> _openLogSheet() async {
    if (_profile?['id'] == null) {
      setState(() => _error = 'Member profile is not linked yet.');
      return;
    }

    final dateCtrl = TextEditingController(
      text: DateTime.now().toIso8601String().split('T').first,
    );
    final weightCtrl = TextEditingController(
      text: (_profile?['weight'] ?? '').toString(),
    );
    final heightCtrl = TextEditingController(
      text: (_profile?['height'] ?? '').toString(),
    );
    final bfCtrl = TextEditingController();
    final waistCtrl = TextEditingController();
    final chestCtrl = TextEditingController();
    final armsCtrl = TextEditingController();
    final notesCtrl = TextEditingController();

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
                      const Expanded(
                        child: Text(
                          'Log Measurements',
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
                              void addOpt(String key, TextEditingController c) {
                                final v = double.tryParse(c.text.trim());
                                if (v != null && v > 0) payload[key] = v;
                              }

                              addOpt('height', heightCtrl);
                              addOpt('body_fat_pct', bfCtrl);
                              addOpt('waist_cm', waistCtrl);
                              addOpt('chest_cm', chestCtrl);
                              addOpt('arms_cm', armsCtrl);

                              await ApiClient.instance.dio.post(
                                'progress/',
                                data: payload,
                              );
                              if (!ctx.mounted) return;
                              Navigator.pop(ctx);
                              if (!mounted) return;
                              setState(() => _message = 'Progress measurement logged!');
                              await _loadData();
                            } catch (e) {
                              setSheetState(() {
                                saving = false;
                                modalError = errorText(
                                  e,
                                  'Could not log measurement.',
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
                        : const Text('Save Measurement'),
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

  @override
  Widget build(BuildContext context) {
    final series = ((_summary?['series'] as List?) ?? const [])
        .whereType<Map>()
        .map((e) => Map<String, dynamic>.from(e))
        .toList();
    final recentDesc = series.reversed.toList();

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

    final sessionsAttended =
        _attendance.where((a) => a['status'] == 'present').length;
    final streak = _calculateStreak(_attendance);
    final weightChange = _summary?['weight_change'];

    return Scaffold(
      appBar: AppBar(
        title: const Text('My Progress'),
        actions: [
          TextButton.icon(
            onPressed: _openLogSheet,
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
              subtitle: 'Weight history, BMI assessment, and body measurements',
              trailing: ElevatedButton.icon(
                onPressed: _openLogSheet,
                icon: const Icon(Icons.add, size: 18),
                label: const Text('Log Weight'),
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
                      label: 'Day Streak',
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
                      value: weightChange == null
                          ? '—'
                          : '${asDouble(weightChange) > 0 ? '+' : ''}$weightChange kg',
                      color: AppColors.amber,
                      bg: AppColors.amberBg,
                    ),
                  ),
                ],
              ),
              const SizedBox(height: 18),
              Row(
                mainAxisAlignment: MainAxisAlignment.spaceBetween,
                children: [
                  const Text(
                    'Weight Trend Chart',
                    style: TextStyle(
                      fontSize: 16,
                      fontWeight: FontWeight.w800,
                      color: AppColors.text,
                    ),
                  ),
                  if (_summary?['current_weight'] != null)
                    AppBadge(
                      label: 'Now ${_summary!['current_weight']} kg',
                      tone: BadgeTone.green,
                    ),
                ],
              ),
              const SizedBox(height: 10),
              Card(
                child: Padding(
                  padding: const EdgeInsets.all(16),
                  child: series.isEmpty
                      ? const Padding(
                          padding: EdgeInsets.symmetric(vertical: 16),
                          child: Text(
                            'Tap "Log Weight" above to track your weight & BMI trend over time.',
                            textAlign: TextAlign.center,
                            style: TextStyle(color: AppColors.textMuted),
                          ),
                        )
                      : Column(
                          crossAxisAlignment: CrossAxisAlignment.stretch,
                          children: [
                            SizedBox(
                              height: 170,
                              child: CustomPaint(
                                painter: _WeightTrendPainter(
                                  series.length > 8
                                      ? series.sublist(series.length - 8)
                                      : series,
                                ),
                                child: const SizedBox.expand(),
                              ),
                            ),
                            const SizedBox(height: 10),
                            Text(
                              'Showing last ${math.min(8, series.length)} log(s) · Start ${_summary?['starting_weight'] ?? '—'} kg → Now ${_summary?['current_weight'] ?? '—'} kg',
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
                'Body Mass Index & Baseline',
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
                    ],
                  ),
                ),
              ),
              const SizedBox(height: 18),
              const Text(
                'Measurement History',
                style: TextStyle(
                  fontSize: 16,
                  fontWeight: FontWeight.w800,
                  color: AppColors.text,
                ),
              ),
              const SizedBox(height: 10),
              if (recentDesc.isEmpty)
                const EmptyCard(
                  icon: Icons.straighten_outlined,
                  title: 'No Logged Measurements',
                  description: 'Record weight, body fat %, or tape measurements anytime.',
                )
              else
                ...recentDesc.map((entry) {
                  final extras = <String>[
                    if (entry['body_fat_pct'] != null) 'BF ${entry['body_fat_pct']}%',
                    if (entry['waist_cm'] != null) 'Waist ${entry['waist_cm']}cm',
                    if (entry['chest_cm'] != null) 'Chest ${entry['chest_cm']}cm',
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
                        trailing: IconButton(
                          icon: const Icon(Icons.delete_outline, color: AppColors.rose),
                          onPressed: () => _deleteLog(entry),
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

class _WeightTrendPainter extends CustomPainter {
  _WeightTrendPainter(this.points);

  final List<Map<String, dynamic>> points;

  @override
  void paint(Canvas canvas, Size size) {
    if (points.isEmpty) return;

    const topPad = 24.0;
    const bottomPad = 26.0;
    const sidePad = 22.0;
    final chartW = size.width - sidePad * 2;
    final chartH = math.max(20.0, size.height - topPad - bottomPad);

    final weights = points.map((p) => asDouble(p['weight'])).toList();
    final minW = weights.reduce(math.min);
    final maxW = weights.reduce(math.max);
    final span = math.max(1.0, maxW - minW);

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
      final norm = (weights[i] - minW) / span;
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
            AppColors.primary.withValues(alpha: 0.28),
            AppColors.primary.withValues(alpha: 0.02),
          ],
        ).createShader(Rect.fromLTWH(sidePad, topPad, chartW, chartH));
      canvas.drawPath(areaPath, areaPaint);

      final linePath = Path()..moveTo(coords.first.dx, coords.first.dy);
      for (var i = 1; i < coords.length; i++) {
        linePath.lineTo(coords[i].dx, coords[i].dy);
      }
      final linePaint = Paint()
        ..color = AppColors.primary
        ..strokeWidth = 2.6
        ..style = PaintingStyle.stroke
        ..strokeCap = StrokeCap.round
        ..strokeJoin = StrokeJoin.round;
      canvas.drawPath(linePath, linePaint);
    }

    final dotFill = Paint()..color = AppColors.surface;
    final dotStroke = Paint()
      ..color = AppColors.primaryDark
      ..strokeWidth = 2.5
      ..style = PaintingStyle.stroke;

    for (var i = 0; i < coords.length; i++) {
      final c = coords[i];
      canvas.drawCircle(c, 5, dotFill);
      canvas.drawCircle(c, 5, dotStroke);

      final wText = TextPainter(
        text: TextSpan(
          text: '${weights[i]}',
          style: const TextStyle(
            fontSize: 10.5,
            fontWeight: FontWeight.w700,
            color: AppColors.primaryDark,
          ),
        ),
        textDirection: TextDirection.ltr,
      )..layout();
      wText.paint(canvas, Offset(c.dx - wText.width / 2, c.dy - 18));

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

  @override
  bool shouldRepaint(covariant _WeightTrendPainter oldDelegate) =>
      oldDelegate.points != points;
}

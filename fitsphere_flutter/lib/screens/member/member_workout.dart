import 'package:flutter/material.dart';

import '../../core/theme.dart';
import '../../services/api_client.dart';
import '../../utils/formatters.dart';
import '../../widgets/common.dart';
import '../../widgets/workout_split_schedule.dart';

class MemberWorkoutScreen extends StatefulWidget {
  const MemberWorkoutScreen({super.key});

  @override
  State<MemberWorkoutScreen> createState() => _MemberWorkoutScreenState();
}

class _MemberWorkoutScreenState extends State<MemberWorkoutScreen> {
  bool _loading = true;
  String? _error;
  String? _notice;
  Map<String, dynamic>? _activePlan;
  List<Map<String, dynamic>> _logs = [];
  List<Map<String, dynamic>> _prs = [];

  @override
  void initState() {
    super.initState();
    _loadData();
  }

  Future<void> _loadData() async {
    setState(() {
      _error = null;
      if (_activePlan == null) _loading = true;
    });
    try {
      final results = await Future.wait<dynamic>([
        ApiClient.instance.fetchAll('workouts/'),
        ApiClient.instance.fetchAll('workout-logs/'),
        ApiClient.instance.dio.get('workout-logs/personal-records/'),
      ]);
      if (!mounted) return;
      final rows = results[0] as List<Map<String, dynamic>>;
      final logRows = results[1] as List<Map<String, dynamic>>;
      final prRaw = results[2].data;
      setState(() {
        _activePlan = rows.isEmpty ? null : rows.first;
        _logs = logRows;
        _prs = prRaw is List
            ? prRaw.whereType<Map>().map((e) => Map<String, dynamic>.from(e)).toList()
            : [];
        _loading = false;
      });
    } catch (e) {
      if (!mounted) return;
      setState(() {
        _error = errorText(e, 'Failed to load workout routine.');
        _loading = false;
      });
    }
  }

  Future<void> _openLogSheet([Map<String, dynamic>? prefillExercise]) async {
    final exercises = ((_activePlan?['exercises'] as List?) ?? const [])
        .whereType<Map>()
        .map((e) => Map<String, dynamic>.from(e))
        .toList();
    int? selectedExId = prefillExercise?['id'] as int?;
    final nameCtrl = TextEditingController(
      text: (prefillExercise?['name'] ?? (exercises.isNotEmpty ? exercises.first['name'] : ''))
          .toString(),
    );
    if (selectedExId == null && exercises.isNotEmpty && prefillExercise == null) {
      selectedExId = exercises.first['id'] as int?;
    }
    final setsCtrl = TextEditingController(
      text: (prefillExercise?['sets'] ?? '3').toString(),
    );
    final repsCtrl = TextEditingController(
      text: (prefillExercise?['reps'] ?? '10').toString(),
    );
    final weightCtrl = TextEditingController(text: '20');
    final notesCtrl = TextEditingController();
    bool saving = false;

    await showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      builder: (ctx) => StatefulBuilder(
        builder: (ctx, setSheetState) => Padding(
          padding: EdgeInsets.fromLTRB(
            18,
            18,
            18,
            18 + MediaQuery.of(ctx).viewInsets.bottom,
          ),
          child: SingleChildScrollView(
            child: Column(
              mainAxisSize: MainAxisSize.min,
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                const Text(
                  'Log Workout Set / Weight',
                  style: TextStyle(fontSize: 17, fontWeight: FontWeight.w800),
                ),
                const SizedBox(height: 12),
                if (exercises.isNotEmpty) ...[
                  DropdownButtonFormField<int?>(
                    initialValue: selectedExId,
                    decoration: const InputDecoration(labelText: 'From Current Plan (optional)'),
                    items: [
                      const DropdownMenuItem<int?>(value: null, child: Text('Custom Exercise')),
                      ...exercises.map(
                        (e) => DropdownMenuItem<int?>(
                          value: e['id'] as int?,
                          child: Text((e['name'] ?? '').toString()),
                        ),
                      ),
                    ],
                    onChanged: (val) {
                      setSheetState(() {
                        selectedExId = val;
                        if (val != null) {
                          final match = exercises.firstWhere(
                            (e) => e['id'] == val,
                            orElse: () => <String, dynamic>{},
                          );
                          if (match.isNotEmpty) {
                            nameCtrl.text = (match['name'] ?? '').toString();
                            setsCtrl.text = (match['sets'] ?? '3').toString();
                            repsCtrl.text = (match['reps'] ?? '10').toString();
                          }
                        }
                      });
                    },
                  ),
                  const SizedBox(height: 10),
                ],
                TextField(
                  controller: nameCtrl,
                  decoration: const InputDecoration(labelText: 'Exercise Name'),
                ),
                const SizedBox(height: 10),
                Row(
                  children: [
                    Expanded(
                      child: TextField(
                        controller: setsCtrl,
                        keyboardType: TextInputType.number,
                        decoration: const InputDecoration(labelText: 'Sets'),
                      ),
                    ),
                    const SizedBox(width: 8),
                    Expanded(
                      child: TextField(
                        controller: repsCtrl,
                        keyboardType: TextInputType.number,
                        decoration: const InputDecoration(labelText: 'Reps'),
                      ),
                    ),
                    const SizedBox(width: 8),
                    Expanded(
                      child: TextField(
                        controller: weightCtrl,
                        keyboardType: const TextInputType.numberWithOptions(decimal: true),
                        decoration: const InputDecoration(labelText: 'Weight (kg)'),
                      ),
                    ),
                  ],
                ),
                const SizedBox(height: 10),
                TextField(
                  controller: notesCtrl,
                  decoration: const InputDecoration(labelText: 'Notes (optional)'),
                ),
                const SizedBox(height: 14),
                ElevatedButton(
                  onPressed: saving
                      ? null
                      : () async {
                          final exName = nameCtrl.text.trim();
                          if (exName.isEmpty) return;
                          setSheetState(() => saving = true);
                          try {
                            final res = await ApiClient.instance.dio.post(
                              'workout-logs/',
                              data: {
                                if (_activePlan?['id'] != null) 'workout_plan': _activePlan!['id'],
                                if (selectedExId != null) 'exercise': selectedExId,
                                'exercise_name': exName,
                                'sets_completed': int.tryParse(setsCtrl.text.trim()) ?? 1,
                                'reps_completed': int.tryParse(repsCtrl.text.trim()) ?? 1,
                                'weight_kg': double.tryParse(weightCtrl.text.trim()) ?? 0,
                                'notes': notesCtrl.text.trim(),
                              },
                            );
                            if (!ctx.mounted) return;
                            Navigator.pop(ctx);
                            final row = Map<String, dynamic>.from(res.data as Map);
                            if (!mounted) return;
                            setState(() {
                              _notice = row['is_pr'] == true
                                  ? 'New PR on ${row['exercise_name']}! ${row['weight_kg']} kg (est. 1RM ${row['estimated_1rm']} kg)'
                                  : 'Logged ${row['exercise_name']} (${row['sets_completed']}x${row['reps_completed']} @ ${row['weight_kg']} kg)';
                            });
                            await _loadData();
                          } catch (e) {
                            setSheetState(() => saving = false);
                            if (!mounted) return;
                            setState(() => _error = errorText(e, 'Could not save workout log.'));
                          }
                        },
                  child: Text(saving ? 'Saving...' : 'Save Workout Log'),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }

  Future<void> _deleteLog(int id) async {
    try {
      await ApiClient.instance.dio.delete('workout-logs/$id/');
      if (!mounted) return;
      setState(() => _notice = 'Workout log deleted.');
      await _loadData();
    } catch (e) {
      if (!mounted) return;
      setState(() => _error = errorText(e, 'Could not delete workout log.'));
    }
  }

  @override
  Widget build(BuildContext context) {
    final activePlan = _activePlan;
    final exercises = ((activePlan?['exercises'] as List?) ?? const [])
        .whereType<Map>()
        .map((e) => Map<String, dynamic>.from(e))
        .toList();

    return RefreshIndicator(
      onRefresh: _loadData,
      child: ListView(
        padding: const EdgeInsets.all(18),
        children: [
          SectionHeader(
            eyebrow: 'FITNESS ROUTINE',
            title: 'My Workout',
            subtitle: 'Track your weekly split, log actual sets/weights, and chase PRs',
            trailing: ElevatedButton.icon(
              onPressed: _openLogSheet,
              icon: const Icon(Icons.add, size: 17),
              label: const Text('Log Set'),
            ),
          ),
          if (_notice != null) ...[
            const SizedBox(height: 12),
            StatusBanner(message: _notice!),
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
          else if (activePlan == null)
            const EmptyCard(
              icon: Icons.fitness_center_outlined,
              title: 'No Workout Plan Assigned',
              description:
                  'Your trainer has not assigned a workout plan yet. You can still log standalone sets above!',
            )
          else ...[
            Card(
              child: Padding(
                padding: const EdgeInsets.all(18),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Row(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Expanded(
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Text(
                                (activePlan['title'] ?? 'Workout Plan').toString(),
                                style: const TextStyle(
                                  fontSize: 18,
                                  fontWeight: FontWeight.w800,
                                  color: AppColors.text,
                                ),
                              ),
                              if ((activePlan['trainer_name'] ?? '').toString().isNotEmpty)
                                Padding(
                                  padding: const EdgeInsets.only(top: 3),
                                  child: Text(
                                    'Assigned by ${activePlan['trainer_name']}',
                                    style: const TextStyle(
                                      fontSize: 12.5,
                                      color: AppColors.primaryDark,
                                      fontWeight: FontWeight.w600,
                                    ),
                                  ),
                                ),
                            ],
                          ),
                        ),
                        AppBadge(
                          label:
                              '${exercises.length} ${exercises.length == 1 ? 'Exercise' : 'Exercises'}',
                          tone: BadgeTone.green,
                        ),
                      ],
                    ),
                    if ((activePlan['description'] ?? '').toString().isNotEmpty) ...[
                      const SizedBox(height: 10),
                      Text(
                        activePlan['description'].toString(),
                        style: const TextStyle(
                          fontSize: 13.5,
                          color: AppColors.textSub,
                          height: 1.4,
                        ),
                      ),
                    ],
                    const SizedBox(height: 12),
                    const Divider(height: 1),
                    const SizedBox(height: 10),
                    Row(
                      mainAxisAlignment: MainAxisAlignment.spaceBetween,
                      children: [
                        Text(
                          'Started: ${formatDate(activePlan['created_at']?.toString())}',
                          style: const TextStyle(
                            fontSize: 12,
                            color: AppColors.textMuted,
                          ),
                        ),
                        Text(
                          'Updated: ${formatDate((activePlan['updated_at'] ?? activePlan['created_at'])?.toString())}',
                          style: const TextStyle(
                            fontSize: 12,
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
            Row(
              mainAxisAlignment: MainAxisAlignment.spaceBetween,
              children: [
                const Text(
                  'Weekly Split Schedule',
                  style: TextStyle(
                    fontSize: 16,
                    fontWeight: FontWeight.w800,
                    color: AppColors.text,
                  ),
                ),
                Text(
                  '${exercises.length} total',
                  style: const TextStyle(
                    fontSize: 12.5,
                    fontWeight: FontWeight.w600,
                    color: AppColors.textMuted,
                  ),
                ),
              ],
            ),
            const SizedBox(height: 10),
            WorkoutSplitSchedule(exercises: exercises),
          ],
          const SizedBox(height: 20),
          Card(
            child: Padding(
              padding: const EdgeInsets.all(16),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  const Text(
                    'Personal Records (PRs)',
                    style: TextStyle(fontSize: 15.5, fontWeight: FontWeight.w800, color: AppColors.text),
                  ),
                  const SizedBox(height: 10),
                  if (_prs.isEmpty)
                    const Text(
                      'Log weighted sets to unlock automatic PRs & estimated 1RM.',
                      style: TextStyle(color: AppColors.textMuted, fontSize: 13),
                    )
                  else
                    ..._prs.map(
                      (pr) => Padding(
                        padding: const EdgeInsets.only(bottom: 8),
                        child: Row(
                          children: [
                            Expanded(
                              child: Column(
                                crossAxisAlignment: CrossAxisAlignment.start,
                                children: [
                                  Text(
                                    (pr['exercise_name'] ?? '').toString(),
                                    style: const TextStyle(fontWeight: FontWeight.w700, fontSize: 13.5),
                                  ),
                                  Text(
                                    '${pr['best_sets']}x${pr['best_reps']} · ${formatDate(pr['achieved_on']?.toString())} · ${pr['total_logs']} logs',
                                    style: const TextStyle(fontSize: 11.5, color: AppColors.textMuted),
                                  ),
                                ],
                              ),
                            ),
                            Column(
                              crossAxisAlignment: CrossAxisAlignment.end,
                              children: [
                                AppBadge(label: '${pr['best_weight_kg']} kg', tone: BadgeTone.amber),
                                const SizedBox(height: 2),
                                Text(
                                  '1RM ~${pr['best_estimated_1rm']} kg',
                                  style: const TextStyle(fontSize: 11, color: AppColors.textMuted),
                                ),
                              ],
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
                    'Recent Workout Logs',
                    style: TextStyle(fontSize: 15.5, fontWeight: FontWeight.w800, color: AppColors.text),
                  ),
                  const SizedBox(height: 10),
                  if (_logs.isEmpty)
                    const Text('No sets logged yet.', style: TextStyle(color: AppColors.textMuted, fontSize: 13))
                  else
                    ..._logs.take(12).map(
                      (row) => Padding(
                        padding: const EdgeInsets.only(bottom: 8),
                        child: Row(
                          children: [
                            Expanded(
                              child: Column(
                                crossAxisAlignment: CrossAxisAlignment.start,
                                children: [
                                  Row(
                                    children: [
                                      Flexible(
                                        child: Text(
                                          (row['exercise_name'] ?? '').toString(),
                                          style: const TextStyle(fontWeight: FontWeight.w700, fontSize: 13.5),
                                        ),
                                      ),
                                      if (row['is_pr'] == true) ...[
                                        const SizedBox(width: 6),
                                        const AppBadge(label: 'PR', tone: BadgeTone.amber),
                                      ],
                                    ],
                                  ),
                                  Text(
                                    '${row['sets_completed']}x${row['reps_completed']} @ ${row['weight_kg']} kg · ${formatDate(row['logged_date']?.toString())}',
                                    style: const TextStyle(fontSize: 12, color: AppColors.textMuted),
                                  ),
                                ],
                              ),
                            ),
                            IconButton(
                              onPressed: () => _deleteLog(row['id'] as int),
                              icon: const Icon(Icons.delete_outline, color: AppColors.rose, size: 19),
                            ),
                          ],
                        ),
                      ),
                    ),
                ],
              ),
            ),
          ),
        ],
      ),
    );
  }
}

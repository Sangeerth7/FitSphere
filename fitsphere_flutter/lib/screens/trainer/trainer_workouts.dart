import 'package:dio/dio.dart';
import 'package:flutter/material.dart';

import '../../core/theme.dart';
import '../../services/api_client.dart';
import '../../utils/formatters.dart';
import '../../utils/workout_split.dart';
import '../../widgets/common.dart';
import '../../widgets/workout_split_schedule.dart';

class TrainerWorkoutsScreen extends StatefulWidget {
  const TrainerWorkoutsScreen({super.key, this.initialMemberId});

  final int? initialMemberId;

  @override
  State<TrainerWorkoutsScreen> createState() => _TrainerWorkoutsScreenState();
}

class _TrainerWorkoutsScreenState extends State<TrainerWorkoutsScreen> {
  static const Set<String> _supportedGoals = {
    'weight_loss',
    'lose_weight',
    'fat_loss',
    'muscle_gain',
    'gain_muscle',
    'general_fitness',
    'fitness',
  };

  static const List<({int day, String label, String full})> _weekdays = [
    (day: 1, label: 'Mon', full: 'Monday'),
    (day: 2, label: 'Tue', full: 'Tuesday'),
    (day: 3, label: 'Wed', full: 'Wednesday'),
    (day: 4, label: 'Thu', full: 'Thursday'),
    (day: 5, label: 'Fri', full: 'Friday'),
    (day: 6, label: 'Sat', full: 'Saturday'),
  ];

  bool _loading = true;
  bool _generating = false;
  String _engine = 'rule_based';
  int? _selectedMemberId;
  int? _expandedPlanId;
  String _search = '';
  String? _error;
  String? _message;

  List<Map<String, dynamic>> _members = [];
  List<Map<String, dynamic>> _plans = [];
  List<Map<String, dynamic>> _templates = [];

  @override
  void initState() {
    super.initState();
    _selectedMemberId = widget.initialMemberId;
    _loadData();
  }

  Future<void> _loadData() async {
    setState(() {
      _error = null;
      if (_members.isEmpty && _plans.isEmpty) _loading = true;
    });
    try {
      final results = await Future.wait([
        ApiClient.instance.fetchAll('members/'),
        ApiClient.instance.fetchAll('workouts/'),
        ApiClient.instance.fetchAll('workout-templates/'),
      ]);
      if (!mounted) return;
      setState(() {
        _members = results[0];
        _plans = results[1];
        _templates = results[2];
        if (_selectedMemberId == null && _members.isNotEmpty) {
          _selectedMemberId = _members.first['id'] as int?;
        }
        _loading = false;
      });
    } catch (e) {
      if (!mounted) return;
      setState(() {
        _error = errorText(e, 'Workout plans could not be loaded.');
        _loading = false;
      });
    }
  }

  Future<void> _savePlanAsTemplate(Map<String, dynamic> plan) async {
    final exercises = ((plan['exercises'] as List?) ?? const [])
        .whereType<Map>()
        .map((e) => {
              'name': (e['name'] ?? '').toString(),
              'sets': e['sets'] ?? 3,
              'reps': e['reps'] ?? 10,
              'rest_seconds': e['rest_seconds'] ?? 60,
              'notes': (e['notes'] ?? '').toString(),
            })
        .toList();
    setState(() {
      _error = null;
      _message = null;
    });
    try {
      await ApiClient.instance.dio.post(
        'workout-templates/',
        data: {
          'title': '${plan['title'] ?? 'Workout'} Template',
          'goal': (_selectedMember?['goal'] ?? 'general_fitness').toString(),
          'fitness_level': 'intermediate',
          'description': (plan['description'] ?? '').toString(),
          'exercises': exercises,
        },
      );
      if (!mounted) return;
      setState(() => _message = 'Saved workout plan as reusable template.');
      await _loadData();
    } catch (e) {
      if (!mounted) return;
      setState(() => _error = errorText(e, 'Could not save template.'));
    }
  }

  Future<void> _applyTemplate(Map<String, dynamic> tpl, BuildContext sheetCtx) async {
    if (_selectedMemberId == null) {
      setState(() => _error = 'Please select a member first.');
      return;
    }
    try {
      await ApiClient.instance.dio.post(
        'workout-templates/${tpl['id']}/apply/',
        data: {'member': _selectedMemberId},
      );
      if (!sheetCtx.mounted) return;
      Navigator.pop(sheetCtx);
      if (!mounted) return;
      setState(() {
        _message =
            'Applied template "${tpl['title']}" to ${_selectedMember?['username'] ?? 'member'}.';
      });
      await _loadData();
    } catch (e) {
      if (!mounted) return;
      setState(() => _error = errorText(e, 'Could not apply workout template.'));
    }
  }

  Future<void> _deleteTemplate(
    Map<String, dynamic> tpl,
    void Function(void Function()) setSheetState,
  ) async {
    try {
      await ApiClient.instance.dio.delete('workout-templates/${tpl['id']}/');
      if (!mounted) return;
      setState(() {
        _templates = _templates.where((t) => t['id'] != tpl['id']).toList();
      });
      setSheetState(() {});
    } catch (e) {
      if (!mounted) return;
      setState(() => _error = errorText(e, 'Could not delete template.'));
    }
  }

  void _openTemplatesSheet() {
    showModalBottomSheet<void>(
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
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Text(
                'Workout Templates (${_templates.length})',
                style: const TextStyle(
                  fontSize: 17,
                  fontWeight: FontWeight.w800,
                  color: AppColors.text,
                ),
              ),
              const SizedBox(height: 4),
              Text(
                _selectedMember != null
                    ? 'Apply any template to ${_selectedMember!['username']}'
                    : 'Select a member above to apply a template',
                style: const TextStyle(fontSize: 12.5, color: AppColors.textMuted),
              ),
              const SizedBox(height: 12),
              if (_templates.isEmpty)
                const Padding(
                  padding: EdgeInsets.symmetric(vertical: 20),
                  child: Text(
                    'No saved workout templates yet. Tap "Save Template" on any plan card.',
                    textAlign: TextAlign.center,
                    style: TextStyle(color: AppColors.textMuted),
                  ),
                )
              else
                ConstrainedBox(
                  constraints: const BoxConstraints(maxHeight: 360),
                  child: ListView.separated(
                    shrinkWrap: true,
                    itemCount: _templates.length,
                    separatorBuilder: (_, __) => const SizedBox(height: 8),
                    itemBuilder: (_, idx) {
                      final tpl = _templates[idx];
                      final count = ((tpl['exercises'] as List?) ?? const []).length;
                      return Card(
                        child: Padding(
                          padding: const EdgeInsets.all(12),
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Row(
                                children: [
                                  Expanded(
                                    child: Text(
                                      (tpl['title'] ?? 'Template').toString(),
                                      style: const TextStyle(
                                        fontWeight: FontWeight.w800,
                                        color: AppColors.text,
                                      ),
                                    ),
                                  ),
                                  IconButton(
                                    icon: const Icon(
                                      Icons.delete_outline,
                                      size: 18,
                                      color: AppColors.rose,
                                    ),
                                    onPressed: () =>
                                        _deleteTemplate(tpl, setSheetState),
                                  ),
                                ],
                              ),
                              Text(
                                '${titleCase(tpl['goal']?.toString())} · ${titleCase(tpl['fitness_level']?.toString())} · $count exercises',
                                style: const TextStyle(
                                  fontSize: 12,
                                  color: AppColors.textMuted,
                                ),
                              ),
                              const SizedBox(height: 8),
                              ElevatedButton.icon(
                                onPressed: _selectedMemberId == null
                                    ? null
                                    : () => _applyTemplate(tpl, ctx),
                                icon: const Icon(Icons.playlist_add_check, size: 17),
                                label: const Text('Apply to Selected Member'),
                              ),
                            ],
                          ),
                        ),
                      );
                    },
                  ),
                ),
            ],
          ),
        ),
      ),
    );
  }

  Map<String, dynamic>? get _selectedMember {
    if (_selectedMemberId == null) return null;
    for (final m in _members) {
      if (m['id'] == _selectedMemberId) return m;
    }
    return null;
  }

  List<String> _missingFields(Map<String, dynamic>? m) {
    if (m == null) return [];
    final missing = <String>[];
    if (m['age'] == null) missing.add('Age');
    if (m['height'] == null) missing.add('Height');
    if (m['weight'] == null) missing.add('Weight');
    final gender = (m['gender'] ?? '').toString().trim().toLowerCase();
    if (!{'m', 'male', 'man', 'f', 'female', 'woman'}.contains(gender)) {
      missing.add('Gender');
    }
    final goal = (m['goal'] ?? '')
        .toString()
        .trim()
        .toLowerCase()
        .replaceAll('-', '_')
        .replaceAll(' ', '_');
    if (!_supportedGoals.contains(goal)) {
      missing.add('Goal (Weight Loss / Muscle Gain / General Fitness)');
    }
    return missing;
  }

  Future<void> _generatePlan() async {
    if (_selectedMemberId == null) {
      setState(() => _error = 'Choose a member first.');
      return;
    }
    final missing = _missingFields(_selectedMember);
    if (missing.isNotEmpty) {
      setState(
        () => _error =
            'Member profile missing: ${missing.join(', ')}. Use Custom Plan or update profile first.',
      );
      return;
    }

    setState(() {
      _generating = true;
      _error = null;
      _message = null;
    });
    try {
      final res = await ApiClient.instance.dio.post(
        'members/$_selectedMemberId/generate-workout/',
        data: {'mode': _engine},
        options: Options(
          receiveTimeout: Duration(seconds: _engine == 'auto' ? 45 : 20),
        ),
      );
      if (!mounted) return;
      final data = Map<String, dynamic>.from(res.data as Map);
      final sourceLabel = data['source'] == 'ollama' ? 'Ollama AI' : 'Instant Rules';
      setState(() {
        _message =
            '${data['plan_name'] ?? 'Workout plan'} created with ${data['exercise_count'] ?? 0} exercises ($sourceLabel).';
      });
      await _loadData();
      if (mounted && data['workout_plan_id'] is int) {
        setState(() => _expandedPlanId = data['workout_plan_id'] as int);
      }
    } catch (e) {
      if (!mounted) return;
      setState(
        () => _error = errorText(
          e,
          'Workout generation failed. Check member metrics & goal.',
        ),
      );
    } finally {
      if (mounted) setState(() => _generating = false);
    }
  }

  Future<void> _openBuilderSheet({Map<String, dynamic>? existing}) async {
    if (_selectedMemberId == null && existing == null) {
      setState(() => _error = 'Choose a member first.');
      return;
    }
    final targetMemberId = existing?['member'] ?? _selectedMemberId;
    final titleCtrl = TextEditingController(
      text: existing != null
          ? (existing['title'] ?? '').toString()
          : (_selectedMember?['goal'] != null
              ? '${titleCase(_selectedMember!['goal'].toString())} Custom Plan'
              : 'Custom Workout Plan'),
    );
    final descCtrl = TextEditingController(
      text: (existing?['description'] ?? '').toString(),
    );

    final rows = <_ExerciseDraft>[];
    final existingEx = (existing?['exercises'] as List?) ?? const [];
    if (existingEx.isNotEmpty) {
      for (final raw in existingEx.whereType<Map>()) {
        final parsed = parseExerciseDay(raw['notes']?.toString());
        rows.add(
          _ExerciseDraft(
            dayNumber: parsed.dayNumber ?? 1,
            weekday: parsed.weekday.isEmpty ? 'Monday' : parsed.weekday,
            focus: parsed.focus.isEmpty ? 'Chest & Triceps' : parsed.focus,
            name: (raw['name'] ?? '').toString(),
            sets: (raw['sets'] ?? 3).toString(),
            reps: (raw['reps'] ?? 12).toString(),
            restSeconds: (raw['rest_seconds'] ?? 60).toString(),
            notes: parsed.cue,
          ),
        );
      }
    } else {
      rows.add(_ExerciseDraft());
    }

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
            return SizedBox(
              height: MediaQuery.of(ctx).size.height * 0.88,
              child: Padding(
                padding: EdgeInsets.fromLTRB(
                  20,
                  18,
                  20,
                  MediaQuery.of(ctx).viewInsets.bottom + 20,
                ),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    Row(
                      children: [
                        Expanded(
                          child: Text(
                            existing == null
                                ? 'Create Custom Workout'
                                : 'Edit Workout Plan',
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
                    Expanded(
                      child: ListView(
                        children: [
                          TextField(
                            controller: titleCtrl,
                            decoration: const InputDecoration(labelText: 'Plan Title *'),
                          ),
                          const SizedBox(height: 10),
                          TextField(
                            controller: descCtrl,
                            maxLines: 2,
                            decoration: const InputDecoration(
                              labelText: 'Description / Coaching Notes *',
                            ),
                          ),
                          const SizedBox(height: 14),
                          Row(
                            mainAxisAlignment: MainAxisAlignment.spaceBetween,
                            children: [
                              Text(
                                'Exercises (${rows.length})',
                                style: const TextStyle(
                                  fontWeight: FontWeight.w800,
                                  color: AppColors.text,
                                ),
                              ),
                              TextButton.icon(
                                onPressed: () =>
                                    setSheetState(() => rows.add(_ExerciseDraft())),
                                icon: const Icon(Icons.add, size: 18),
                                label: const Text('Add Exercise'),
                              ),
                            ],
                          ),
                          ...List.generate(rows.length, (i) {
                            final item = rows[i];
                            return Card(
                              margin: const EdgeInsets.only(bottom: 10),
                              color: AppColors.surfaceAlt,
                              child: Padding(
                                padding: const EdgeInsets.all(12),
                                child: Column(
                                  crossAxisAlignment: CrossAxisAlignment.start,
                                  children: [
                                    Row(
                                      mainAxisAlignment: MainAxisAlignment.spaceBetween,
                                      children: [
                                        Text(
                                          'Exercise #${i + 1}',
                                          style: const TextStyle(
                                            fontWeight: FontWeight.w700,
                                            fontSize: 13,
                                          ),
                                        ),
                                        if (rows.length > 1)
                                          IconButton(
                                            icon: const Icon(
                                              Icons.delete_outline,
                                              size: 18,
                                              color: AppColors.rose,
                                            ),
                                            onPressed: () => setSheetState(
                                              () => rows.removeAt(i),
                                            ),
                                            visualDensity: VisualDensity.compact,
                                          ),
                                      ],
                                    ),
                                    Wrap(
                                      spacing: 6,
                                      children: _weekdays.map((wd) {
                                        return ChoiceChip(
                                          label: Text(wd.label),
                                          selected: item.dayNumber == wd.day,
                                          onSelected: (_) => setSheetState(() {
                                            item.dayNumber = wd.day;
                                            item.weekday = wd.full;
                                          }),
                                          selectedColor: AppColors.primaryLight,
                                          showCheckmark: false,
                                        );
                                      }).toList(),
                                    ),
                                    const SizedBox(height: 8),
                                    TextFormField(
                                      initialValue: item.focus,
                                      decoration: const InputDecoration(
                                        labelText: 'Day Body-Part Focus',
                                      ),
                                      onChanged: (v) => item.focus = v,
                                    ),
                                    const SizedBox(height: 8),
                                    TextFormField(
                                      initialValue: item.name,
                                      decoration: const InputDecoration(
                                        labelText: 'Exercise Name *',
                                      ),
                                      onChanged: (v) => item.name = v,
                                    ),
                                    const SizedBox(height: 8),
                                    Row(
                                      children: [
                                        Expanded(
                                          child: TextFormField(
                                            initialValue: item.sets,
                                            keyboardType: TextInputType.number,
                                            decoration: const InputDecoration(labelText: 'Sets'),
                                            onChanged: (v) => item.sets = v,
                                          ),
                                        ),
                                        const SizedBox(width: 8),
                                        Expanded(
                                          child: TextFormField(
                                            initialValue: item.reps,
                                            keyboardType: TextInputType.number,
                                            decoration: const InputDecoration(labelText: 'Reps'),
                                            onChanged: (v) => item.reps = v,
                                          ),
                                        ),
                                        const SizedBox(width: 8),
                                        Expanded(
                                          child: TextFormField(
                                            initialValue: item.restSeconds,
                                            keyboardType: TextInputType.number,
                                            decoration: const InputDecoration(labelText: 'Rest (s)'),
                                            onChanged: (v) => item.restSeconds = v,
                                          ),
                                        ),
                                      ],
                                    ),
                                    const SizedBox(height: 8),
                                    TextFormField(
                                      initialValue: item.notes,
                                      decoration: const InputDecoration(
                                        labelText: 'Form Cue / Notes',
                                      ),
                                      onChanged: (v) => item.notes = v,
                                    ),
                                  ],
                                ),
                              ),
                            );
                          }),
                        ],
                      ),
                    ),
                    if (modalError != null) ...[
                      const SizedBox(height: 8),
                      StatusBanner(message: modalError!, isError: true),
                    ],
                    const SizedBox(height: 10),
                    ElevatedButton(
                      onPressed: saving
                          ? null
                          : () async {
                              if (titleCtrl.text.trim().isEmpty ||
                                  descCtrl.text.trim().isEmpty) {
                                setSheetState(() {
                                  modalError = 'Title and description are required.';
                                });
                                return;
                              }
                              final cleanExercises = rows
                                  .where((r) => r.name.trim().isNotEmpty)
                                  .map((r) {
                                final cue = r.notes.trim();
                                final note = cue.isEmpty
                                    ? 'Day ${r.dayNumber} (${r.weekday} - ${r.focus.trim().isEmpty ? 'Full Body' : r.focus.trim()}): Controlled form.'
                                    : 'Day ${r.dayNumber} (${r.weekday} - ${r.focus.trim().isEmpty ? 'Full Body' : r.focus.trim()}): $cue';
                                return {
                                  'name': r.name.trim(),
                                  'sets': int.tryParse(r.sets) ?? 3,
                                  'reps': int.tryParse(r.reps) ?? 10,
                                  'rest_seconds': int.tryParse(r.restSeconds) ?? 60,
                                  'notes': note,
                                };
                              }).toList();

                              if (cleanExercises.isEmpty) {
                                setSheetState(() {
                                  modalError = 'Add at least one exercise with a name.';
                                });
                                return;
                              }

                              setSheetState(() {
                                saving = true;
                                modalError = null;
                              });
                              try {
                                final payload = {
                                  'member': targetMemberId,
                                  'title': titleCtrl.text.trim(),
                                  'description': descCtrl.text.trim(),
                                  'exercises': cleanExercises,
                                };
                                if (existing != null) {
                                  await ApiClient.instance.dio.patch(
                                    'workouts/${existing['id']}/',
                                    data: payload,
                                  );
                                } else {
                                  await ApiClient.instance.dio.post(
                                    'workouts/',
                                    data: payload,
                                  );
                                }
                                if (!ctx.mounted) return;
                                Navigator.pop(ctx);
                                if (!mounted) return;
                                setState(() {
                                  _message = existing == null
                                      ? 'Workout plan created!'
                                      : 'Workout plan updated!';
                                });
                                await _loadData();
                              } catch (e) {
                                setSheetState(() {
                                  saving = false;
                                  modalError = errorText(
                                    e,
                                    'Could not save workout plan.',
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
                          : Text(existing == null ? 'Create Plan' : 'Save Changes'),
                    ),
                  ],
                ),
              ),
            );
          },
        );
      },
    );

    titleCtrl.dispose();
    descCtrl.dispose();
  }

  Future<void> _deletePlan(Map<String, dynamic> plan) async {
    final confirm = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text('Delete workout plan?'),
        content: Text('Delete "${plan['title']}"? This cannot be undone.'),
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
      await ApiClient.instance.dio.delete('workouts/${plan['id']}/');
      if (!mounted) return;
      setState(() => _message = 'Deleted workout plan.');
      await _loadData();
    } catch (e) {
      if (!mounted) return;
      setState(() => _error = errorText(e, 'Could not delete workout plan.'));
    }
  }

  Future<void> _deleteSingleExercise(Map<String, dynamic> ex) async {
    if (ex['id'] == null) return;
    try {
      await ApiClient.instance.dio.delete('exercises/${ex['id']}/');
      if (!mounted) return;
      setState(() => _message = 'Removed "${ex['name']}".');
      await _loadData();
    } catch (e) {
      if (!mounted) return;
      setState(() => _error = errorText(e, 'Could not remove exercise.'));
    }
  }

  @override
  Widget build(BuildContext context) {
    final q = _search.trim().toLowerCase();
    final visiblePlans = _plans.where((p) {
      if (widget.initialMemberId != null && p['member'] != widget.initialMemberId) {
        return false;
      }
      if (q.isEmpty) return true;
      final hay =
          '${p['title']} ${p['member_name']} ${p['description']}'.toLowerCase();
      return hay.contains(q);
    }).toList();

    return RefreshIndicator(
      onRefresh: _loadData,
      child: ListView(
        padding: const EdgeInsets.all(18),
        children: [
          const SectionHeader(
            eyebrow: 'TRAINING & AI',
            title: 'Workout Plans',
            subtitle: 'Generate weekly split routines or craft custom plans',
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
            Card(
              child: Padding(
                padding: const EdgeInsets.all(16),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    const Text(
                      'Generate or Create Plan',
                      style: TextStyle(
                        fontSize: 16,
                        fontWeight: FontWeight.w800,
                        color: AppColors.text,
                      ),
                    ),
                    const SizedBox(height: 12),
                    DropdownButtonFormField<int>(
                      initialValue: _members.any((m) => m['id'] == _selectedMemberId)
                          ? _selectedMemberId
                          : null,
                      decoration: const InputDecoration(labelText: 'Select Member'),
                      items: _members.map((m) {
                        return DropdownMenuItem<int>(
                          value: m['id'] as int,
                          child: Text(
                            '${m['username']} (${titleCase(m['goal']?.toString() ?? 'fitness')})',
                          ),
                        );
                      }).toList(),
                      onChanged: (val) => setState(() => _selectedMemberId = val),
                    ),
                    const SizedBox(height: 12),
                    const Text(
                      'Generation Engine',
                      style: TextStyle(
                        fontSize: 12.5,
                        fontWeight: FontWeight.w700,
                        color: AppColors.textSub,
                      ),
                    ),
                    const SizedBox(height: 6),
                    Wrap(
                      spacing: 8,
                      children: [
                        ChoiceChip(
                          label: const Text('Instant Rules'),
                          selected: _engine == 'rule_based',
                          onSelected: (_) => setState(() => _engine = 'rule_based'),
                          selectedColor: AppColors.primaryLight,
                          showCheckmark: false,
                        ),
                        ChoiceChip(
                          label: const Text('Ollama AI (Auto)'),
                          selected: _engine == 'auto',
                          onSelected: (_) => setState(() => _engine = 'auto'),
                          selectedColor: AppColors.primaryLight,
                          showCheckmark: false,
                        ),
                      ],
                    ),
                    const SizedBox(height: 14),
                    Row(
                      children: [
                        Expanded(
                          child: ElevatedButton.icon(
                            onPressed: _generating ? null : _generatePlan,
                            icon: _generating
                                ? const SizedBox(
                                    width: 16,
                                    height: 16,
                                    child: CircularProgressIndicator(
                                      strokeWidth: 2,
                                      color: Colors.white,
                                    ),
                                  )
                                : const Icon(Icons.auto_awesome, size: 18),
                            label: Text(_generating ? 'Generating...' : 'Auto Generate'),
                          ),
                        ),
                        const SizedBox(width: 10),
                        OutlinedButton.icon(
                          onPressed: () => _openBuilderSheet(),
                          icon: const Icon(Icons.add, size: 18),
                          label: const Text('Custom'),
                        ),
                      ],
                    ),
                    const SizedBox(height: 8),
                    OutlinedButton.icon(
                      onPressed: _openTemplatesSheet,
                      icon: const Icon(Icons.bookmarks_outlined, size: 18),
                      label: Text('Workout Templates (${_templates.length})'),
                    ),
                  ],
                ),
              ),
            ),
            const SizedBox(height: 16),
            TextField(
              decoration: const InputDecoration(
                hintText: 'Search workout plans...',
                prefixIcon: Icon(Icons.search),
              ),
              onChanged: (v) => setState(() => _search = v),
            ),
            const SizedBox(height: 14),
            if (visiblePlans.isEmpty)
              const EmptyCard(
                icon: Icons.fitness_center_outlined,
                title: 'No Workout Plans Found',
                description: 'Use Auto Generate or Custom above to assign a routine.',
              )
            else
              ...visiblePlans.map((plan) {
                final planId = plan['id'] as int?;
                final isExpanded = _expandedPlanId == planId;
                final exercises = ((plan['exercises'] as List?) ?? const [])
                    .whereType<Map>()
                    .map((e) => Map<String, dynamic>.from(e))
                    .toList();
                return Padding(
                  padding: const EdgeInsets.only(bottom: 12),
                  child: Card(
                    child: Padding(
                      padding: const EdgeInsets.all(16),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.stretch,
                        children: [
                          InkWell(
                            onTap: () => setState(() {
                              _expandedPlanId = isExpanded ? null : planId;
                            }),
                            child: Row(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                Expanded(
                                  child: Column(
                                    crossAxisAlignment: CrossAxisAlignment.start,
                                    children: [
                                      Text(
                                        (plan['title'] ?? 'Workout Plan').toString(),
                                        style: const TextStyle(
                                          fontSize: 16,
                                          fontWeight: FontWeight.w800,
                                          color: AppColors.text,
                                        ),
                                      ),
                                      const SizedBox(height: 3),
                                      Text(
                                        'Member: ${plan['member_name'] ?? '#${plan['member']}'} · ${exercises.length} exercises',
                                        style: const TextStyle(
                                          fontSize: 12.5,
                                          color: AppColors.textMuted,
                                        ),
                                      ),
                                    ],
                                  ),
                                ),
                                Icon(
                                  isExpanded
                                      ? Icons.keyboard_arrow_up
                                      : Icons.keyboard_arrow_down,
                                ),
                              ],
                            ),
                          ),
                          const SizedBox(height: 10),
                          Wrap(
                            alignment: WrapAlignment.end,
                            spacing: 4,
                            children: [
                              TextButton.icon(
                                onPressed: () => _savePlanAsTemplate(plan),
                                icon: const Icon(Icons.bookmark_add_outlined, size: 17),
                                label: const Text('Save Template'),
                              ),
                              TextButton.icon(
                                onPressed: () => _openBuilderSheet(existing: plan),
                                icon: const Icon(Icons.edit_outlined, size: 17),
                                label: const Text('Edit'),
                              ),
                              TextButton.icon(
                                onPressed: () => _deletePlan(plan),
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
                          if (isExpanded) ...[
                            const Divider(height: 12),
                            if ((plan['description'] ?? '').toString().isNotEmpty) ...[
                              Text(
                                plan['description'].toString(),
                                style: const TextStyle(
                                  fontSize: 13,
                                  color: AppColors.textSub,
                                ),
                              ),
                              const SizedBox(height: 10),
                            ],
                            WorkoutSplitSchedule(
                              exercises: exercises,
                              onDeleteExercise: _deleteSingleExercise,
                            ),
                          ],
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

class _ExerciseDraft {
  _ExerciseDraft({
    this.dayNumber = 1,
    this.weekday = 'Monday',
    this.focus = 'Chest & Triceps',
    this.name = '',
    this.sets = '3',
    this.reps = '12',
    this.restSeconds = '60',
    this.notes = '',
  });

  int dayNumber;
  String weekday;
  String focus;
  String name;
  String sets;
  String reps;
  String restSeconds;
  String notes;
}

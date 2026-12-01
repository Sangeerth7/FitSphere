import 'package:dio/dio.dart';
import 'package:flutter/material.dart';

import '../../core/theme.dart';
import '../../services/api_client.dart';
import '../../utils/formatters.dart';
import '../../widgets/common.dart';

class TrainerDietsScreen extends StatefulWidget {
  const TrainerDietsScreen({super.key, this.initialMemberId});

  final int? initialMemberId;

  @override
  State<TrainerDietsScreen> createState() => _TrainerDietsScreenState();
}

class _TrainerDietsScreenState extends State<TrainerDietsScreen> {
  static const List<({String label, String value})> _goalOptions = [
    (label: 'Weight Loss', value: 'weight_loss'),
    (label: 'Muscle Gain', value: 'muscle_gain'),
    (label: 'Maintenance', value: 'maintenance'),
    (label: 'General Fitness', value: 'general_fitness'),
  ];

  static const List<({String label, String value})> _mealTypes = [
    (label: 'Breakfast', value: 'breakfast'),
    (label: 'Mid-Morning', value: 'mid_morning'),
    (label: 'Lunch', value: 'lunch'),
    (label: 'Evening Snack', value: 'evening_snack'),
    (label: 'Dinner', value: 'dinner'),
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
        ApiClient.instance.fetchAll('diet-plans/'),
        ApiClient.instance.fetchAll('diet-templates/'),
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
        _error = errorText(e, 'Diet plans could not be loaded.');
        _loading = false;
      });
    }
  }

  Future<void> _savePlanAsTemplate(Map<String, dynamic> plan) async {
    final meals = ((plan['meals'] as List?) ?? const [])
        .whereType<Map>()
        .map((m) => {
              'meal_type': (m['meal_type'] ?? 'breakfast').toString(),
              'food': (m['food'] ?? '').toString(),
              'quantity': (m['quantity'] ?? '1 serving').toString(),
              'notes': (m['notes'] ?? '').toString(),
            })
        .toList();
    setState(() {
      _error = null;
      _message = null;
    });
    try {
      await ApiClient.instance.dio.post(
        'diet-templates/',
        data: {
          'name': '${plan['name'] ?? 'Diet Plan'} Template',
          'goal': (plan['goal'] ?? 'general_fitness').toString(),
          'calories_target': plan['calories_target'] ?? 2200,
          'description': (plan['description'] ?? '').toString(),
          'meals': meals,
        },
      );
      if (!mounted) return;
      setState(() => _message = 'Saved diet plan as reusable template.');
      await _loadData();
    } catch (e) {
      if (!mounted) return;
      setState(() => _error = errorText(e, 'Could not save diet template.'));
    }
  }

  Future<void> _applyTemplate(Map<String, dynamic> tpl, BuildContext sheetCtx) async {
    if (_selectedMemberId == null) {
      setState(() => _error = 'Please select a member first.');
      return;
    }
    try {
      await ApiClient.instance.dio.post(
        'diet-templates/${tpl['id']}/apply/',
        data: {'member': _selectedMemberId},
      );
      if (!sheetCtx.mounted) return;
      Navigator.pop(sheetCtx);
      if (!mounted) return;
      setState(() {
        _message =
            'Applied template "${tpl['name']}" to ${_selectedMember?['username'] ?? 'member'}.';
      });
      await _loadData();
    } catch (e) {
      if (!mounted) return;
      setState(() => _error = errorText(e, 'Could not apply diet template.'));
    }
  }

  Future<void> _deleteTemplate(
    Map<String, dynamic> tpl,
    void Function(void Function()) setSheetState,
  ) async {
    try {
      await ApiClient.instance.dio.delete('diet-templates/${tpl['id']}/');
      if (!mounted) return;
      setState(() {
        _templates = _templates.where((t) => t['id'] != tpl['id']).toList();
      });
      setSheetState(() {});
    } catch (e) {
      if (!mounted) return;
      setState(() => _error = errorText(e, 'Could not delete diet template.'));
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
                'Diet Templates (${_templates.length})',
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
                    'No saved diet templates yet. Tap "Save Template" on any diet plan card.',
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
                      final count = ((tpl['meals'] as List?) ?? const []).length;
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
                                      (tpl['name'] ?? 'Template').toString(),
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
                                '${titleCase(tpl['goal']?.toString())} · ${tpl['calories_target'] ?? '—'} kcal · $count meals',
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
    return missing;
  }

  Future<void> _generateDiet() async {
    if (_selectedMemberId == null) {
      setState(() => _error = 'Choose a member first.');
      return;
    }
    final missing = _missingFields(_selectedMember);
    if (missing.isNotEmpty) {
      setState(
        () => _error =
            'Member profile missing: ${missing.join(', ')}. Use Custom Diet or update profile first.',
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
        'members/$_selectedMemberId/generate-diet/',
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
            '${data['plan_name'] ?? 'Diet plan'} created ($sourceLabel).';
      });
      await _loadData();
      if (mounted && data['diet_plan_id'] is int) {
        setState(() => _expandedPlanId = data['diet_plan_id'] as int);
      }
    } catch (e) {
      if (!mounted) return;
      setState(
        () => _error = errorText(
          e,
          'Diet generation failed. Member needs age, height, weight, and gender.',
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
    var goal = (existing?['goal'] ?? _selectedMember?['goal'] ?? 'general_fitness')
        .toString();
    if (!_goalOptions.any((g) => g.value == goal)) {
      goal = 'general_fitness';
    }

    final nameCtrl = TextEditingController(
      text: existing != null
          ? (existing['name'] ?? '').toString()
          : '${titleCase(goal)} Custom Diet',
    );
    final caloriesCtrl = TextEditingController(
      text: (existing?['calories_target'] ?? 2200).toString(),
    );
    final descCtrl = TextEditingController(
      text: (existing?['description'] ?? '').toString(),
    );

    final mealRows = <_MealDraft>[];
    final existingMeals = (existing?['meals'] as List?) ?? const [];
    if (existingMeals.isNotEmpty) {
      for (final raw in existingMeals.whereType<Map>()) {
        mealRows.add(
          _MealDraft(
            mealType: (raw['meal_type'] ?? 'breakfast').toString(),
            food: (raw['food'] ?? '').toString(),
            quantity: (raw['quantity'] ?? '1 serving').toString(),
            notes: (raw['notes'] ?? '').toString(),
          ),
        );
      }
    } else {
      mealRows.addAll([
        _MealDraft(mealType: 'breakfast'),
        _MealDraft(mealType: 'lunch'),
        _MealDraft(mealType: 'dinner'),
      ]);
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
                                ? 'Create Custom Diet'
                                : 'Edit Diet Plan',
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
                            controller: nameCtrl,
                            decoration: const InputDecoration(labelText: 'Plan Name *'),
                          ),
                          const SizedBox(height: 10),
                          Row(
                            children: [
                              Expanded(
                                child: TextField(
                                  controller: caloriesCtrl,
                                  keyboardType: TextInputType.number,
                                  decoration: const InputDecoration(
                                    labelText: 'Daily Calories (kcal)',
                                  ),
                                ),
                              ),
                            ],
                          ),
                          const SizedBox(height: 10),
                          Wrap(
                            spacing: 6,
                            children: _goalOptions.map((g) {
                              return ChoiceChip(
                                label: Text(g.label),
                                selected: goal == g.value,
                                onSelected: (_) => setSheetState(() => goal = g.value),
                                selectedColor: AppColors.primaryLight,
                                showCheckmark: false,
                              );
                            }).toList(),
                          ),
                          const SizedBox(height: 10),
                          TextField(
                            controller: descCtrl,
                            maxLines: 2,
                            decoration: const InputDecoration(
                              labelText: 'Nutrition Notes / Guidelines',
                            ),
                          ),
                          const SizedBox(height: 14),
                          Row(
                            mainAxisAlignment: MainAxisAlignment.spaceBetween,
                            children: [
                              Text(
                                'Meals (${mealRows.length})',
                                style: const TextStyle(
                                  fontWeight: FontWeight.w800,
                                  color: AppColors.text,
                                ),
                              ),
                              TextButton.icon(
                                onPressed: () =>
                                    setSheetState(() => mealRows.add(_MealDraft())),
                                icon: const Icon(Icons.add, size: 18),
                                label: const Text('Add Meal'),
                              ),
                            ],
                          ),
                          ...List.generate(mealRows.length, (i) {
                            final item = mealRows[i];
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
                                          'Meal #${i + 1}',
                                          style: const TextStyle(
                                            fontWeight: FontWeight.w700,
                                            fontSize: 13,
                                          ),
                                        ),
                                        if (mealRows.length > 1)
                                          IconButton(
                                            icon: const Icon(
                                              Icons.delete_outline,
                                              size: 18,
                                              color: AppColors.rose,
                                            ),
                                            onPressed: () => setSheetState(
                                              () => mealRows.removeAt(i),
                                            ),
                                            visualDensity: VisualDensity.compact,
                                          ),
                                      ],
                                    ),
                                    Wrap(
                                      spacing: 6,
                                      runSpacing: 4,
                                      children: _mealTypes.map((mt) {
                                        return ChoiceChip(
                                          label: Text(mt.label),
                                          selected: item.mealType == mt.value,
                                          onSelected: (_) => setSheetState(
                                            () => item.mealType = mt.value,
                                          ),
                                          selectedColor: AppColors.primaryLight,
                                          showCheckmark: false,
                                        );
                                      }).toList(),
                                    ),
                                    const SizedBox(height: 8),
                                    TextFormField(
                                      initialValue: item.food,
                                      decoration: const InputDecoration(
                                        labelText: 'Food / Dish *',
                                      ),
                                      onChanged: (v) => item.food = v,
                                    ),
                                    const SizedBox(height: 8),
                                    TextFormField(
                                      initialValue: item.quantity,
                                      decoration: const InputDecoration(
                                        labelText: 'Portion / Quantity',
                                      ),
                                      onChanged: (v) => item.quantity = v,
                                    ),
                                    const SizedBox(height: 8),
                                    TextFormField(
                                      initialValue: item.notes,
                                      decoration: const InputDecoration(
                                        labelText: 'Prep / Timing Notes',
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
                              if (nameCtrl.text.trim().isEmpty) {
                                setSheetState(() {
                                  modalError = 'Diet plan name is required.';
                                });
                                return;
                              }
                              final cleanMeals = mealRows
                                  .where((m) => m.food.trim().isNotEmpty)
                                  .map(
                                    (m) => {
                                      'meal_type': m.mealType,
                                      'food': m.food.trim(),
                                      'quantity': m.quantity.trim().isEmpty
                                          ? '1 serving'
                                          : m.quantity.trim(),
                                      'notes': m.notes.trim(),
                                    },
                                  )
                                  .toList();
                              if (cleanMeals.isEmpty) {
                                setSheetState(() {
                                  modalError = 'Add at least one meal with a food item.';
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
                                  'name': nameCtrl.text.trim(),
                                  'goal': goal,
                                  'calories_target':
                                      int.tryParse(caloriesCtrl.text.trim()) ?? 2200,
                                  'description': descCtrl.text.trim(),
                                  'meals': cleanMeals,
                                };
                                if (existing != null) {
                                  await ApiClient.instance.dio.patch(
                                    'diet-plans/${existing['id']}/',
                                    data: payload,
                                  );
                                } else {
                                  await ApiClient.instance.dio.post(
                                    'diet-plans/',
                                    data: payload,
                                  );
                                }
                                if (!ctx.mounted) return;
                                Navigator.pop(ctx);
                                if (!mounted) return;
                                setState(() {
                                  _message = existing == null
                                      ? 'Diet plan created!'
                                      : 'Diet plan updated!';
                                });
                                await _loadData();
                              } catch (e) {
                                setSheetState(() {
                                  saving = false;
                                  modalError = errorText(e, 'Could not save diet plan.');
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
                          : Text(existing == null ? 'Create Diet Plan' : 'Save Changes'),
                    ),
                  ],
                ),
              ),
            );
          },
        );
      },
    );

    nameCtrl.dispose();
    caloriesCtrl.dispose();
    descCtrl.dispose();
  }

  Future<void> _deletePlan(Map<String, dynamic> plan) async {
    final confirm = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text('Delete diet plan?'),
        content: Text('Delete "${plan['name']}"?'),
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
      await ApiClient.instance.dio.delete('diet-plans/${plan['id']}/');
      if (!mounted) return;
      setState(() => _message = 'Diet plan deleted.');
      await _loadData();
    } catch (e) {
      if (!mounted) return;
      setState(() => _error = errorText(e, 'Could not delete diet plan.'));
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
          '${p['name']} ${p['member_name']} ${p['goal']}'.toLowerCase();
      return hay.contains(q);
    }).toList();

    return RefreshIndicator(
      onRefresh: _loadData,
      child: ListView(
        padding: const EdgeInsets.all(18),
        children: [
          const SectionHeader(
            eyebrow: 'NUTRITION & AI',
            title: 'Diet Plans',
            subtitle: 'Generate personalized meal plans or write custom menus',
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
                      'Generate or Create Diet',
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
                            '${m['username']} (${titleCase(m['diet_preference']?.toString() ?? 'diet')})',
                          ),
                        );
                      }).toList(),
                      onChanged: (val) => setState(() => _selectedMemberId = val),
                    ),
                    const SizedBox(height: 12),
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
                            onPressed: _generating ? null : _generateDiet,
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
                      label: Text('Diet Templates (${_templates.length})'),
                    ),
                  ],
                ),
              ),
            ),
            const SizedBox(height: 16),
            TextField(
              decoration: const InputDecoration(
                hintText: 'Search diet plans...',
                prefixIcon: Icon(Icons.search),
              ),
              onChanged: (v) => setState(() => _search = v),
            ),
            const SizedBox(height: 14),
            if (visiblePlans.isEmpty)
              const EmptyCard(
                icon: Icons.restaurant_menu_outlined,
                title: 'No Diet Plans Found',
                description: 'Generate a personalized meal plan or build a custom one.',
              )
            else
              ...visiblePlans.map((plan) {
                final planId = plan['id'] as int?;
                final isExpanded = _expandedPlanId == planId;
                final meals = ((plan['meals'] as List?) ?? const [])
                    .whereType<Map>()
                    .map((m) => Map<String, dynamic>.from(m))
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
                                        (plan['name'] ?? 'Diet Plan').toString(),
                                        style: const TextStyle(
                                          fontSize: 16,
                                          fontWeight: FontWeight.w800,
                                          color: AppColors.text,
                                        ),
                                      ),
                                      const SizedBox(height: 3),
                                      Text(
                                        'Member: ${plan['member_name'] ?? '#${plan['member']}'} · ${plan['calories_target'] ?? '—'} kcal · ${meals.length} meals',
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
                          const SizedBox(height: 8),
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
                            ...meals.map(
                              (m) => Padding(
                                padding: const EdgeInsets.only(bottom: 8),
                                child: Container(
                                  padding: const EdgeInsets.all(10),
                                  decoration: BoxDecoration(
                                    color: AppColors.surfaceAlt,
                                    borderRadius: BorderRadius.circular(10),
                                    border: Border.all(color: AppColors.borderLight),
                                  ),
                                  child: Column(
                                    crossAxisAlignment: CrossAxisAlignment.start,
                                    children: [
                                      Wrap(
                                        spacing: 6,
                                        children: [
                                          AppBadge(
                                            label: titleCase(m['meal_type']?.toString()),
                                            tone: BadgeTone.green,
                                          ),
                                          if ((m['quantity'] ?? '').toString().isNotEmpty)
                                            AppBadge(
                                              label: m['quantity'].toString(),
                                              tone: BadgeTone.slate,
                                            ),
                                        ],
                                      ),
                                      const SizedBox(height: 4),
                                      Text(
                                        (m['food'] ?? '').toString(),
                                        style: const TextStyle(
                                          fontWeight: FontWeight.w700,
                                        ),
                                      ),
                                      if ((m['notes'] ?? '').toString().isNotEmpty)
                                        Text(
                                          m['notes'].toString(),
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

class _MealDraft {
  _MealDraft({
    this.mealType = 'breakfast',
    this.food = '',
    this.quantity = '1 serving',
    this.notes = '',
  });

  String mealType;
  String food;
  String quantity;
  String notes;
}

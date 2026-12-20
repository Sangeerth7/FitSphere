import 'package:flutter/material.dart';

import '../../core/theme.dart';
import '../../services/api_client.dart';
import '../../utils/formatters.dart';
import '../../widgets/common.dart';

class MemberDietScreen extends StatefulWidget {
  const MemberDietScreen({super.key});

  @override
  State<MemberDietScreen> createState() => _MemberDietScreenState();
}

class _MemberDietScreenState extends State<MemberDietScreen> {
  static const List<({String value, String label})> _mealSlots = [
    (value: 'breakfast', label: 'Breakfast'),
    (value: 'mid_morning', label: 'Mid-Morning'),
    (value: 'lunch', label: 'Lunch'),
    (value: 'evening_snack', label: 'Snack'),
    (value: 'dinner', label: 'Dinner'),
  ];

  static const List<({String value, String label})> _categories = [
    (value: 'all', label: 'All'),
    (value: 'kerala', label: 'Kerala'),
    (value: 'indian', label: 'Indian'),
    (value: 'protein', label: 'Protein'),
    (value: 'snack', label: 'Snack'),
  ];

  bool _loading = true;
  String? _error;
  String? _message;
  Map<String, dynamic>? _activePlan;
  Map<String, dynamic>? _dailySummary;
  List<Map<String, dynamic>> _foods = [];
  DateTime _selectedDate = DateTime.now();

  @override
  void initState() {
    super.initState();
    _loadData();
  }

  String get _dateIso => _selectedDate.toIso8601String().split('T').first;

  Future<void> _loadData() async {
    setState(() {
      _error = null;
      if (_activePlan == null && _dailySummary == null) _loading = true;
    });
    try {
      final results = await Future.wait([
        ApiClient.instance.fetchAll('diet-plans/'),
        ApiClient.instance.fetchAll('foods/'),
        ApiClient.instance.dio.get(
          'meal-logs/daily-summary/',
          queryParameters: {'date': _dateIso},
        ),
      ]);
      if (!mounted) return;
      final plans = results[0] as List<Map<String, dynamic>>;
      final foods = results[1] as List<Map<String, dynamic>>;
      final dailyRes = results[2] as dynamic;
      setState(() {
        _activePlan = plans.isEmpty ? null : plans.first;
        _foods = foods;
        _dailySummary = Map<String, dynamic>.from(dailyRes.data as Map);
        _loading = false;
      });
    } catch (e) {
      if (!mounted) return;
      setState(() {
        _error = errorText(e, 'Failed to load diet plan.');
        _loading = false;
      });
    }
  }

  Future<void> _openLogMealSheet() async {
    var selectedSlot = 'breakfast';
    var selectedCat = 'all';
    var customMode = false;
    var query = '';
    int? selectedFoodId = _foods.isNotEmpty ? _foods.first['id'] as int? : null;
    final servingsCtrl = TextEditingController(text: '1');
    final customNameCtrl = TextEditingController();
    final customCalCtrl = TextEditingController();
    final customProCtrl = TextEditingController();
    final customCarbCtrl = TextEditingController();
    final customFatCtrl = TextEditingController();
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
            final filteredFoods = _foods.where((f) {
              if (selectedCat != 'all' && f['category'] != selectedCat) return false;
              if (query.trim().isEmpty) return true;
              return '${f['name']} ${f['serving_description']}'
                  .toLowerCase()
                  .contains(query.trim().toLowerCase());
            }).toList();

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
                          'Log Meal',
                          style: TextStyle(fontSize: 19, fontWeight: FontWeight.w800),
                        ),
                      ),
                      TextButton(
                        onPressed: () => setSheetState(() => customMode = !customMode),
                        child: Text(customMode ? 'Use Kerala/Indian List' : 'Custom Food'),
                      ),
                    ],
                  ),
                  Wrap(
                    spacing: 6,
                    runSpacing: 6,
                    children: _mealSlots.map((slot) {
                      return ChoiceChip(
                        label: Text(slot.label),
                        selected: selectedSlot == slot.value,
                        onSelected: (_) => setSheetState(() => selectedSlot = slot.value),
                        selectedColor: AppColors.primaryLight,
                        showCheckmark: false,
                      );
                    }).toList(),
                  ),
                  const SizedBox(height: 12),
                  if (!customMode) ...[
                    TextField(
                      decoration: const InputDecoration(
                        hintText: 'Search Puttu, Appam, Fish, Oats...',
                        prefixIcon: Icon(Icons.search),
                      ),
                      onChanged: (v) => setSheetState(() => query = v),
                    ),
                    const SizedBox(height: 8),
                    Wrap(
                      spacing: 6,
                      children: _categories.map((c) {
                        return ChoiceChip(
                          label: Text(c.label),
                          selected: selectedCat == c.value,
                          onSelected: (_) => setSheetState(() => selectedCat = c.value),
                          selectedColor: AppColors.coralLight,
                          showCheckmark: false,
                        );
                      }).toList(),
                    ),
                    const SizedBox(height: 8),
                    SizedBox(
                      height: 185,
                      child: ListView.builder(
                        itemCount: filteredFoods.length,
                        itemBuilder: (_, idx) {
                          final f = filteredFoods[idx];
                          final id = f['id'] as int;
                          final isSel = selectedFoodId == id;
                          return ListTile(
                            dense: true,
                            selected: isSel,
                            selectedTileColor: AppColors.primaryLight,
                            title: Text(
                              '${f['name']} (${f['calories']} kcal)',
                              style: const TextStyle(fontWeight: FontWeight.w700, fontSize: 13.5),
                            ),
                            subtitle: Text(
                              '${f['serving_description']} · P ${f['protein_g']}g · C ${f['carbs_g']}g · F ${f['fats_g']}g',
                              style: const TextStyle(fontSize: 11.5),
                            ),
                            onTap: () => setSheetState(() => selectedFoodId = id),
                          );
                        },
                      ),
                    ),
                    const SizedBox(height: 8),
                    TextField(
                      controller: servingsCtrl,
                      keyboardType: const TextInputType.numberWithOptions(decimal: true),
                      decoration: const InputDecoration(labelText: 'Servings (e.g. 1 or 1.5)'),
                    ),
                  ] else ...[
                    TextField(
                      controller: customNameCtrl,
                      decoration: const InputDecoration(labelText: 'Food Name *'),
                    ),
                    const SizedBox(height: 8),
                    Row(
                      children: [
                        Expanded(
                          child: TextField(
                            controller: customCalCtrl,
                            keyboardType: TextInputType.number,
                            decoration: const InputDecoration(labelText: 'Calories *'),
                          ),
                        ),
                        const SizedBox(width: 8),
                        Expanded(
                          child: TextField(
                            controller: customProCtrl,
                            keyboardType: const TextInputType.numberWithOptions(decimal: true),
                            decoration: const InputDecoration(labelText: 'Protein (g)'),
                          ),
                        ),
                      ],
                    ),
                    const SizedBox(height: 8),
                    Row(
                      children: [
                        Expanded(
                          child: TextField(
                            controller: customCarbCtrl,
                            keyboardType: const TextInputType.numberWithOptions(decimal: true),
                            decoration: const InputDecoration(labelText: 'Carbs (g)'),
                          ),
                        ),
                        const SizedBox(width: 8),
                        Expanded(
                          child: TextField(
                            controller: customFatCtrl,
                            keyboardType: const TextInputType.numberWithOptions(decimal: true),
                            decoration: const InputDecoration(labelText: 'Fats (g)'),
                          ),
                        ),
                      ],
                    ),
                  ],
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
                                'logged_date': _dateIso,
                                'meal_type': selectedSlot,
                              };
                              if (customMode) {
                                final cal = int.tryParse(customCalCtrl.text.trim());
                                if (customNameCtrl.text.trim().isEmpty || cal == null) {
                                  setSheetState(() {
                                    saving = false;
                                    modalError = 'Enter food name and calories.';
                                  });
                                  return;
                                }
                                payload['food_name'] = customNameCtrl.text.trim();
                                payload['calories'] = cal;
                                payload['protein_g'] = double.tryParse(customProCtrl.text.trim()) ?? 0;
                                payload['carbs_g'] = double.tryParse(customCarbCtrl.text.trim()) ?? 0;
                                payload['fats_g'] = double.tryParse(customFatCtrl.text.trim()) ?? 0;
                              } else {
                                if (selectedFoodId == null) {
                                  setSheetState(() {
                                    saving = false;
                                    modalError = 'Pick a food item first.';
                                  });
                                  return;
                                }
                                payload['food_item'] = selectedFoodId;
                                payload['servings'] = double.tryParse(servingsCtrl.text.trim()) ?? 1;
                              }
                              await ApiClient.instance.dio.post('meal-logs/', data: payload);
                              if (!ctx.mounted) return;
                              Navigator.pop(ctx);
                              if (!mounted) return;
                              setState(() => _message = 'Meal logged!');
                              await _loadData();
                            } catch (e) {
                              setSheetState(() {
                                saving = false;
                                modalError = errorText(e, 'Could not log meal.');
                              });
                            }
                          },
                    child: Text(saving ? 'Saving...' : 'Save Meal Log'),
                  ),
                ],
              ),
            );
          },
        );
      },
    );

    servingsCtrl.dispose();
    customNameCtrl.dispose();
    customCalCtrl.dispose();
    customProCtrl.dispose();
    customCarbCtrl.dispose();
    customFatCtrl.dispose();
  }

  Future<void> _deleteLog(int id) async {
    try {
      await ApiClient.instance.dio.delete('meal-logs/$id/');
      if (!mounted) return;
      setState(() => _message = 'Meal log removed.');
      await _loadData();
    } catch (e) {
      if (!mounted) return;
      setState(() => _error = errorText(e, 'Could not remove log.'));
    }
  }

  ({String label, BadgeTone tone, Color dotColor}) _mealMeta(String? rawType) {
    switch ((rawType ?? '').toLowerCase()) {
      case 'breakfast':
        return (label: 'Breakfast', tone: BadgeTone.amber, dotColor: AppColors.amber);
      case 'mid_morning':
        return (label: 'Mid-Morning', tone: BadgeTone.sky, dotColor: AppColors.sky);
      case 'lunch':
        return (label: 'Lunch', tone: BadgeTone.green, dotColor: AppColors.primary);
      case 'evening_snack':
        return (label: 'Evening Snack', tone: BadgeTone.amber, dotColor: AppColors.coral);
      case 'dinner':
        return (label: 'Dinner', tone: BadgeTone.violet, dotColor: AppColors.violet);
      default:
        return (label: titleCase(rawType), tone: BadgeTone.slate, dotColor: AppColors.textMuted);
    }
  }

  @override
  Widget build(BuildContext context) {
    final activePlan = _activePlan;
    final meals = ((activePlan?['meals'] as List?) ?? const [])
        .whereType<Map>()
        .map((m) => Map<String, dynamic>.from(m))
        .toList();
    final planned = (_dailySummary?['planned'] as Map?)?.cast<String, dynamic>() ?? {};
    final eaten = (_dailySummary?['eaten'] as Map?)?.cast<String, dynamic>() ?? {};
    final loggedList = ((_dailySummary?['logs'] as List?) ?? const [])
        .whereType<Map>()
        .map((e) => Map<String, dynamic>.from(e))
        .toList();

    final plannedCal = asDouble(planned['calories'], 2000);
    final eatenCal = asDouble(eaten['calories'], 0);
    final adherencePct = _dailySummary?['adherence_pct'] ?? 0;

    return RefreshIndicator(
      onRefresh: _loadData,
      child: ListView(
        padding: const EdgeInsets.all(18),
        children: [
          SectionHeader(
            eyebrow: 'NUTRITION & FOOD LOG',
            title: 'My Diet',
            subtitle: 'Track Kerala & Indian meals against your daily target',
            trailing: ElevatedButton.icon(
              onPressed: _openLogMealSheet,
              icon: const Icon(Icons.add, size: 18),
              label: const Text('Log Meal'),
              style: ElevatedButton.styleFrom(
                padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 10),
                minimumSize: Size.zero,
              ),
            ),
          ),
          const SizedBox(height: 10),
          Row(
            children: [
              IconButton(
                onPressed: () {
                  setState(() => _selectedDate = _selectedDate.subtract(const Duration(days: 1)));
                  _loadData();
                },
                icon: const Icon(Icons.chevron_left),
              ),
              Expanded(
                child: Text(
                  formatDate(_dateIso),
                  textAlign: TextAlign.center,
                  style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 14),
                ),
              ),
              IconButton(
                onPressed: () {
                  setState(() => _selectedDate = _selectedDate.add(const Duration(days: 1)));
                  _loadData();
                },
                icon: const Icon(Icons.chevron_right),
              ),
            ],
          ),
          if (_message != null) ...[
            const SizedBox(height: 8),
            StatusBanner(message: _message!),
          ],
          if (_error != null) ...[
            const SizedBox(height: 8),
            StatusBanner(message: _error!, isError: true),
          ],
          const SizedBox(height: 12),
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
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Row(
                      mainAxisAlignment: MainAxisAlignment.spaceBetween,
                      children: [
                        const Text(
                          'Planned vs Eaten Today',
                          style: TextStyle(fontWeight: FontWeight.w800, fontSize: 15),
                        ),
                        AppBadge(label: '$adherencePct% goal', tone: BadgeTone.green),
                      ],
                    ),
                    const SizedBox(height: 10),
                    _MacroProgressRow(
                      label: 'Calories',
                      eaten: eatenCal,
                      planned: plannedCal,
                      unit: 'kcal',
                      color: AppColors.coral,
                    ),
                    const SizedBox(height: 8),
                    _MacroProgressRow(
                      label: 'Protein',
                      eaten: asDouble(eaten['protein_g'], 0),
                      planned: asDouble(planned['protein_g'], 150),
                      unit: 'g',
                      color: AppColors.primary,
                    ),
                    const SizedBox(height: 8),
                    _MacroProgressRow(
                      label: 'Carbs',
                      eaten: asDouble(eaten['carbs_g'], 0),
                      planned: asDouble(planned['carbs_g'], 225),
                      unit: 'g',
                      color: AppColors.sky,
                    ),
                    const SizedBox(height: 8),
                    _MacroProgressRow(
                      label: 'Fats',
                      eaten: asDouble(eaten['fats_g'], 0),
                      planned: asDouble(planned['fats_g'], 55),
                      unit: 'g',
                      color: AppColors.amber,
                    ),
                  ],
                ),
              ),
            ),
            const SizedBox(height: 14),
            Text(
              'Logged Meals (${loggedList.length})',
              style: const TextStyle(fontSize: 16, fontWeight: FontWeight.w800),
            ),
            const SizedBox(height: 8),
            if (loggedList.isEmpty)
              const EmptyCard(
                icon: Icons.rice_bowl_outlined,
                title: 'No Meals Logged Yet',
                description: 'Tap Log Meal above to track food from the Kerala/Indian catalog.',
              )
            else
              ...loggedList.map((item) {
                final meta = _mealMeta(item['meal_type']?.toString());
                return Padding(
                  padding: const EdgeInsets.only(bottom: 8),
                  child: Card(
                    child: ListTile(
                      title: Text(
                        (item['food_name'] ?? 'Meal').toString(),
                        style: const TextStyle(fontWeight: FontWeight.w700, fontSize: 14),
                      ),
                      subtitle: Text(
                        '${meta.label} · ${item['calories']} kcal · P ${item['protein_g']}g · C ${item['carbs_g']}g · F ${item['fats_g']}g',
                        style: const TextStyle(fontSize: 12),
                      ),
                      trailing: IconButton(
                        icon: const Icon(Icons.delete_outline, color: AppColors.rose),
                        onPressed: () => _deleteLog(item['id'] as int),
                      ),
                    ),
                  ),
                );
              }),
            const SizedBox(height: 16),
            if (activePlan != null) ...[
              Card(
                child: Padding(
                  padding: const EdgeInsets.all(16),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        (activePlan['name'] ?? 'Prescribed Diet Plan').toString(),
                        style: const TextStyle(fontSize: 17, fontWeight: FontWeight.w800),
                      ),
                      if ((activePlan['description'] ?? '').toString().isNotEmpty) ...[
                        const SizedBox(height: 6),
                        Text(
                          activePlan['description'].toString(),
                          style: const TextStyle(fontSize: 13, color: AppColors.textSub),
                        ),
                      ],
                    ],
                  ),
                ),
              ),
              const SizedBox(height: 10),
              ...meals.map((m) {
                final meta = _mealMeta(m['meal_type']?.toString());
                return Padding(
                  padding: const EdgeInsets.only(bottom: 8),
                  child: Card(
                    child: ListTile(
                      leading: Container(
                        width: 10,
                        height: 10,
                        decoration: BoxDecoration(color: meta.dotColor, shape: BoxShape.circle),
                      ),
                      title: Text(
                        (m['food'] ?? 'Meal').toString(),
                        style: const TextStyle(fontWeight: FontWeight.w700, fontSize: 14),
                      ),
                      subtitle: Text('${meta.label} · ${m['quantity'] ?? ''}'),
                    ),
                  ),
                );
              }),
            ],
          ],
        ],
      ),
    );
  }
}

class _MacroProgressRow extends StatelessWidget {
  const _MacroProgressRow({
    required this.label,
    required this.eaten,
    required this.planned,
    required this.unit,
    required this.color,
  });

  final String label;
  final double eaten;
  final double planned;
  final String unit;
  final Color color;

  @override
  Widget build(BuildContext context) {
    final ratio = planned > 0 ? (eaten / planned).clamp(0.0, 1.0) : 0.0;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Row(
          mainAxisAlignment: MainAxisAlignment.spaceBetween,
          children: [
            Text(label, style: const TextStyle(fontSize: 12.5, fontWeight: FontWeight.w700)),
            Text(
              '${eaten.toStringAsFixed(0)} / ${planned.toStringAsFixed(0)} $unit',
              style: const TextStyle(fontSize: 12, color: AppColors.textMuted),
            ),
          ],
        ),
        const SizedBox(height: 4),
        ClipRRect(
          borderRadius: BorderRadius.circular(999),
          child: LinearProgressIndicator(
            value: ratio,
            minHeight: 7,
            backgroundColor: AppColors.border,
            valueColor: AlwaysStoppedAnimation(color),
          ),
        ),
      ],
    );
  }
}

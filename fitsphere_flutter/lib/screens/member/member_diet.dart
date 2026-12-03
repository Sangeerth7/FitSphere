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
  bool _loading = true;
  String? _error;
  List<Map<String, dynamic>> _plans = [];
  int _selectedPlanIdx = 0;

  @override
  void initState() {
    super.initState();
    _loadData();
  }

  Future<void> _loadData() async {
    setState(() {
      _error = null;
      if (_plans.isEmpty) _loading = true;
    });
    try {
      final rows = await ApiClient.instance.fetchAll('diet-plans/');
      if (!mounted) return;
      setState(() {
        _plans = rows;
        if (_selectedPlanIdx >= _plans.length) _selectedPlanIdx = 0;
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

  ({String label, BadgeTone tone, Color dotColor}) _mealMeta(String? rawType) {
    switch ((rawType ?? '').toLowerCase()) {
      case 'breakfast':
        return (label: 'Breakfast', tone: BadgeTone.amber, dotColor: AppColors.amber);
      case 'mid_morning':
        return (label: 'Mid-Morning', tone: BadgeTone.sky, dotColor: AppColors.sky);
      case 'lunch':
        return (label: 'Lunch', tone: BadgeTone.green, dotColor: AppColors.primary);
      case 'evening_snack':
        return (
          label: 'Evening Snack',
          tone: BadgeTone.amber,
          dotColor: const Color(0xFFEA580C),
        );
      case 'dinner':
        return (label: 'Dinner', tone: BadgeTone.violet, dotColor: AppColors.violet);
      default:
        return (
          label: titleCase(rawType),
          tone: BadgeTone.slate,
          dotColor: AppColors.textMuted,
        );
    }
  }

  @override
  Widget build(BuildContext context) {
    final activePlan = _plans.isEmpty ? null : _plans[_selectedPlanIdx];
    final meals = ((activePlan?['meals'] as List?) ?? const [])
        .whereType<Map>()
        .map((m) => Map<String, dynamic>.from(m))
        .toList();

    return RefreshIndicator(
      onRefresh: _loadData,
      child: ListView(
        padding: const EdgeInsets.all(18),
        children: [
          const SectionHeader(
            eyebrow: 'NUTRITION',
            title: 'My Diet',
            subtitle: 'Personalized daily nutrition and meal plan',
          ),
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
              icon: Icons.restaurant_menu_outlined,
              title: 'No Diet Plan Assigned',
              description:
                  'You do not have an active diet plan assigned yet. Ask your trainer to generate one.',
            )
          else ...[
            if (_plans.length > 1) ...[
              SizedBox(
                height: 38,
                child: ListView.separated(
                  scrollDirection: Axis.horizontal,
                  itemCount: _plans.length,
                  separatorBuilder: (_, __) => const SizedBox(width: 8),
                  itemBuilder: (context, idx) {
                    final plan = _plans[idx];
                    return ChoiceChip(
                      label: Text((plan['name'] ?? 'Plan ${idx + 1}').toString()),
                      selected: idx == _selectedPlanIdx,
                      onSelected: (_) => setState(() => _selectedPlanIdx = idx),
                      selectedColor: AppColors.primaryLight,
                      showCheckmark: false,
                    );
                  },
                ),
              ),
              const SizedBox(height: 12),
            ],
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
                                (activePlan['name'] ?? 'Diet Plan').toString(),
                                style: const TextStyle(
                                  fontSize: 18,
                                  fontWeight: FontWeight.w800,
                                  color: AppColors.text,
                                ),
                              ),
                              if ((activePlan['goal'] ?? '').toString().isNotEmpty) ...[
                                const SizedBox(height: 6),
                                AppBadge(
                                  label: titleCase(activePlan['goal'].toString()),
                                  tone: BadgeTone.green,
                                ),
                              ],
                            ],
                          ),
                        ),
                        if (activePlan['calories_target'] != null)
                          Container(
                            padding: const EdgeInsets.symmetric(
                              horizontal: 14,
                              vertical: 8,
                            ),
                            decoration: BoxDecoration(
                              color: AppColors.coralLight,
                              borderRadius: BorderRadius.circular(16),
                            ),
                            child: Column(
                              children: [
                                Text(
                                  '${activePlan['calories_target']}',
                                  style: const TextStyle(
                                    fontSize: 18,
                                    fontWeight: FontWeight.w900,
                                    color: AppColors.coralDark,
                                  ),
                                ),
                                const Text(
                                  'kcal / day',
                                  style: TextStyle(
                                    fontSize: 10.5,
                                    fontWeight: FontWeight.w700,
                                    color: AppColors.coralDark,
                                  ),
                                ),
                              ],
                            ),
                          ),
                      ],
                    ),
                    if (activePlan['calories_target'] != null) ...[
                      const SizedBox(height: 14),
                      Builder(
                        builder: (_) {
                          final kcal = (num.tryParse('${activePlan['calories_target']}') ?? 2000).toDouble();
                          final carbs = (kcal * 0.45 / 4).round();
                          final protein = (kcal * 0.30 / 4).round();
                          final fats = (kcal * 0.25 / 9).round();
                          return Row(
                            children: [
                              Expanded(
                                child: Container(
                                  padding: const EdgeInsets.symmetric(vertical: 10, horizontal: 8),
                                  decoration: BoxDecoration(
                                    color: AppColors.primaryLight,
                                    borderRadius: BorderRadius.circular(16),
                                  ),
                                  child: Column(
                                    children: [
                                      const Text('Carbs', style: TextStyle(fontSize: 11, color: AppColors.textMuted)),
                                      Text('${carbs}g', style: const TextStyle(fontWeight: FontWeight.w900, fontSize: 15, color: AppColors.primaryDark)),
                                    ],
                                  ),
                                ),
                              ),
                              const SizedBox(width: 8),
                              Expanded(
                                child: Container(
                                  padding: const EdgeInsets.symmetric(vertical: 10, horizontal: 8),
                                  decoration: BoxDecoration(
                                    color: AppColors.coralLight,
                                    borderRadius: BorderRadius.circular(16),
                                  ),
                                  child: Column(
                                    children: [
                                      const Text('Protein', style: TextStyle(fontSize: 11, color: AppColors.textMuted)),
                                      Text('${protein}g', style: const TextStyle(fontWeight: FontWeight.w900, fontSize: 15, color: AppColors.coralDark)),
                                    ],
                                  ),
                                ),
                              ),
                              const SizedBox(width: 8),
                              Expanded(
                                child: Container(
                                  padding: const EdgeInsets.symmetric(vertical: 10, horizontal: 8),
                                  decoration: BoxDecoration(
                                    color: AppColors.amberBg,
                                    borderRadius: BorderRadius.circular(16),
                                  ),
                                  child: Column(
                                    children: [
                                      const Text('Fats', style: TextStyle(fontSize: 11, color: AppColors.textMuted)),
                                      Text('${fats}g', style: const TextStyle(fontWeight: FontWeight.w900, fontSize: 15, color: AppColors.amber)),
                                    ],
                                  ),
                                ),
                              ),
                            ],
                          );
                        },
                      ),
                    ],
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
                          'Assigned: ${formatDate(activePlan['created_at']?.toString())}',
                          style: const TextStyle(fontSize: 12, color: AppColors.textMuted),
                        ),
                        Text(
                          '${meals.length} ${meals.length == 1 ? 'Meal' : 'Meals'} scheduled',
                          style: const TextStyle(fontSize: 12, color: AppColors.textMuted),
                        ),
                      ],
                    ),
                  ],
                ),
              ),
            ),
            const SizedBox(height: 18),
            const Text(
              'Daily Meal Schedule',
              style: TextStyle(
                fontSize: 16,
                fontWeight: FontWeight.w800,
                color: AppColors.text,
              ),
            ),
            const SizedBox(height: 10),
            if (meals.isEmpty)
              const EmptyCard(
                icon: Icons.no_meals_outlined,
                title: 'No Meals Listed',
                description: 'Meals added to this diet plan will appear here.',
              )
            else
              ...meals.map((m) {
                final meta = _mealMeta(m['meal_type']?.toString());
                return Padding(
                  padding: const EdgeInsets.only(bottom: 10),
                  child: Card(
                    child: Padding(
                      padding: const EdgeInsets.all(14),
                      child: Row(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Container(
                            width: 10,
                            height: 10,
                            margin: const EdgeInsets.only(top: 6),
                            decoration: BoxDecoration(
                              color: meta.dotColor,
                              shape: BoxShape.circle,
                            ),
                          ),
                          const SizedBox(width: 12),
                          Expanded(
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                Wrap(
                                  spacing: 8,
                                  runSpacing: 4,
                                  crossAxisAlignment: WrapCrossAlignment.center,
                                  children: [
                                    AppBadge(label: meta.label, tone: meta.tone),
                                    if ((m['quantity'] ?? '').toString().isNotEmpty)
                                      Text(
                                        m['quantity'].toString(),
                                        style: const TextStyle(
                                          fontSize: 12.5,
                                          fontWeight: FontWeight.w600,
                                          color: AppColors.textMuted,
                                        ),
                                      ),
                                  ],
                                ),
                                const SizedBox(height: 6),
                                Text(
                                  (m['food'] ?? 'Meal').toString(),
                                  style: const TextStyle(
                                    fontSize: 15,
                                    fontWeight: FontWeight.w700,
                                    color: AppColors.text,
                                  ),
                                ),
                                if ((m['notes'] ?? '').toString().isNotEmpty) ...[
                                  const SizedBox(height: 4),
                                  Text(
                                    m['notes'].toString(),
                                    style: const TextStyle(
                                      fontSize: 12.5,
                                      color: AppColors.textMuted,
                                    ),
                                  ),
                                ],
                              ],
                            ),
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

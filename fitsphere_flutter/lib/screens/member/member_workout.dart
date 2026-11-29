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
      final rows = await ApiClient.instance.fetchAll('workouts/');
      if (!mounted) return;
      setState(() {
        _plans = rows;
        if (_selectedPlanIdx >= _plans.length) _selectedPlanIdx = 0;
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

  @override
  Widget build(BuildContext context) {
    final activePlan = _plans.isEmpty ? null : _plans[_selectedPlanIdx];
    final exercises = ((activePlan?['exercises'] as List?) ?? const [])
        .whereType<Map>()
        .map((e) => Map<String, dynamic>.from(e))
        .toList();

    return RefreshIndicator(
      onRefresh: _loadData,
      child: ListView(
        padding: const EdgeInsets.all(18),
        children: [
          const SectionHeader(
            eyebrow: 'FITNESS ROUTINE',
            title: 'My Workout',
            subtitle: 'Your tailored weekly split schedule and exercises',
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
              icon: Icons.fitness_center_outlined,
              title: 'No Workout Plan Assigned',
              description:
                  'Your trainer has not assigned a workout plan yet. Request one during your next gym visit!',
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
                    final selected = idx == _selectedPlanIdx;
                    return ChoiceChip(
                      label: Text((plan['title'] ?? 'Plan ${idx + 1}').toString()),
                      selected: selected,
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
        ],
      ),
    );
  }
}

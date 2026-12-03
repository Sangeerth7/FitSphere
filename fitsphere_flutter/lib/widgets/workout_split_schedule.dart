import 'package:flutter/material.dart';

import '../core/theme.dart';
import '../utils/workout_split.dart';
import 'common.dart';

class WorkoutSplitSchedule extends StatefulWidget {
  const WorkoutSplitSchedule({
    super.key,
    required this.exercises,
    this.onDeleteExercise,
  });

  final List<Map<String, dynamic>> exercises;
  final Future<void> Function(Map<String, dynamic> exercise)? onDeleteExercise;

  @override
  State<WorkoutSplitSchedule> createState() => _WorkoutSplitScheduleState();
}

class _WorkoutSplitScheduleState extends State<WorkoutSplitSchedule> {
  int _selectedIndex = 0;

  @override
  Widget build(BuildContext context) {
    final groups = groupExercisesByDay(widget.exercises);
    if (groups.isEmpty) {
      return const EmptyCard(
        icon: Icons.fitness_center_outlined,
        title: 'No Exercises Scheduled',
        description: 'Exercises added to this routine will appear grouped by day.',
      );
    }

    final safeIndex = _selectedIndex >= groups.length ? 0 : _selectedIndex;
    final activeGroup = groups[safeIndex];

    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        if (groups.length > 1) ...[
          SizedBox(
            height: 64,
            child: ListView.separated(
              scrollDirection: Axis.horizontal,
              itemCount: groups.length,
              separatorBuilder: (_, __) => const SizedBox(width: 8),
              itemBuilder: (context, index) {
                final g = groups[index];
                final selected = index == safeIndex;
                return InkWell(
                  borderRadius: BorderRadius.circular(20),
                  onTap: () => setState(() => _selectedIndex = index),
                  child: AnimatedContainer(
                    duration: const Duration(milliseconds: 180),
                    constraints: const BoxConstraints(minWidth: 76),
                    padding: const EdgeInsets.symmetric(vertical: 8, horizontal: 12),
                    decoration: BoxDecoration(
                      color: selected ? AppColors.primary : AppColors.surface,
                      borderRadius: BorderRadius.circular(20),
                      border: Border.all(
                        color: selected ? AppColors.primary : AppColors.borderLight,
                      ),
                      boxShadow: selected
                          ? [
                              BoxShadow(
                                color: AppColors.primary.withValues(alpha: 0.25),
                                blurRadius: 10,
                                offset: const Offset(0, 4),
                              ),
                            ]
                          : null,
                    ),
                    child: Column(
                      mainAxisAlignment: MainAxisAlignment.center,
                      children: [
                        Text(
                          'D${g.dayNumber > 0 ? g.dayNumber : index + 1}',
                          style: TextStyle(
                            fontSize: 13,
                            fontWeight: FontWeight.w900,
                            color: selected ? Colors.white : AppColors.text,
                          ),
                        ),
                        const SizedBox(height: 2),
                        Text(
                          g.shortLabel,
                          style: TextStyle(
                            fontSize: 10.5,
                            fontWeight: FontWeight.w700,
                            color: selected ? Colors.white.withValues(alpha: 0.9) : AppColors.textMuted,
                          ),
                        ),
                      ],
                    ),
                  ),
                );
              },
            ),
          ),
          const SizedBox(height: 12),
        ],
        Card(
          child: Padding(
            padding: const EdgeInsets.all(16),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Row(
                  children: [
                    Container(
                      padding: const EdgeInsets.all(8),
                      decoration: BoxDecoration(
                        color: AppColors.primaryLight,
                        borderRadius: BorderRadius.circular(10),
                      ),
                      child: const Icon(
                        Icons.calendar_today_outlined,
                        size: 16,
                        color: AppColors.primaryDark,
                      ),
                    ),
                    const SizedBox(width: 10),
                    Expanded(
                      child: Text(
                        activeGroup.label,
                        style: const TextStyle(
                          fontSize: 15,
                          fontWeight: FontWeight.w800,
                          color: AppColors.text,
                        ),
                      ),
                    ),
                    AppBadge(
                      label: '${activeGroup.exercises.length} sets group',
                      tone: BadgeTone.green,
                    ),
                  ],
                ),
                const SizedBox(height: 12),
                const Divider(height: 1),
                const SizedBox(height: 8),
                ...List.generate(activeGroup.exercises.length, (i) {
                  final ex = activeGroup.exercises[i];
                  final cue = (ex['cue'] ?? '').toString();
                  final rest = ex['rest_seconds'];
                  return Container(
                    margin: const EdgeInsets.only(top: 8),
                    padding: const EdgeInsets.all(12),
                    decoration: BoxDecoration(
                      color: AppColors.surfaceAlt,
                      borderRadius: BorderRadius.circular(12),
                      border: Border.all(color: AppColors.borderLight),
                    ),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Row(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Container(
                              width: 24,
                              height: 24,
                              alignment: Alignment.center,
                              decoration: BoxDecoration(
                                color: AppColors.primaryLight,
                                borderRadius: BorderRadius.circular(7),
                              ),
                              child: Text(
                                '${i + 1}',
                                style: const TextStyle(
                                  fontSize: 12,
                                  fontWeight: FontWeight.w800,
                                  color: AppColors.primaryDark,
                                ),
                              ),
                            ),
                            const SizedBox(width: 10),
                            Expanded(
                              child: Column(
                                crossAxisAlignment: CrossAxisAlignment.start,
                                children: [
                                  Text(
                                    (ex['name'] ?? 'Exercise').toString(),
                                    style: const TextStyle(
                                      fontSize: 14.5,
                                      fontWeight: FontWeight.w700,
                                      color: AppColors.text,
                                    ),
                                  ),
                                  const SizedBox(height: 6),
                                  Wrap(
                                    spacing: 6,
                                    runSpacing: 6,
                                    children: [
                                      AppBadge(
                                        label: '${ex['sets'] ?? 3} sets',
                                        tone: BadgeTone.sky,
                                      ),
                                      AppBadge(
                                        label: '${ex['reps'] ?? 10} reps',
                                        tone: BadgeTone.green,
                                      ),
                                      if (rest != null && rest.toString().isNotEmpty)
                                        AppBadge(
                                          label: '${rest}s rest',
                                          tone: BadgeTone.slate,
                                        ),
                                    ],
                                  ),
                                ],
                              ),
                            ),
                            if (widget.onDeleteExercise != null && ex['id'] != null)
                              IconButton(
                                icon: const Icon(
                                  Icons.delete_outline,
                                  size: 19,
                                  color: AppColors.rose,
                                ),
                                tooltip: 'Delete exercise',
                                onPressed: () => widget.onDeleteExercise!(ex),
                                visualDensity: VisualDensity.compact,
                              ),
                          ],
                        ),
                        if (cue.isNotEmpty) ...[
                          const SizedBox(height: 8),
                          Text(
                            cue,
                            style: const TextStyle(
                              fontSize: 12.5,
                              color: AppColors.textMuted,
                              height: 1.35,
                            ),
                          ),
                        ],
                      ],
                    ),
                  );
                }),
              ],
            ),
          ),
        ),
      ],
    );
  }
}

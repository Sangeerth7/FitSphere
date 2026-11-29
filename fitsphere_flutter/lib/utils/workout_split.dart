class ParsedExerciseDay {
  const ParsedExerciseDay({
    this.dayNumber,
    this.weekday = '',
    this.focus = '',
    this.cue = '',
  });

  final int? dayNumber;
  final String weekday;
  final String focus;
  final String cue;
}

class DaySplitGroup {
  DaySplitGroup({
    required this.key,
    required this.dayNumber,
    required this.weekday,
    required this.focus,
    required this.label,
    required this.shortLabel,
    required this.exercises,
  });

  final String key;
  final int dayNumber;
  final String weekday;
  final String focus;
  final String label;
  final String shortLabel;
  final List<Map<String, dynamic>> exercises;
}

final RegExp _dayNoteRe = RegExp(
  r'^Day\s+(\d+)(?:\s*\(([^-–—)]+?)\s*[-–—]\s*([^)]+)\))?\s*:?\s*(.*)$',
  caseSensitive: false,
);

ParsedExerciseDay parseExerciseDay(String? notes) {
  final raw = (notes ?? '').trim();
  final match = _dayNoteRe.firstMatch(raw);
  if (match == null) {
    return ParsedExerciseDay(cue: raw);
  }
  return ParsedExerciseDay(
    dayNumber: int.tryParse(match.group(1) ?? ''),
    weekday: (match.group(2) ?? '').trim(),
    focus: (match.group(3) ?? '').trim(),
    cue: (match.group(4) ?? '').trim(),
  );
}

List<DaySplitGroup> groupExercisesByDay(List<Map<String, dynamic>> exercises) {
  final groups = <String, DaySplitGroup>{};

  for (final exercise in exercises) {
    final parsed = parseExerciseDay(exercise['notes']?.toString());
    final key = parsed.dayNumber != null
        ? 'day-${parsed.dayNumber}-${parsed.weekday}-${parsed.focus}'
        : 'general';

    if (!groups.containsKey(key)) {
      var label = 'Workout Routine';
      var shortLabel = 'Routine';

      if (parsed.dayNumber != null) {
        if (parsed.weekday.isNotEmpty && parsed.focus.isNotEmpty) {
          label = '${parsed.weekday} · ${parsed.focus}';
          final shortDay = parsed.weekday.length > 3
              ? parsed.weekday.substring(0, 3)
              : parsed.weekday;
          shortLabel = '$shortDay · ${parsed.focus}';
        } else if (parsed.weekday.isNotEmpty) {
          label = '${parsed.weekday} (Day ${parsed.dayNumber})';
          shortLabel = parsed.weekday.length > 3
              ? parsed.weekday.substring(0, 3)
              : parsed.weekday;
        } else if (parsed.focus.isNotEmpty) {
          label = 'Day ${parsed.dayNumber} · ${parsed.focus}';
          shortLabel = 'Day ${parsed.dayNumber}';
        } else {
          label = 'Day ${parsed.dayNumber}';
          shortLabel = 'Day ${parsed.dayNumber}';
        }
      }

      groups[key] = DaySplitGroup(
        key: key,
        dayNumber: parsed.dayNumber ?? 99,
        weekday: parsed.weekday,
        focus: parsed.focus,
        label: label,
        shortLabel: shortLabel,
        exercises: [],
      );
    }

    groups[key]!.exercises.add({
      ...exercise,
      'cue': parsed.cue,
    });
  }

  final sorted = groups.values.toList()
    ..sort((a, b) => a.dayNumber.compareTo(b.dayNumber));
  return sorted;
}

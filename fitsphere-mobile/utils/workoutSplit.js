const DAY_NOTE_RE = /^Day\s+(\d+)(?:\s*\(([^-–—)]+?)\s*[-–—]\s*([^)]+)\))?\s*:?\s*(.*)$/i;

export function parseExerciseDay(notes = '') {
  const match = String(notes || '').trim().match(DAY_NOTE_RE);
  if (!match) {
    return {
      dayNumber: null,
      weekday: '',
      focus: '',
      cue: String(notes || '').trim(),
    };
  }
  return {
    dayNumber: Number(match[1]),
    weekday: (match[2] || '').trim(),
    focus: (match[3] || '').trim(),
    cue: (match[4] || '').trim(),
  };
}

export function groupExercisesByDay(exercises = []) {
  const groups = new Map();

  exercises.forEach((exercise) => {
    const parsed = parseExerciseDay(exercise.notes);
    const key = parsed.dayNumber
      ? `day-${parsed.dayNumber}-${parsed.weekday}-${parsed.focus}`
      : 'general';

    if (!groups.has(key)) {
      let label = 'Workout Routine';
      let shortLabel = 'Routine';

      if (parsed.dayNumber) {
        if (parsed.weekday && parsed.focus) {
          label = `${parsed.weekday} · ${parsed.focus}`;
          shortLabel = `${parsed.weekday.slice(0, 3)} · ${parsed.focus}`;
        } else if (parsed.weekday) {
          label = `${parsed.weekday} (Day ${parsed.dayNumber})`;
          shortLabel = parsed.weekday.slice(0, 3);
        } else if (parsed.focus) {
          label = `Day ${parsed.dayNumber} · ${parsed.focus}`;
          shortLabel = `Day ${parsed.dayNumber}`;
        } else {
          label = `Day ${parsed.dayNumber}`;
          shortLabel = `Day ${parsed.dayNumber}`;
        }
      }

      groups.set(key, {
        key,
        dayNumber: parsed.dayNumber || 99,
        weekday: parsed.weekday,
        focus: parsed.focus,
        label,
        shortLabel,
        exercises: [],
      });
    }

    groups.get(key).exercises.push({
      ...exercise,
      cue: parsed.cue,
    });
  });

  return Array.from(groups.values()).sort((a, b) => a.dayNumber - b.dayNumber);
}

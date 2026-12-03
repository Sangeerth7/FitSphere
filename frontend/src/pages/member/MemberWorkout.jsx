import { useEffect, useState } from "react";
import { FiActivity, FiClock, FiZap } from "react-icons/fi";
import PageHeader from "../../components/ui/PageHeader";
import Alert from "../../components/ui/Alert";
import Badge from "../../components/ui/Badge";
import EmptyState from "../../components/ui/EmptyState";
import WeekdayStrip from "../../components/ui/WeekdayStrip";
import { fetchAll } from "../../services/lists";
import { errorText, formatDate } from "../../utils/response";

function parseDayIndex(notes = "") {
  const m = String(notes).match(/Day\s+(\d+)/i);
  return m ? Number(m[1]) : 0;
}

const dayLabels = [
  { key: "all", short: "ALL", badge: "7d" },
  { key: "1", short: "MON", badge: "D1" },
  { key: "2", short: "TUE", badge: "D2" },
  { key: "3", short: "WED", badge: "D3" },
  { key: "4", short: "THU", badge: "D4" },
  { key: "5", short: "FRI", badge: "D5" },
  { key: "6", short: "SAT", badge: "D6" },
];

export default function MemberWorkout() {
  const [plan, setPlan] = useState(null);
  const [dayKey, setDayKey] = useState("all");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    fetchAll("workouts/")
      .then((rows) => {
        if (!active) return;
        setPlan(rows[0] || null);
      })
      .catch((err) => active && setError(errorText(err, "Workout plan could not be loaded.")))
      .finally(() => active && setLoading(false));
    return () => { active = false; };
  }, []);

  const allExercises = plan?.exercises || [];
  const filteredExercises = dayKey === "all"
    ? allExercises
    : allExercises.filter((ex) => {
        const d = parseDayIndex(ex.notes);
        return d === 0 || String(d) === dayKey;
      });

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Workouts & Split"
        title="My workout plan"
        description="Browse your current trainer-crafted weekly routine by training day."
      />
      <Alert>{error}</Alert>

      {loading ? (
        <div className="h-72 animate-pulse rounded-3xl bg-[#efeae2]" />
      ) : !plan ? (
        <div className="rounded-3xl border border-[#e6ece8] bg-white/95 p-10 shadow-sm">
          <EmptyState
            icon={FiActivity}
            title="No workout plan yet"
            description="Your trainer will generate a personalised plan based on your profile and fitness goal."
          />
        </div>
      ) : (
        <div className="space-y-4 rounded-3xl border border-[#e6ece8] bg-white/95 p-6 shadow-[0_10px_28px_-14px_rgba(22,38,35,0.10)]">
          <div className="flex flex-wrap items-start justify-between gap-3 rounded-2xl bg-gradient-to-br from-[#dff2ec] via-[#fbf7f2] to-[#fde5d8] p-5">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#1d6e64]">
                Active Routine
              </p>
              <h2 className="mt-1 font-display text-xl font-extrabold text-[#162623]">
                {plan.title}
              </h2>
              <p className="mt-1 text-xs font-medium text-[#4c5e5a]">
                Assigned {formatDate(plan.created_at)} · {allExercises.length} total exercises
              </p>
            </div>
            <Badge variant="teal">{filteredExercises.length} shown</Badge>
          </div>

          {plan.description && (
            <p className="rounded-2xl bg-[#fbf9f6] px-4 py-3 text-sm leading-6 text-[#4c5e5a]">
              {plan.description}
            </p>
          )}

          <WeekdayStrip items={dayLabels} selectedKey={dayKey} onSelect={setDayKey} />

          <ul className="space-y-2.5">
            {filteredExercises.map((ex, idx) => (
              <li
                key={ex.id ?? idx}
                className="flex items-start gap-3.5 rounded-2xl border border-[#eef2ef] bg-[#fbf9f6] px-4 py-3.5 transition hover:border-[#bde2dc] hover:bg-white"
              >
                <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-xl bg-[#e3f4f1] text-xs font-extrabold text-[#1d6e64]">
                  {idx + 1}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="font-display text-sm font-bold text-[#162623]">{ex.name}</p>
                  <div className="mt-1 flex flex-wrap gap-3">
                    <span className="inline-flex items-center gap-1 rounded-full bg-[#e3f4f1] px-2.5 py-0.5 text-[11px] font-semibold text-[#1d6e64]">
                      <FiZap size={11} /> {ex.sets} sets × {ex.reps} reps
                    </span>
                    <span className="inline-flex items-center gap-1 rounded-full bg-[#fdece6] px-2.5 py-0.5 text-[11px] font-semibold text-[#c8563a]">
                      <FiClock size={11} /> {ex.rest_seconds}s rest
                    </span>
                  </div>
                  {ex.notes && (
                    <p className="mt-1.5 text-xs text-[#7a8b87]">{ex.notes}</p>
                  )}
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

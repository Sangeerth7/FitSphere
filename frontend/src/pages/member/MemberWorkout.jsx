import { useEffect, useState } from "react";
import { FiActivity, FiClock, FiZap } from "react-icons/fi";
import PageHeader from "../../components/ui/PageHeader";
import Alert from "../../components/ui/Alert";
import Badge from "../../components/ui/Badge";
import EmptyState from "../../components/ui/EmptyState";
import { fetchAll } from "../../services/lists";
import { errorText, formatDate } from "../../utils/response";

export default function MemberWorkout() {
  const [plans, setPlans] = useState([]);
  const [selectedId, setSelectedId] = useState(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    fetchAll("workouts/")
      .then((rows) => {
        if (!active) return;
        setPlans(rows);
        setSelectedId(rows[0]?.id || null);
      })
      .catch((err) => active && setError(errorText(err, "Workout plans could not be loaded.")))
      .finally(() => active && setLoading(false));
    return () => { active = false; };
  }, []);

  const selected = plans.find((p) => p.id === selectedId) || plans[0];

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Fitness"
        title="My workout plan"
        description="Your personalised workout programme. Ask your trainer to update it any time."
      />
      <Alert>{error}</Alert>

      {loading ? (
        <div className="grid gap-5 lg:grid-cols-[1fr_1.4fr]">
          <div className="space-y-2">
            {[1, 2, 3].map((i) => (
              <div key={i} className="h-14 animate-pulse rounded-2xl bg-[#f0f5f1]" />
            ))}
          </div>
          <div className="h-64 animate-pulse rounded-2xl bg-[#f0f5f1]" />
        </div>
      ) : plans.length === 0 ? (
        <div className="rounded-2xl border border-[#e8ede9] bg-white p-10 shadow-sm">
          <EmptyState
            icon={FiActivity}
            title="No workout plan yet"
            description="Your trainer will generate a personalised plan based on your profile and fitness goal."
          />
        </div>
      ) : (
        <div className="grid gap-5 lg:grid-cols-[1fr_1.4fr]">
          {/* Plan list */}
          <div className="space-y-2">
            {plans.map((plan) => (
              <button
                key={plan.id}
                onClick={() => setSelectedId(plan.id)}
                className={`w-full rounded-2xl border px-4 py-3.5 text-left transition ${
                  plan.id === (selected?.id)
                    ? "border-[#c0deca] bg-[#f1faf4] shadow-sm"
                    : "border-[#e8ede9] bg-white hover:border-[#c0deca] hover:bg-[#f7faf7]"
                }`}
              >
                <p className="text-sm font-semibold text-[#1a2e1f]">{plan.title}</p>
                <p className="mt-0.5 text-[12px] text-[#8fa898]">
                  {formatDate(plan.created_at)} · {plan.exercises?.length || 0} exercises
                </p>
              </button>
            ))}
          </div>

          {/* Exercise detail */}
          {selected && (
            <div className="rounded-2xl border border-[#e8ede9] bg-white p-6 shadow-sm">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#3a7c59]">
                    Active plan
                  </p>
                  <h2 className="mt-1 font-display text-xl font-bold text-[#1a2e1f]">
                    {selected.title}
                  </h2>
                  <p className="mt-1 text-sm text-[#6b7f72]">{formatDate(selected.created_at)}</p>
                </div>
                <Badge variant="green">{selected.exercises?.length || 0} exercises</Badge>
              </div>

              {selected.description && (
                <p className="mt-3 rounded-xl bg-[#f7faf7] px-4 py-3 text-sm leading-6 text-[#4a5c4f]">
                  {selected.description}
                </p>
              )}

              <ul className="mt-5 space-y-2.5">
                {(selected.exercises || []).map((ex, idx) => (
                  <li
                    key={ex.id}
                    className="flex items-start gap-3 rounded-xl border border-[#f0f5f1] bg-[#f7faf7] px-4 py-3"
                  >
                    <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-[#e8f5ee] text-[11px] font-bold text-[#3a7c59]">
                      {idx + 1}
                    </span>
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-[#1a2e1f]">{ex.name}</p>
                      <div className="mt-1 flex flex-wrap gap-3">
                        <span className="flex items-center gap-1 text-[12px] text-[#6b7f72]">
                          <FiZap size={11} className="text-[#3a7c59]" />
                          {ex.sets} sets × {ex.reps} reps
                        </span>
                        <span className="flex items-center gap-1 text-[12px] text-[#6b7f72]">
                          <FiClock size={11} className="text-[#3a7c59]" />
                          {ex.rest_seconds}s rest
                        </span>
                      </div>
                      {ex.notes && (
                        <p className="mt-1 text-[12px] text-[#8fa898]">{ex.notes}</p>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

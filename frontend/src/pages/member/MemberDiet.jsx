import { useEffect, useState } from "react";
import { FiZap } from "react-icons/fi";
import PageHeader from "../../components/ui/PageHeader";
import Alert from "../../components/ui/Alert";
import Badge from "../../components/ui/Badge";
import EmptyState from "../../components/ui/EmptyState";
import { fetchAll } from "../../services/lists";
import { errorText, formatDate, titleCase } from "../../utils/response";

const mealOrder = ["breakfast", "mid_morning", "morning_snack", "lunch", "afternoon_snack", "evening_snack", "dinner"];

const mealColors = {
  breakfast:        { bg: "bg-amber-50",  text: "text-amber-700",  dot: "bg-amber-400"  },
  mid_morning:      { bg: "bg-orange-50", text: "text-orange-600", dot: "bg-orange-400" },
  morning_snack:    { bg: "bg-orange-50", text: "text-orange-600", dot: "bg-orange-400" },
  lunch:            { bg: "bg-[#f1faf4]", text: "text-[#2d6347]",  dot: "bg-[#3a7c59]" },
  afternoon_snack:  { bg: "bg-sky-50",    text: "text-sky-700",    dot: "bg-sky-400"    },
  evening_snack:    { bg: "bg-rose-50",   text: "text-rose-600",   dot: "bg-rose-400"   },
  dinner:           { bg: "bg-violet-50", text: "text-violet-700", dot: "bg-violet-400" },
};
const defaultColor = { bg: "bg-[#f7faf7]", text: "text-[#4a5c4f]", dot: "bg-[#8fa898]" };

function mealColor(type) {
  return mealColors[type] || defaultColor;
}

export default function MemberDiet() {
  const [plans, setPlans] = useState([]);
  const [selectedId, setSelectedId] = useState(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    fetchAll("diet-plans/")
      .then((rows) => {
        if (!active) return;
        setPlans(rows);
        setSelectedId(rows[0]?.id || null);
      })
      .catch((err) => active && setError(errorText(err, "Diet plans could not be loaded.")))
      .finally(() => active && setLoading(false));
    return () => { active = false; };
  }, []);

  const selected = plans.find((p) => p.id === selectedId) || plans[0];

  const sortedMeals = (meals = []) =>
    [...meals].sort((a, b) => {
      const ai = mealOrder.indexOf(a.meal_type);
      const bi = mealOrder.indexOf(b.meal_type);
      return (ai === -1 ? 99 : ai) - (bi === -1 ? 99 : bi);
    });

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Nutrition"
        title="My diet plan"
        description="Your personalised meal programme crafted for your goal and dietary preferences."
      />
      <Alert>{error}</Alert>

      {loading ? (
        <div className="grid gap-5 lg:grid-cols-[1fr_1.4fr]">
          <div className="space-y-2">
            {[1, 2].map((i) => <div key={i} className="h-14 animate-pulse rounded-2xl bg-[#f0f5f1]" />)}
          </div>
          <div className="h-72 animate-pulse rounded-2xl bg-[#f0f5f1]" />
        </div>
      ) : plans.length === 0 ? (
        <div className="rounded-2xl border border-[#e8ede9] bg-white p-10 shadow-sm">
          <EmptyState
            icon={FiZap}
            title="No diet plan yet"
            description="Your trainer will generate a personalised meal plan once your profile has your height, weight, and goal."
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
                  plan.id === selected?.id
                    ? "border-[#c0deca] bg-[#f1faf4] shadow-sm"
                    : "border-[#e8ede9] bg-white hover:border-[#c0deca] hover:bg-[#f7faf7]"
                }`}
              >
                <p className="text-sm font-semibold text-[#1a2e1f]">{plan.name}</p>
                <p className="mt-0.5 text-[12px] text-[#8fa898]">
                  {formatDate(plan.created_at)}
                  {plan.calories_target ? ` · ${plan.calories_target} kcal` : ""}
                </p>
              </button>
            ))}
          </div>

          {/* Meal detail */}
          {selected && (
            <div className="rounded-2xl border border-[#e8ede9] bg-white p-6 shadow-sm">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#3a7c59]">
                    Current plan
                  </p>
                  <h2 className="mt-1 font-display text-xl font-bold text-[#1a2e1f]">
                    {selected.name}
                  </h2>
                  <p className="mt-1 text-sm text-[#6b7f72]">{formatDate(selected.created_at)}</p>
                </div>
                <div className="flex flex-col items-end gap-1.5">
                  {selected.goal && <Badge variant="amber">{titleCase(selected.goal)}</Badge>}
                  {selected.calories_target && (
                    <span className="text-[12px] font-semibold text-[#6b7f72]">
                      {selected.calories_target} kcal/day
                    </span>
                  )}
                </div>
              </div>

              {selected.description && (
                <p className="mt-3 rounded-xl bg-[#f7faf7] px-4 py-3 text-sm leading-6 text-[#4a5c4f]">
                  {selected.description}
                </p>
              )}

              <ul className="mt-5 space-y-2.5">
                {sortedMeals(selected.meals).map((meal) => {
                  const color = mealColor(meal.meal_type);
                  return (
                    <li
                      key={meal.id}
                      className="rounded-xl border border-[#f0f5f1] bg-[#f7faf7] px-4 py-3"
                    >
                      <div className="flex items-center gap-2">
                        <span className={`h-2 w-2 shrink-0 rounded-full ${color.dot}`} />
                        <span className={`text-[11px] font-bold uppercase tracking-wider ${color.text}`}>
                          {titleCase(meal.meal_type)}
                        </span>
                      </div>
                      <p className="mt-1 text-sm font-semibold text-[#1a2e1f]">{meal.food}</p>
                      <p className="text-[12px] text-[#6b7f72]">
                        {meal.quantity}
                        {meal.notes ? ` · ${meal.notes}` : ""}
                      </p>
                    </li>
                  );
                })}
              </ul>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

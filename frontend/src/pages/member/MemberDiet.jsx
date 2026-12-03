import { useEffect, useState } from "react";
import { FiCheckCircle, FiZap } from "react-icons/fi";
import PageHeader from "../../components/ui/PageHeader";
import Alert from "../../components/ui/Alert";
import Badge from "../../components/ui/Badge";
import EmptyState from "../../components/ui/EmptyState";
import { fetchAll } from "../../services/lists";
import { errorText, formatDate, titleCase } from "../../utils/response";

const mealOrder = ["breakfast", "mid_morning", "morning_snack", "lunch", "afternoon_snack", "evening_snack", "dinner"];

const mealColors = {
  breakfast:       { bg: "bg-[#fef4e0]", text: "text-[#b77213]", dot: "bg-[#e9a83b]" },
  mid_morning:     { bg: "bg-[#fdece6]", text: "text-[#c8563a]", dot: "bg-[#f28466]" },
  morning_snack:   { bg: "bg-[#fdece6]", text: "text-[#c8563a]", dot: "bg-[#f28466]" },
  lunch:           { bg: "bg-[#e3f4f1]", text: "text-[#1d6e64]", dot: "bg-[#2a9d8f]" },
  afternoon_snack: { bg: "bg-[#e3f2fd]", text: "text-[#0b6cb5]", dot: "bg-[#3898ec]" },
  evening_snack:   { bg: "bg-rose-50",   text: "text-rose-600",  dot: "bg-rose-400" },
  dinner:          { bg: "bg-[#eeecfd]", text: "text-[#5e4cd6]", dot: "bg-[#7c6cf0]" },
};
const defaultColor = { bg: "bg-[#f2efe9]", text: "text-[#4c5e5a]", dot: "bg-[#7a8b87]" };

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

  const calories = Number(selected?.calories_target) || 2000;
  const carbsG = Math.round((calories * 0.45) / 4);
  const proteinG = Math.round((calories * 0.30) / 4);
  const fatsG = Math.round((calories * 0.25) / 9);

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Nutrition & Macros"
        title="My nutrition plan"
        description="Personalised calorie target and meal breakdown tailored to your goal."
      />
      <Alert>{error}</Alert>

      {loading ? (
        <div className="grid gap-5 lg:grid-cols-[1fr_1.5fr]">
          <div className="space-y-2.5">
            {[1, 2].map((i) => <div key={i} className="h-16 animate-pulse rounded-3xl bg-[#efeae2]" />)}
          </div>
          <div className="h-72 animate-pulse rounded-3xl bg-[#efeae2]" />
        </div>
      ) : plans.length === 0 ? (
        <div className="rounded-3xl border border-[#e6ece8] bg-white/95 p-10 shadow-sm">
          <EmptyState
            icon={FiZap}
            title="No diet plan yet"
            description="Your trainer will generate a personalised meal plan once your profile has height, weight, and goal."
          />
        </div>
      ) : (
        <div className="grid gap-5 lg:grid-cols-[1fr_1.5fr]">
          <div className="space-y-2.5">
            {plans.map((plan) => (
              <button
                key={plan.id}
                onClick={() => setSelectedId(plan.id)}
                className={`w-full rounded-3xl border px-5 py-4 text-left transition ${
                  plan.id === selected?.id
                    ? "border-[#f28466] bg-gradient-to-r from-[#fdece6] to-[#fbf7f2] shadow-sm"
                    : "border-[#e6ece8] bg-white/95 hover:border-[#f4c0b1]"
                }`}
              >
                <p className="font-display text-sm font-extrabold text-[#162623]">{plan.name}</p>
                <p className="mt-1 text-xs text-[#7a8b87]">
                  {formatDate(plan.created_at)}
                  {plan.calories_target ? ` · ${plan.calories_target} kcal` : ""}
                </p>
              </button>
            ))}
          </div>

          {selected && (
            <div className="space-y-4 rounded-3xl border border-[#e6ece8] bg-white/95 p-6 shadow-[0_10px_28px_-14px_rgba(22,38,35,0.10)]">
              <div className="rounded-2xl bg-gradient-to-br from-[#fdece6] via-[#fbf7f2] to-[#e3f4f1] p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#c8563a]">
                      Calorie Goal
                    </p>
                    <h2 className="mt-1 font-display text-2xl font-extrabold text-[#162623]">
                      {calories.toLocaleString()} kcal
                    </h2>
                    <p className="text-xs font-medium text-[#4c5e5a]">{selected.name}</p>
                  </div>
                  {selected.goal && <Badge variant="coral">{titleCase(selected.goal)}</Badge>}
                </div>

                <div className="mt-4 grid grid-cols-3 gap-2.5">
                  <div className="rounded-2xl bg-white/90 px-3 py-2.5 text-center shadow-sm">
                    <p className="text-[10px] font-bold uppercase text-[#7a8b87]">Carbs</p>
                    <p className="font-display text-base font-extrabold text-[#162623]">{carbsG}g</p>
                    <span className="inline-block rounded-full bg-[#e3f4f1] px-2 py-0.5 text-[10px] font-bold text-[#1d6e64]">45%</span>
                  </div>
                  <div className="rounded-2xl bg-white/90 px-3 py-2.5 text-center shadow-sm">
                    <p className="text-[10px] font-bold uppercase text-[#7a8b87]">Protein</p>
                    <p className="font-display text-base font-extrabold text-[#162623]">{proteinG}g</p>
                    <span className="inline-block rounded-full bg-[#fdece6] px-2 py-0.5 text-[10px] font-bold text-[#c8563a]">30%</span>
                  </div>
                  <div className="rounded-2xl bg-white/90 px-3 py-2.5 text-center shadow-sm">
                    <p className="text-[10px] font-bold uppercase text-[#7a8b87]">Fats</p>
                    <p className="font-display text-base font-extrabold text-[#162623]">{fatsG}g</p>
                    <span className="inline-block rounded-full bg-[#fef4e0] px-2 py-0.5 text-[10px] font-bold text-[#b77213]">25%</span>
                  </div>
                </div>
              </div>

              {selected.description && (
                <p className="rounded-2xl bg-[#fbf9f6] px-4 py-3 text-sm leading-6 text-[#4c5e5a]">
                  {selected.description}
                </p>
              )}

              <div>
                <h3 className="font-display text-sm font-extrabold text-[#162623]">Today&apos;s Meals</h3>
                <ul className="mt-3 space-y-2.5">
                  {sortedMeals(selected.meals).map((meal) => {
                    const color = mealColor(meal.meal_type);
                    return (
                      <li
                        key={meal.id}
                        className="flex items-center justify-between gap-3 rounded-2xl border border-[#eef2ef] bg-[#fbf9f6] px-4 py-3.5 transition hover:border-[#f4c0b1] hover:bg-white"
                      >
                        <div className="min-w-0">
                          <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider ${color.bg} ${color.text}`}>
                            <span className={`h-1.5 w-1.5 rounded-full ${color.dot}`} />
                            {titleCase(meal.meal_type)}
                          </span>
                          <p className="mt-1.5 font-display text-sm font-bold text-[#162623]">{meal.food}</p>
                          <p className="text-xs text-[#7a8b87]">
                            {meal.quantity}
                            {meal.notes ? ` · ${meal.notes}` : ""}
                          </p>
                        </div>
                        <FiCheckCircle size={18} className="shrink-0 text-[#2a9d8f]/70" />
                      </li>
                    );
                  })}
                </ul>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

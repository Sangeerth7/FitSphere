import { useCallback, useEffect, useMemo, useState } from "react";
import { FiCheckCircle, FiPlus, FiSearch, FiTrash2, FiZap } from "react-icons/fi";
import PageHeader from "../../components/ui/PageHeader";
import Alert from "../../components/ui/Alert";
import Badge from "../../components/ui/Badge";
import Button from "../../components/ui/Button";
import EmptyState from "../../components/ui/EmptyState";
import api from "../../services/api";
import { fetchAll } from "../../services/lists";
import { errorText, formatDate, titleCase } from "../../utils/response";

const mealOrder = ["breakfast", "mid_morning", "morning_snack", "lunch", "afternoon_snack", "evening_snack", "dinner"];

const mealTypeOptions = [
  { value: "breakfast", label: "Breakfast" },
  { value: "mid_morning", label: "Mid-Morning" },
  { value: "lunch", label: "Lunch" },
  { value: "evening_snack", label: "Evening Snack" },
  { value: "dinner", label: "Dinner" },
];

const foodCategories = [
  { value: "all", label: "All" },
  { value: "kerala", label: "Kerala" },
  { value: "indian", label: "Indian" },
  { value: "protein", label: "Protein" },
  { value: "snack", label: "Snacks" },
];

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

function todayIso() {
  return new Date().toISOString().slice(0, 10);
}

export default function MemberDiet() {
  const [plan, setPlan] = useState(null);
  const [daily, setDaily] = useState(null);
  const [foods, setFoods] = useState([]);
  const [logDate, setLogDate] = useState(todayIso);
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("all");
  const [customMode, setCustomMode] = useState(false);
  const [mealType, setMealType] = useState("breakfast");
  const [selectedFoodId, setSelectedFoodId] = useState("");
  const [servings, setServings] = useState("1");
  const [customFood, setCustomFood] = useState({
    food_name: "",
    quantity: "1 serving",
    calories: "",
    protein_g: "",
    carbs_g: "",
    fats_g: "",
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [loading, setLoading] = useState(true);

  const refreshSummary = useCallback(async (dateStr) => {
    const { data } = await api.get("meal-logs/daily-summary/", { params: { date: dateStr } });
    setDaily(data);
  }, []);

  useEffect(() => {
    let active = true;
    Promise.all([
      fetchAll("diet-plans/"),
      fetchAll("foods/"),
      api.get("meal-logs/daily-summary/", { params: { date: logDate } }),
    ])
      .then(([plans, foodRows, dailyRes]) => {
        if (!active) return;
        setPlan(plans[0] || null);
        setFoods(foodRows);
        if (foodRows[0]) setSelectedFoodId(String(foodRows[0].id));
        setDaily(dailyRes.data);
      })
      .catch((err) => active && setError(errorText(err, "Diet plan could not be loaded.")))
      .finally(() => active && setLoading(false));
    return () => { active = false; };
  }, [logDate]);

  const sortedMeals = (meals = []) =>
    [...meals].sort((a, b) => {
      const ai = mealOrder.indexOf(a.meal_type);
      const bi = mealOrder.indexOf(b.meal_type);
      return (ai === -1 ? 99 : ai) - (bi === -1 ? 99 : bi);
    });

  const filteredFoods = useMemo(() => {
    const q = search.trim().toLowerCase();
    return foods.filter((f) => {
      if (category !== "all" && f.category !== category) return false;
      if (!q) return true;
      return `${f.name} ${f.serving_description}`.toLowerCase().includes(q);
    });
  }, [foods, search, category]);

  const selectedFood = foods.find((f) => String(f.id) === String(selectedFoodId)) || filteredFoods[0];

  const handleLogMeal = async (e) => {
    e.preventDefault();
    setSaving(true);
    setError("");
    setSuccess("");
    try {
      let payload;
      if (customMode) {
        if (!customFood.food_name.trim() || !customFood.calories) {
          setError("Enter food name and calories.");
          setSaving(false);
          return;
        }
        payload = {
          logged_date: logDate,
          meal_type: mealType,
          food_name: customFood.food_name.trim(),
          quantity: customFood.quantity.trim() || "1 serving",
          calories: Number(customFood.calories),
          protein_g: Number(customFood.protein_g || 0),
          carbs_g: Number(customFood.carbs_g || 0),
          fats_g: Number(customFood.fats_g || 0),
        };
      } else {
        if (!selectedFood) {
          setError("Select a food item from the Kerala/Indian catalog.");
          setSaving(false);
          return;
        }
        payload = {
          logged_date: logDate,
          meal_type: mealType,
          food_item: selectedFood.id,
          servings: Number(servings) || 1,
        };
      }
      await api.post("meal-logs/", payload);
      await refreshSummary(logDate);
      setCustomFood({ food_name: "", quantity: "1 serving", calories: "", protein_g: "", carbs_g: "", fats_g: "" });
      setSuccess("Meal logged cleanly.");
    } catch (err) {
      setError(errorText(err, "Could not log meal."));
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteLog = async (id) => {
    setError("");
    try {
      await api.delete(`meal-logs/${id}/`);
      await refreshSummary(logDate);
      setSuccess("Meal log removed.");
    } catch (err) {
      setError(errorText(err, "Could not delete meal log."));
    }
  };

  const calories = Number(plan?.calories_target) || daily?.planned?.calories || 2000;
  const planned = daily?.planned || {
    calories,
    carbs_g: Math.round((calories * 0.45) / 4),
    protein_g: Math.round((calories * 0.30) / 4),
    fats_g: Math.round((calories * 0.25) / 9),
  };
  const eaten = daily?.eaten || { calories: 0, carbs_g: 0, protein_g: 0, fats_g: 0 };
  const logs = daily?.logs || [];

  const macroBars = [
    { label: "Calories", eatenVal: eaten.calories, plannedVal: planned.calories, unit: "kcal", bar: "bg-[#f28466]" },
    { label: "Protein", eatenVal: eaten.protein_g, plannedVal: planned.protein_g, unit: "g", bar: "bg-[#2a9d8f]" },
    { label: "Carbs", eatenVal: eaten.carbs_g, plannedVal: planned.carbs_g, unit: "g", bar: "bg-[#3898ec]" },
    { label: "Fats", eatenVal: eaten.fats_g, plannedVal: planned.fats_g, unit: "g", bar: "bg-[#e9a83b]" },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Nutrition & Macros"
        title="My nutrition plan"
        description="Track daily calories & macros (planned vs eaten) and log meals from the Kerala/Indian catalog."
        actions={
          <input
            type="date"
            value={logDate}
            onChange={(e) => setLogDate(e.target.value || todayIso())}
            className="h-10 rounded-full border border-[#dce6e2] bg-white px-4 text-sm font-semibold text-[#162623] outline-none focus:border-[#2a9d8f]"
          />
        }
      />
      <Alert>{error}</Alert>
      <Alert variant="success">{success}</Alert>

      {/* Planned vs Eaten Tracker */}
      <div className="rounded-3xl border border-[#e6ece8] bg-white/95 p-6 shadow-sm space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#2a9d8f]">
              Planned vs Eaten ({formatDate(logDate)})
            </p>
            <h2 className="mt-1 font-display text-lg font-extrabold text-[#162623]">
              Daily Calorie &amp; Macro Adherence
            </h2>
          </div>
          <Badge variant={(daily?.adherence_pct ?? 0) >= 80 && (daily?.adherence_pct ?? 0) <= 115 ? "green" : "amber"}>
            {daily?.adherence_pct ?? 0}% of target
          </Badge>
        </div>

        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {macroBars.map(({ label, eatenVal, plannedVal, unit, bar }) => {
            const pct = plannedVal > 0 ? Math.min(100, Math.round((eatenVal / plannedVal) * 100)) : 0;
            return (
              <div key={label} className="rounded-2xl border border-[#eef2ef] bg-[#fbf9f6] p-4">
                <div className="flex items-baseline justify-between">
                  <span className="text-xs font-bold uppercase text-[#5e716d]">{label}</span>
                  <span className="text-xs font-semibold text-[#1d6e64]">{pct}%</span>
                </div>
                <p className="mt-1 font-display text-lg font-extrabold text-[#162623]">
                  {eatenVal} <span className="text-xs font-medium text-[#7a8b87]">/ {plannedVal} {unit}</span>
                </p>
                <div className="mt-2 h-2 overflow-hidden rounded-full bg-[#e6ece8]">
                  <div className={`h-full rounded-full ${bar}`} style={{ width: `${pct}%` }} />
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Quick Meal Logger + Seeded Kerala/Indian Catalog */}
      <form onSubmit={handleLogMeal} className="rounded-3xl border border-[#e6ece8] bg-white/95 p-6 shadow-sm space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#c8563a]">
              Food Diary
            </p>
            <h2 className="mt-1 font-display text-lg font-extrabold text-[#162623]">
              Log Meal ({customMode ? "Custom Food" : "Kerala / Indian Catalog"})
            </h2>
          </div>
          <div className="inline-flex rounded-full border border-[#e6ece8] bg-[#fbf9f6] p-1">
            <button
              type="button"
              onClick={() => setCustomMode(false)}
              className={`rounded-full px-3 py-1 text-xs font-bold ${!customMode ? "bg-[#2a9d8f] text-white" : "text-[#5e716d]"}`}
            >
              Kerala / Indian Foods
            </button>
            <button
              type="button"
              onClick={() => setCustomMode(true)}
              className={`rounded-full px-3 py-1 text-xs font-bold ${customMode ? "bg-[#162623] text-white" : "text-[#5e716d]"}`}
            >
              Custom Entry
            </button>
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-3">
          <label className="space-y-1 text-xs font-semibold text-[#4c5e5a]">
            <span>Meal slot</span>
            <select
              value={mealType}
              onChange={(e) => setMealType(e.target.value)}
              className="h-10 w-full rounded-xl border border-[#dce6e2] bg-white px-3 text-sm text-[#162623]"
            >
              {mealTypeOptions.map((m) => (
                <option key={m.value} value={m.value}>{m.label}</option>
              ))}
            </select>
          </label>

          {!customMode && (
            <>
              <label className="space-y-1 text-xs font-semibold text-[#4c5e5a]">
                <span>Search food</span>
                <div className="flex h-10 items-center gap-2 rounded-xl border border-[#dce6e2] bg-white px-3">
                  <FiSearch size={14} className="text-[#7a8b87]" />
                  <input
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Puttu, Appam, Fish, Oats..."
                    className="w-full border-0 bg-transparent text-sm text-[#162623] outline-none"
                  />
                </div>
              </label>

              <label className="space-y-1 text-xs font-semibold text-[#4c5e5a]">
                <span>Servings</span>
                <input
                  type="number"
                  step="0.25"
                  min="0.25"
                  value={servings}
                  onChange={(e) => setServings(e.target.value)}
                  className="h-10 w-full rounded-xl border border-[#dce6e2] bg-white px-3 text-sm text-[#162623]"
                />
              </label>
            </>
          )}
        </div>

        {!customMode ? (
          <div className="space-y-3">
            <div className="flex flex-wrap gap-1.5">
              {foodCategories.map((c) => (
                <button
                  key={c.value}
                  type="button"
                  onClick={() => setCategory(c.value)}
                  className={`rounded-full px-3 py-1 text-xs font-bold ${
                    category === c.value ? "bg-[#162623] text-white" : "bg-[#f2efe9] text-[#4c5e5a]"
                  }`}
                >
                  {c.label}
                </button>
              ))}
            </div>

            <div className="grid max-h-56 gap-2 overflow-y-auto pr-1 sm:grid-cols-2 lg:grid-cols-3">
              {filteredFoods.map((food) => {
                const selected = String(selectedFood?.id) === String(food.id);
                return (
                  <button
                    key={food.id}
                    type="button"
                    onClick={() => setSelectedFoodId(String(food.id))}
                    className={`rounded-2xl border p-3 text-left transition ${
                      selected
                        ? "border-[#2a9d8f] bg-[#e3f4f1]/60"
                        : "border-[#eef2ef] bg-[#fbf9f6] hover:border-[#b9d0c9]"
                    }`}
                  >
                    <p className="font-display text-sm font-bold text-[#162623]">{food.name}</p>
                    <p className="text-[11px] text-[#5e716d]">{food.serving_description}</p>
                    <p className="mt-1 text-[11px] font-bold text-[#1d6e64]">
                      {food.calories} kcal · P {food.protein_g}g · C {food.carbs_g}g · F {food.fats_g}g
                    </p>
                  </button>
                );
              })}
            </div>
          </div>
        ) : (
          <div className="grid gap-3 sm:grid-cols-3">
            <input
              value={customFood.food_name}
              onChange={(e) => setCustomFood((p) => ({ ...p, food_name: e.target.value }))}
              placeholder="Food name *"
              className="h-10 rounded-xl border border-[#dce6e2] px-3 text-sm"
            />
            <input
              value={customFood.quantity}
              onChange={(e) => setCustomFood((p) => ({ ...p, quantity: e.target.value }))}
              placeholder="Serving size"
              className="h-10 rounded-xl border border-[#dce6e2] px-3 text-sm"
            />
            <input
              type="number"
              value={customFood.calories}
              onChange={(e) => setCustomFood((p) => ({ ...p, calories: e.target.value }))}
              placeholder="Calories (kcal) *"
              className="h-10 rounded-xl border border-[#dce6e2] px-3 text-sm"
            />
            <input
              type="number"
              step="0.1"
              value={customFood.protein_g}
              onChange={(e) => setCustomFood((p) => ({ ...p, protein_g: e.target.value }))}
              placeholder="Protein (g)"
              className="h-10 rounded-xl border border-[#dce6e2] px-3 text-sm"
            />
            <input
              type="number"
              step="0.1"
              value={customFood.carbs_g}
              onChange={(e) => setCustomFood((p) => ({ ...p, carbs_g: e.target.value }))}
              placeholder="Carbs (g)"
              className="h-10 rounded-xl border border-[#dce6e2] px-3 text-sm"
            />
            <input
              type="number"
              step="0.1"
              value={customFood.fats_g}
              onChange={(e) => setCustomFood((p) => ({ ...p, fats_g: e.target.value }))}
              placeholder="Fats (g)"
              className="h-10 rounded-xl border border-[#dce6e2] px-3 text-sm"
            />
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2">
          {!customMode && selectedFood ? (
            <p className="text-xs font-semibold text-[#4c5e5a]">
              Selected: {selectedFood.name} ({Math.round(selectedFood.calories * (Number(servings) || 1))} kcal)
            </p>
          ) : <span />}
          <Button type="submit" loading={saving}>
            <FiPlus size={14} /> Log Meal
          </Button>
        </div>
      </form>

      {/* Logged Entries for Selected Date */}
      <div className="rounded-3xl border border-[#e6ece8] bg-white/95 p-6 shadow-sm space-y-3">
        <h3 className="font-display text-base font-extrabold text-[#162623]">
          Logged Meals on {formatDate(logDate)} ({logs.length})
        </h3>
        {logs.length === 0 ? (
          <p className="text-sm text-[#6b7d79]">No meals logged for this day yet.</p>
        ) : (
          <ul className="space-y-2">
            {logs.map((item) => {
              const color = mealColor(item.meal_type);
              return (
                <li
                  key={item.id}
                  className="flex items-center justify-between gap-3 rounded-2xl border border-[#eef2ef] bg-[#fbf9f6] px-4 py-3"
                >
                  <div>
                    <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase ${color.bg} ${color.text}`}>
                      {titleCase(item.meal_type)}
                    </span>
                    <p className="mt-1 font-display text-sm font-bold text-[#162623]">{item.food_name}</p>
                    <p className="text-xs text-[#5e716d]">
                      {item.quantity} · {item.calories} kcal · P {item.protein_g}g · C {item.carbs_g}g · F {item.fats_g}g
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleDeleteLog(item.id)}
                    className="rounded-lg p-2 text-[#5e716d] hover:bg-rose-50 hover:text-rose-600"
                    title="Remove meal log"
                  >
                    <FiTrash2 size={15} />
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      {/* Prescribed Diet Plan */}
      {loading ? (
        <div className="h-72 animate-pulse rounded-3xl bg-[#efeae2]" />
      ) : !plan ? (
        <div className="rounded-3xl border border-[#e6ece8] bg-white/95 p-10 shadow-sm">
          <EmptyState
            icon={FiZap}
            title="No diet plan yet"
            description="Your trainer will generate a personalised meal plan once your profile has height, weight, and goal."
          />
        </div>
      ) : (
        <div className="space-y-4 rounded-3xl border border-[#e6ece8] bg-white/95 p-6 shadow-[0_10px_28px_-14px_rgba(22,38,35,0.10)]">
          <div className="rounded-2xl bg-gradient-to-br from-[#fdece6] via-[#fbf7f2] to-[#e3f4f1] p-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#c8563a]">
                  Active Calorie Goal
                </p>
                <h2 className="mt-1 font-display text-2xl font-extrabold text-[#162623]">
                  {calories.toLocaleString()} kcal
                </h2>
                <p className="text-xs font-medium text-[#4c5e5a]">
                  {plan.name} · Assigned {formatDate(plan.created_at)}
                </p>
              </div>
              {plan.goal && <Badge variant="coral">{titleCase(plan.goal)}</Badge>}
            </div>
          </div>

          {plan.description && (
            <p className="rounded-2xl bg-[#fbf9f6] px-4 py-3 text-sm leading-6 text-[#4c5e5a]">
              {plan.description}
            </p>
          )}

          <div>
            <h3 className="font-display text-sm font-extrabold text-[#162623]">Prescribed Meals</h3>
            <ul className="mt-3 space-y-2.5">
              {sortedMeals(plan.meals).map((meal) => {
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
  );
}

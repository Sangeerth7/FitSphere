import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import {
  FiBookmark,
  FiEdit2,
  FiPlus,
  FiSave,
  FiTrash2,
  FiZap,
} from "react-icons/fi";
import PageHeader from "../../components/ui/PageHeader";
import Button from "../../components/ui/Button";
import Alert from "../../components/ui/Alert";
import Badge from "../../components/ui/Badge";
import Modal from "../../components/ui/Modal";
import { Field, SelectField } from "../../components/ui/Field";
import Table from "../../components/Table";
import TemplatesPanel from "../../components/TemplatesPanel";
import api from "../../services/api";
import { fetchAll } from "../../services/lists";
import { errorText, formatDate, titleCase } from "../../utils/response";

const GOAL_OPTIONS = [
  { value: "weight_loss", label: "Weight Loss" },
  { value: "muscle_gain", label: "Muscle Gain" },
  { value: "maintenance", label: "Maintenance" },
  { value: "general_fitness", label: "General Fitness" },
];

const MEAL_TYPE_OPTIONS = [
  { value: "breakfast", label: "Breakfast" },
  { value: "mid_morning", label: "Mid-Morning" },
  { value: "lunch", label: "Lunch" },
  { value: "evening_snack", label: "Evening Snack" },
  { value: "dinner", label: "Dinner" },
];

function emptyMeal() {
  return {
    meal_type: "breakfast",
    food: "",
    quantity: "1 serving",
    notes: "",
  };
}

export default function TrainerDiets() {
  const [params] = useSearchParams();
  const [members, setMembers] = useState([]);
  const [plans, setPlans] = useState([]);
  const [memberId, setMemberId] = useState(params.get("member") || "");
  const [engine, setEngine] = useState("auto");
  const [selectedId, setSelectedId] = useState(null);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [templateRefreshKey, setTemplateRefreshKey] = useState(0);

  // Manual Create / Edit Modal state
  const [builderOpen, setBuilderOpen] = useState(false);
  const [editingPlanId, setEditingPlanId] = useState(null);
  const [planMemberId, setPlanMemberId] = useState("");
  const [planName, setPlanName] = useState("");
  const [planGoal, setPlanGoal] = useState("general_fitness");
  const [caloriesTarget, setCaloriesTarget] = useState("2200");
  const [planDescription, setPlanDescription] = useState("");
  const [mealRows, setMealRows] = useState([emptyMeal()]);
  const [savingBuilder, setSavingBuilder] = useState(false);
  const [builderError, setBuilderError] = useState("");

  const load = async () => {
    setLoading(true);
    try {
      const [memberRows, planRows] = await Promise.all([fetchAll("members/"), fetchAll("diet-plans/")]);
      setMembers(memberRows);
      setPlans(planRows);
      setSelectedId((current) =>
        current && planRows.some((p) => p.id === current) ? current : planRows[0]?.id || null,
      );
      return planRows;
    } catch (err) {
      setError(errorText(err, "Diet plans could not be loaded."));
      return [];
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    let active = true;
    Promise.all([fetchAll("members/"), fetchAll("diet-plans/")])
      .then(([memberRows, planRows]) => {
        if (!active) return;
        setMembers(memberRows);
        setPlans(planRows);
        setSelectedId(planRows[0]?.id || null);
      })
      .catch((err) => active && setError(errorText(err, "Diet plans could not be loaded.")))
      .finally(() => active && setLoading(false));
    return () => {
      active = false;
    };
  }, []);

  const openManualCreate = () => {
    setEditingPlanId(null);
    const chosenMember = memberId || (members[0]?.id ? String(members[0].id) : "");
    const memberObj = members.find((m) => String(m.id) === chosenMember);
    setPlanMemberId(chosenMember);
    setPlanName("");
    setPlanGoal(memberObj?.goal || "general_fitness");
    setCaloriesTarget("2200");
    setPlanDescription("");
    setMealRows([emptyMeal()]);
    setBuilderError("");
    setBuilderOpen(true);
  };

  const openEditPlan = (plan) => {
    setEditingPlanId(plan.id);
    setPlanMemberId(String(plan.member || ""));
    setPlanName(plan.name || "");
    setPlanGoal(plan.goal || "general_fitness");
    setCaloriesTarget(String(plan.calories_target ?? 2200));
    setPlanDescription(plan.description || "");
    const mapped = (plan.meals || []).map((m) => ({
      meal_type: m.meal_type || "breakfast",
      food: m.food || "",
      quantity: m.quantity || "1 serving",
      notes: m.notes || "",
    }));
    setMealRows(mapped.length ? mapped : [emptyMeal()]);
    setBuilderError("");
    setBuilderOpen(true);
  };

  const generate = async (openEditorAfter = false) => {
    if (!memberId) {
      setError("Choose a member first.");
      return;
    }
    setGenerating(true);
    setError("");
    setMessage("");
    try {
      const { data } = await api.post(`members/${memberId}/generate-diet/`, { mode: engine });
      setMessage(
        `${data.plan_name} created for ${data.member} (${
          data.source === "ollama" ? "Ollama AI" : "built-in rules"
        }). You can edit any meal below.`,
      );
      const planRows = await load();
      const createdId = data.diet_plan_id || planRows[0]?.id || null;
      setSelectedId(createdId);
      if (openEditorAfter) {
        const createdPlan = data.plan || planRows.find((p) => p.id === createdId);
        if (createdPlan) openEditPlan(createdPlan);
      }
    } catch (err) {
      setError(errorText(err, "Diet generation failed. The member needs age, height, weight, and a goal."));
    } finally {
      setGenerating(false);
    }
  };

  const updateMealRow = (index, field, value) => {
    setMealRows((prev) => prev.map((row, idx) => (idx === index ? { ...row, [field]: value } : row)));
  };

  const saveBuilder = async (event) => {
    event.preventDefault();
    setBuilderError("");
    if (!planMemberId) {
      setBuilderError("Please select a member.");
      return;
    }
    if (!planName.trim()) {
      setBuilderError("Diet plan name is required.");
      return;
    }
    const cleanMeals = mealRows
      .filter((m) => m.food.trim())
      .map((m) => ({
        meal_type: m.meal_type || "breakfast",
        food: m.food.trim(),
        quantity: m.quantity.trim() || "1 serving",
        notes: m.notes.trim(),
      }));
    if (!cleanMeals.length) {
      setBuilderError("Add at least one meal with a food item.");
      return;
    }

    setSavingBuilder(true);
    try {
      const payload = {
        member: Number(planMemberId),
        name: planName.trim(),
        goal: planGoal,
        calories_target: Math.max(800, Number(caloriesTarget) || 2200),
        description: planDescription.trim(),
        meals: cleanMeals,
      };
      let saved;
      if (editingPlanId) {
        const { data } = await api.patch(`diet-plans/${editingPlanId}/`, payload);
        saved = data;
        setMessage(`Updated diet plan "${saved.name}".`);
      } else {
        const { data } = await api.post("diet-plans/", payload);
        saved = data;
        setMessage(`Created manual diet plan "${saved.name}".`);
      }
      setBuilderOpen(false);
      await load();
      if (saved?.id) setSelectedId(saved.id);
    } catch (err) {
      setBuilderError(errorText(err, "Could not save diet plan."));
    } finally {
      setSavingBuilder(false);
    }
  };

  const deletePlan = async (plan) => {
    if (!window.confirm(`Delete diet plan "${plan.name}"?`)) return;
    setError("");
    setMessage("");
    try {
      await api.delete(`diet-plans/${plan.id}/`);
      setMessage(`Deleted "${plan.name}".`);
      await load();
    } catch (err) {
      setError(errorText(err, "Could not delete diet plan."));
    }
  };

  const selected = plans.find((plan) => plan.id === selectedId) || plans[0];

  const saveAsTemplate = async (plan) => {
    setError("");
    setMessage("");
    try {
      await api.post("diet-templates/", {
        name: `${plan.name} Template`,
        goal: plan.goal || "general_fitness",
        calories_target: plan.calories_target || 2200,
        description: plan.description || "",
        meals: (plan.meals || []).map((meal) => ({
          meal_type: meal.meal_type || "breakfast",
          food: meal.food,
          quantity: meal.quantity || "1 serving",
          notes: meal.notes || "",
        })),
      });
      setMessage(`Saved "${plan.name}" as a reusable diet template.`);
      setTemplateRefreshKey((k) => k + 1);
    } catch (err) {
      setError(errorText(err, "Could not save diet template."));
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Nutrition & AI"
        title="Diet designer"
        description="Generate AI/rule-based nutrition plans (and edit any meal) or craft custom meal charts manually."
        actions={
          <Button variant="coral" onClick={openManualCreate}>
            <FiPlus size={15} /> Create Manual Diet
          </Button>
        }
      />

      {/* Shared Member Selector + AI vs Manual Dual Cards */}
      <div className="rounded-3xl border border-[#e6ece8] bg-white p-5 shadow-sm space-y-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <SelectField
            label="Target Member"
            className="sm:w-80"
            value={memberId}
            onChange={(event) => setMemberId(event.target.value)}
          >
            <option value="">Choose a member…</option>
            {members.map((member) => (
              <option key={member.id} value={member.id}>
                {member.username || `Member #${member.id}`}
                {member.diet_preference ? ` · ${titleCase(member.diet_preference)}` : ""}
              </option>
            ))}
          </SelectField>
        </div>

        <div className="grid gap-4 lg:grid-cols-2">
          {/* Section 1: AI Diet Generator */}
          <div className="rounded-2xl border border-[#bde2dc] bg-gradient-to-br from-[#e3f4f1]/75 to-[#fbf7f2] p-4 space-y-3">
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-wider text-[#1d6e64]">
                  AI / Smart Calorie &amp; Meal Generator
                </p>
                <p className="mt-0.5 text-xs text-[#4c5e5a]">
                  Calculates daily calories &amp; meals from member metrics and diet preference. Click Edit anytime to adjust meals.
                </p>
              </div>
              <FiZap size={18} className="shrink-0 text-[#2a9d8f]" />
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={engine}
                onChange={(e) => setEngine(e.target.value)}
                className="h-9 rounded-full border border-[#dce6e2] bg-white px-3 text-xs font-semibold text-[#162623] outline-none"
              >
                <option value="auto">Auto (Ollama AI / Rules)</option>
                <option value="rule_based">Instant Rules</option>
              </select>
              <Button size="sm" onClick={() => generate(false)} loading={generating}>
                <FiZap size={13} /> Generate AI Diet
              </Button>
              <Button size="sm" variant="secondary" onClick={() => generate(true)} disabled={generating}>
                <FiEdit2 size={13} /> Generate &amp; Edit
              </Button>
            </div>
          </div>

          {/* Section 2: Manual Diet Designer */}
          <div className="rounded-2xl border border-[#f8cbbe] bg-gradient-to-br from-[#fdece6]/75 to-[#fbf7f2] p-4 space-y-3">
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-wider text-[#c8563a]">
                  Manual Diet Builder
                </p>
                <p className="mt-0.5 text-xs text-[#4c5e5a]">
                  Build a tailored nutrition plan from scratch — set exact calorie goal, meals, portions &amp; timing notes.
                </p>
              </div>
              <FiPlus size={18} className="shrink-0 text-[#f28466]" />
            </div>
            <div>
              <Button size="sm" variant="coral" onClick={openManualCreate}>
                <FiPlus size={13} /> Add Manual Diet Plan
              </Button>
            </div>
          </div>
        </div>
      </div>

      <Alert variant="success">{message}</Alert>
      <Alert>{error}</Alert>

      <TemplatesPanel
        kind="diet"
        members={members}
        selectedMemberId={memberId}
        refreshKey={templateRefreshKey}
        onApplied={load}
      />

      <div className="grid gap-5 lg:grid-cols-[1.05fr_0.95fr]">
        <div className="overflow-hidden rounded-3xl border border-[#e6ece8] bg-white shadow-sm">
          <Table
            loading={loading}
            rows={plans}
            empty="No diet plans yet."
            columns={[
              {
                key: "name",
                label: "Plan",
                render: (row) => (
                  <button
                    className={`text-left font-semibold ${
                      row.id === selected?.id ? "text-[#2a9d8f]" : "text-[#162623]"
                    }`}
                    onClick={() => setSelectedId(row.id)}
                  >
                    {row.name}
                  </button>
                ),
              },
              { key: "member_name", label: "Member" },
              {
                key: "calories_target",
                label: "Calories",
                render: (row) => (row.calories_target ? `${row.calories_target} kcal` : "—"),
              },
            ]}
          />
        </div>

        <div className="rounded-3xl border border-[#e6ece8] bg-white p-5 shadow-sm">
          {selected ? (
            <>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h2 className="font-display text-lg font-bold text-[#162623]">{selected.name}</h2>
                  <p className="mt-1 text-sm text-[#5e716d]">
                    {selected.member_name} · {formatDate(selected.created_at)}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <Button size="sm" onClick={() => openEditPlan(selected)}>
                    <FiEdit2 size={12} /> Edit Plan
                  </Button>
                  <Button variant="secondary" size="sm" onClick={() => saveAsTemplate(selected)}>
                    <FiBookmark size={12} /> Save Template
                  </Button>
                  <Button variant="danger" size="sm" onClick={() => deletePlan(selected)}>
                    <FiTrash2 size={12} /> Delete
                  </Button>
                </div>
              </div>
              <div className="mt-3 flex flex-wrap items-center gap-2">
                {selected.goal && <Badge variant="amber">{titleCase(selected.goal)}</Badge>}
                {selected.calories_target && (
                  <Badge variant="coral">{selected.calories_target} kcal / day</Badge>
                )}
              </div>
              {selected.description && (
                <p className="mt-3 text-sm leading-6 text-[#3f524e]">{selected.description}</p>
              )}
              <ul className="mt-4 space-y-2">
                {(selected.meals || []).map((meal) => (
                  <li
                    key={meal.id}
                    className="rounded-2xl border border-[#eff4f1] bg-[#fbf9f6] px-3.5 py-2.5"
                  >
                    <p className="text-[11px] font-bold uppercase tracking-wider text-[#2a9d8f]">
                      {titleCase(meal.meal_type)}
                    </p>
                    <p className="text-sm font-semibold text-[#162623]">{meal.food}</p>
                    <p className="text-xs text-[#5e716d]">
                      {meal.quantity}
                      {meal.notes ? ` · ${meal.notes}` : ""}
                    </p>
                  </li>
                ))}
              </ul>
            </>
          ) : (
            <p className="text-sm text-[#7a8b87]">Select a diet plan to view or edit its meals.</p>
          )}
        </div>
      </div>

      {/* Manual Create / Edit Diet Plan Modal */}
      {builderOpen && (
        <Modal
          title={editingPlanId ? "Edit diet plan" : "Create manual diet plan"}
          eyebrow={editingPlanId ? "Customize AI or Manual Diet" : "Manual Nutrition Designer"}
          onClose={() => setBuilderOpen(false)}
          size="lg"
        >
          <form onSubmit={saveBuilder} className="space-y-4">
            <Alert>{builderError}</Alert>
            <div className="grid gap-4 sm:grid-cols-2">
              <SelectField
                label="Member"
                value={planMemberId}
                onChange={(e) => setPlanMemberId(e.target.value)}
                required
              >
                <option value="">Select member…</option>
                {members.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.username || `Member #${m.id}`}
                  </option>
                ))}
              </SelectField>
              <Field
                label="Diet Plan Name"
                value={planName}
                onChange={(e) => setPlanName(e.target.value)}
                placeholder="e.g. Lean Cut 2100 kcal"
                required
              />
              <SelectField
                label="Goal"
                value={planGoal}
                onChange={(e) => setPlanGoal(e.target.value)}
              >
                {GOAL_OPTIONS.map((g) => (
                  <option key={g.value} value={g.value}>
                    {g.label}
                  </option>
                ))}
              </SelectField>
              <Field
                label="Calories Target (kcal)"
                type="number"
                min="800"
                max="8000"
                value={caloriesTarget}
                onChange={(e) => setCaloriesTarget(e.target.value)}
                required
              />
            </div>

            <Field
              as="textarea"
              label="Nutrition Guidance / Description"
              value={planDescription}
              onChange={(e) => setPlanDescription(e.target.value)}
              placeholder="Hydration target, macro split notes, supplement timing…"
            />

            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <p className="text-sm font-bold text-[#162623]">Meals ({mealRows.length})</p>
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  onClick={() => setMealRows((prev) => [...prev, emptyMeal()])}
                >
                  <FiPlus size={13} /> Add Meal
                </Button>
              </div>

              <div className="space-y-3">
                {mealRows.map((row, idx) => (
                  <div
                    key={idx}
                    className="rounded-2xl border border-[#dce6e2] bg-[#fbf9f6] p-3.5 space-y-3"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-[#c8563a]">Meal #{idx + 1}</span>
                      {mealRows.length > 1 && (
                        <button
                          type="button"
                          onClick={() => setMealRows((prev) => prev.filter((_, i) => i !== idx))}
                          className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-semibold text-rose-600 hover:bg-rose-50"
                        >
                          <FiTrash2 size={12} /> Remove
                        </button>
                      )}
                    </div>

                    <div className="grid gap-3 sm:grid-cols-2">
                      <SelectField
                        label="Meal Slot"
                        value={row.meal_type}
                        onChange={(e) => updateMealRow(idx, "meal_type", e.target.value)}
                      >
                        {MEAL_TYPE_OPTIONS.map((opt) => (
                          <option key={opt.value} value={opt.value}>
                            {opt.label}
                          </option>
                        ))}
                      </SelectField>
                      <Field
                        label="Food Items"
                        value={row.food}
                        onChange={(e) => updateMealRow(idx, "food", e.target.value)}
                        placeholder="e.g. Oats with Whey & Almonds"
                        required
                      />
                    </div>

                    <div className="grid gap-3 sm:grid-cols-2">
                      <Field
                        label="Portion / Quantity"
                        value={row.quantity}
                        onChange={(e) => updateMealRow(idx, "quantity", e.target.value)}
                        placeholder="e.g. 1 bowl (350g)"
                      />
                      <Field
                        label="Prep / Timing Notes"
                        value={row.notes}
                        onChange={(e) => updateMealRow(idx, "notes", e.target.value)}
                        placeholder="e.g. 30 min before workout"
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="flex justify-end gap-3 border-t border-[#eff4f1] pt-4">
              <Button type="button" variant="secondary" onClick={() => setBuilderOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" variant="coral" loading={savingBuilder}>
                <FiSave size={14} /> {editingPlanId ? "Save Changes" : "Save Manual Diet"}
              </Button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
}

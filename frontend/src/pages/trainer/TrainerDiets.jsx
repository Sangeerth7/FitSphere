import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { FiBookmark, FiZap } from "react-icons/fi";
import PageHeader from "../../components/ui/PageHeader";
import Button from "../../components/ui/Button";
import Alert from "../../components/ui/Alert";
import Badge from "../../components/ui/Badge";
import { SelectField } from "../../components/ui/Field";
import Table from "../../components/Table";
import TemplatesPanel from "../../components/TemplatesPanel";
import api from "../../services/api";
import { fetchAll } from "../../services/lists";
import { errorText, formatDate, titleCase } from "../../utils/response";

export default function TrainerDiets() {
  const [params] = useSearchParams();
  const [members, setMembers] = useState([]);
  const [plans, setPlans] = useState([]);
  const [memberId, setMemberId] = useState(params.get("member") || "");
  const [selectedId, setSelectedId] = useState(null);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [templateRefreshKey, setTemplateRefreshKey] = useState(0);

  const load = async () => {
    const [memberRows, planRows] = await Promise.all([fetchAll("members/"), fetchAll("diet-plans/")]);
    setMembers(memberRows);
    setPlans(planRows);
    return planRows;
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

  const generate = async () => {
    if (!memberId) {
      setError("Choose a member first.");
      return;
    }
    setGenerating(true);
    setError("");
    setMessage("");
    try {
      const { data } = await api.post(`members/${memberId}/generate-diet/`);
      setMessage(`${data.plan_name} created for ${data.member} (${data.source === "ollama" ? "Ollama" : "built-in rules"}).`);
      const planRows = await load();
      setSelectedId(data.diet_plan_id || planRows[0]?.id || null);
    } catch (err) {
      setError(errorText(err, "Diet generation failed. The member needs age, height, weight, and a goal."));
    } finally {
      setGenerating(false);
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
        title="Diet plans"
        description="Generate a meal plan from the member’s goal, body metrics, and diet preference."
      />
      <div className="rounded-3xl border border-[#e6ece8] bg-white p-5 shadow-sm">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
          <SelectField label="Member" className="sm:w-72" value={memberId} onChange={(event) => setMemberId(event.target.value)}>
            <option value="">Choose a member…</option>
            {members.map((member) => (
              <option key={member.id} value={member.id}>
                {member.username || `Member #${member.id}`}{member.diet_preference ? ` · ${titleCase(member.diet_preference)}` : ""}
              </option>
            ))}
          </SelectField>
          <Button onClick={generate} loading={generating}>
            <FiZap size={14} /> Generate diet
          </Button>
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
      <div className="grid gap-5 lg:grid-cols-[1.1fr_0.9fr]">
        <div className="overflow-hidden rounded-3xl border border-[#e6ece8] bg-white shadow-sm">
          <Table
            loading={loading}
            rows={plans}
            empty="No diet plans yet."
            columns={[
              { key: "name", label: "Plan", render: (row) => <button className="text-left font-semibold text-[#162623]" onClick={() => setSelectedId(row.id)}>{row.name}</button> },
              { key: "member_name", label: "Member" },
              { key: "calories_target", label: "Calories", render: (row) => row.calories_target ? `${row.calories_target} kcal` : "—" },
            ]}
          />
        </div>
        <div className="rounded-3xl border border-[#e6ece8] bg-white p-5 shadow-sm">
          {selected ? (
            <>
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h2 className="font-display text-lg font-bold text-[#162623]">{selected.name}</h2>
                  <p className="mt-1 text-sm text-[#5e716d]">{selected.member_name} · {formatDate(selected.created_at)}</p>
                </div>
                <div className="flex items-center gap-2">
                  <Button variant="secondary" size="sm" onClick={() => saveAsTemplate(selected)}>
                    <FiBookmark size={12} /> Save Template
                  </Button>
                  <Badge variant="amber">{titleCase(selected.goal)}</Badge>
                </div>
              </div>
              {selected.description && <p className="mt-3 text-sm leading-6 text-[#3f524e]">{selected.description}</p>}
              <ul className="mt-4 space-y-2">
                {(selected.meals || []).map((meal) => (
                  <li key={meal.id} className="rounded-xl border border-[#eff4f1] bg-[#fbf9f6] px-3 py-2.5">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-[#2a9d8f]">{titleCase(meal.meal_type)}</p>
                    <p className="text-sm font-semibold text-[#162623]">{meal.food}</p>
                    <p className="text-xs text-[#5e716d]">{meal.quantity}{meal.notes ? ` · ${meal.notes}` : ""}</p>
                  </li>
                ))}
              </ul>
            </>
          ) : (
            <p className="text-sm text-[#7a8b87]">Select a diet plan to see its meals.</p>
          )}
        </div>
      </div>
    </div>
  );
}

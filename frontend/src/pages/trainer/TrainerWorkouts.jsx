import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { FiActivity, FiBookmark } from "react-icons/fi";
import PageHeader from "../../components/ui/PageHeader";
import Button from "../../components/ui/Button";
import Alert from "../../components/ui/Alert";
import Badge from "../../components/ui/Badge";
import { SelectField } from "../../components/ui/Field";
import Table from "../../components/Table";
import TemplatesPanel from "../../components/TemplatesPanel";
import api from "../../services/api";
import { fetchAll } from "../../services/lists";
import { errorText, formatDate } from "../../utils/response";

export default function TrainerWorkouts() {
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
    setLoading(true);
    setError("");
    try {
      const [memberRows, planRows] = await Promise.all([fetchAll("members/"), fetchAll("workouts/")]);
      setMembers(memberRows);
      setPlans(planRows);
      setSelectedId((current) => current || planRows[0]?.id || null);
    } catch (err) {
      setError(errorText(err, "Workout plans could not be loaded."));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    let active = true;
    Promise.all([fetchAll("members/"), fetchAll("workouts/")])
      .then(([memberRows, planRows]) => {
        if (!active) return;
        setMembers(memberRows);
        setPlans(planRows);
        setSelectedId(planRows[0]?.id || null);
      })
      .catch((err) => active && setError(errorText(err, "Workout plans could not be loaded.")))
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
      const { data } = await api.post(`members/${memberId}/generate-workout/`);
      setMessage(`${data.plan_name} created with ${data.exercise_count} exercises (${data.source === "ollama" ? "Ollama" : "built-in rules"}).`);
      await load();
      setSelectedId(data.workout_plan_id);
    } catch (err) {
      setError(errorText(err, "Workout generation failed. Check the member profile has age, height, weight, gender, and a supported goal."));
    } finally {
      setGenerating(false);
    }
  };

  const selected = plans.find((plan) => plan.id === selectedId) || plans[0];

  const saveAsTemplate = async (plan) => {
    setError("");
    setMessage("");
    try {
      await api.post("workout-templates/", {
        title: `${plan.title} Template`,
        goal: "general_fitness",
        fitness_level: "intermediate",
        description: plan.description || "",
        exercises: (plan.exercises || []).map((ex) => ({
          name: ex.name,
          sets: ex.sets || 3,
          reps: ex.reps || 10,
          rest_seconds: ex.rest_seconds || 60,
          notes: ex.notes || "",
        })),
      });
      setMessage(`Saved "${plan.title}" as a reusable workout template.`);
      setTemplateRefreshKey((k) => k + 1);
    } catch (err) {
      setError(errorText(err, "Could not save workout template."));
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Fitness & AI"
        title="Workout plans"
        description="Generate a weekly plan from the member profile. New plans are saved under your trainer account."
      />
      <div className="rounded-2xl border border-[#e8ede9] bg-white p-5 shadow-sm">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
          <SelectField label="Member" className="sm:w-72" value={memberId} onChange={(event) => setMemberId(event.target.value)}>
            <option value="">Choose a member…</option>
            {members.map((member) => (
              <option key={member.id} value={member.id}>
                {member.username || `Member #${member.id}`}{member.goal ? ` · ${member.goal}` : ""}
              </option>
            ))}
          </SelectField>
          <Button onClick={generate} loading={generating}>
            <FiActivity size={14} /> Generate workout
          </Button>
        </div>
      </div>
      <Alert variant="success">{message}</Alert>
      <Alert>{error}</Alert>
      <TemplatesPanel
        kind="workout"
        members={members}
        selectedMemberId={memberId}
        refreshKey={templateRefreshKey}
        onApplied={load}
      />
      <div className="grid gap-5 lg:grid-cols-[1.1fr_0.9fr]">
        <div className="overflow-hidden rounded-2xl border border-[#e8ede9] bg-white shadow-sm">
          <Table
            loading={loading}
            rows={plans}
            empty="You have not created a workout plan yet."
            columns={[
              { key: "title", label: "Plan", render: (row) => <button className="text-left font-semibold text-[#1a2e1f]" onClick={() => setSelectedId(row.id)}>{row.title}</button> },
              { key: "member_name", label: "Member" },
              { key: "created_at", label: "Created", render: (row) => formatDate(row.created_at) },
            ]}
          />
        </div>
        <div className="rounded-2xl border border-[#e8ede9] bg-white p-5 shadow-sm">
          {selected ? (
            <>
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h2 className="font-display text-lg font-bold text-[#1a2e1f]">{selected.title}</h2>
                  <p className="mt-1 text-sm text-[#6b7f72]">{selected.member_name} · {formatDate(selected.created_at)}</p>
                </div>
                <div className="flex items-center gap-2">
                  <Button variant="secondary" size="sm" onClick={() => saveAsTemplate(selected)}>
                    <FiBookmark size={12} /> Save Template
                  </Button>
                  <Badge variant="green">{selected.exercises?.length || 0} exercises</Badge>
                </div>
              </div>
              <p className="mt-3 text-sm leading-6 text-[#4a5c4f]">{selected.description}</p>
              <ul className="mt-4 space-y-2">
                {(selected.exercises || []).map((exercise) => (
                  <li key={exercise.id} className="rounded-xl border border-[#f0f5f1] bg-[#f7faf7] px-3 py-2.5">
                    <p className="text-sm font-semibold text-[#1a2e1f]">{exercise.name}</p>
                    <p className="text-xs text-[#6b7f72]">{exercise.sets} sets · {exercise.reps} reps · {exercise.rest_seconds}s rest</p>
                    {exercise.notes && <p className="mt-1 text-xs text-[#8fa898]">{exercise.notes}</p>}
                  </li>
                ))}
              </ul>
            </>
          ) : (
            <p className="text-sm text-[#8fa898]">Select a plan to see its exercises.</p>
          )}
        </div>
      </div>
    </div>
  );
}

import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import {
  FiActivity,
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
import { errorText, formatDate } from "../../utils/response";

const DAY_LABELS = [
  "Day 1 (Monday - Chest & Triceps)",
  "Day 2 (Tuesday - Back & Biceps)",
  "Day 3 (Wednesday - Legs & Core)",
  "Day 4 (Thursday - Shoulders)",
  "Day 5 (Friday - Upper Body)",
  "Day 6 (Saturday - Conditioning)",
];

function emptyExercise() {
  return {
    dayTag: DAY_LABELS[0],
    name: "",
    sets: "3",
    reps: "12",
    rest_seconds: "60",
    notes: "",
  };
}

function parseExerciseForEditor(ex) {
  const rawNotes = String(ex.notes || "");
  const match = rawNotes.match(/^(Day\s+\d+\s*\([^)]+\)):\s*(.*)$/i);
  if (match) {
    return {
      dayTag: match[1],
      name: ex.name || "",
      sets: String(ex.sets ?? 3),
      reps: String(ex.reps ?? 12),
      rest_seconds: String(ex.rest_seconds ?? 60),
      notes: match[2] || "",
    };
  }
  return {
    dayTag: DAY_LABELS[0],
    name: ex.name || "",
    sets: String(ex.sets ?? 3),
    reps: String(ex.reps ?? 12),
    rest_seconds: String(ex.rest_seconds ?? 60),
    notes: rawNotes,
  };
}

export default function TrainerWorkouts() {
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

  // Manual Create / Edit Builder Modal state
  const [builderOpen, setBuilderOpen] = useState(false);
  const [editingPlanId, setEditingPlanId] = useState(null);
  const [planMemberId, setPlanMemberId] = useState("");
  const [planTitle, setPlanTitle] = useState("");
  const [planDescription, setPlanDescription] = useState("");
  const [exerciseRows, setExerciseRows] = useState([emptyExercise()]);
  const [savingBuilder, setSavingBuilder] = useState(false);
  const [builderError, setBuilderError] = useState("");

  const load = async () => {
    setLoading(true);
    setError("");
    try {
      const [memberRows, planRows] = await Promise.all([fetchAll("members/"), fetchAll("workouts/")]);
      setMembers(memberRows);
      setPlans(planRows);
      setSelectedId((current) =>
        current && planRows.some((p) => p.id === current) ? current : planRows[0]?.id || null,
      );
      return planRows;
    } catch (err) {
      setError(errorText(err, "Workout plans could not be loaded."));
      return [];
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

  const openManualCreate = () => {
    setEditingPlanId(null);
    setPlanMemberId(memberId || (members[0]?.id ? String(members[0].id) : ""));
    setPlanTitle("");
    setPlanDescription("");
    setExerciseRows([emptyExercise()]);
    setBuilderError("");
    setBuilderOpen(true);
  };

  const openEditPlan = (plan) => {
    setEditingPlanId(plan.id);
    setPlanMemberId(String(plan.member || ""));
    setPlanTitle(plan.title || "");
    setPlanDescription(plan.description || "");
    const mapped = (plan.exercises || []).map(parseExerciseForEditor);
    setExerciseRows(mapped.length ? mapped : [emptyExercise()]);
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
      const { data } = await api.post(`members/${memberId}/generate-workout/`, { mode: engine });
      setMessage(
        `${data.plan_name} created with ${data.exercise_count} exercises (${
          data.source === "ollama" ? "Ollama AI" : "built-in rules"
        }). You can edit any exercise below.`,
      );
      const rows = await load();
      const createdId = data.workout_plan_id;
      setSelectedId(createdId);
      if (openEditorAfter) {
        const createdPlan = data.plan || rows.find((p) => p.id === createdId);
        if (createdPlan) openEditPlan(createdPlan);
      }
    } catch (err) {
      setError(
        errorText(
          err,
          "Workout generation failed. Check that the member profile has age, height, weight, gender, and a supported goal.",
        ),
      );
    } finally {
      setGenerating(false);
    }
  };

  const updateExerciseRow = (index, field, value) => {
    setExerciseRows((prev) => prev.map((row, idx) => (idx === index ? { ...row, [field]: value } : row)));
  };

  const saveBuilder = async (event) => {
    event.preventDefault();
    setBuilderError("");
    if (!planMemberId) {
      setBuilderError("Please select a member.");
      return;
    }
    if (!planTitle.trim() || !planDescription.trim()) {
      setBuilderError("Plan title and description are required.");
      return;
    }
    const cleanExercises = exerciseRows
      .filter((r) => r.name.trim())
      .map((r) => {
        const cue = r.notes.trim() || "Controlled form.";
        return {
          name: r.name.trim(),
          sets: Math.max(1, Number(r.sets) || 3),
          reps: Math.max(1, Number(r.reps) || 10),
          rest_seconds: Math.max(10, Number(r.rest_seconds) || 60),
          notes: r.dayTag ? `${r.dayTag}: ${cue}` : cue,
        };
      });
    if (!cleanExercises.length) {
      setBuilderError("Add at least one exercise with a name.");
      return;
    }

    setSavingBuilder(true);
    try {
      const payload = {
        member: Number(planMemberId),
        title: planTitle.trim(),
        description: planDescription.trim(),
        exercises: cleanExercises,
      };
      let saved;
      if (editingPlanId) {
        const { data } = await api.patch(`workouts/${editingPlanId}/`, payload);
        saved = data;
        setMessage(`Updated workout plan "${saved.title}".`);
      } else {
        const { data } = await api.post("workouts/", payload);
        saved = data;
        setMessage(`Created manual workout plan "${saved.title}".`);
      }
      setBuilderOpen(false);
      await load();
      if (saved?.id) setSelectedId(saved.id);
    } catch (err) {
      setBuilderError(errorText(err, "Could not save workout plan."));
    } finally {
      setSavingBuilder(false);
    }
  };

  const deletePlan = async (plan) => {
    if (!window.confirm(`Delete workout plan "${plan.title}"?`)) return;
    setError("");
    setMessage("");
    try {
      await api.delete(`workouts/${plan.id}/`);
      setMessage(`Deleted "${plan.title}".`);
      await load();
    } catch (err) {
      setError(errorText(err, "Could not delete workout plan."));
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
        eyebrow="Coaching & Splits"
        title="Workout designer"
        description="Generate AI/rule-based workouts (and edit any exercise) or build custom plans manually from scratch."
        actions={
          <Button variant="coral" onClick={openManualCreate}>
            <FiPlus size={15} /> Create Manual Workout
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
                {member.goal ? ` · ${member.goal}` : ""}
              </option>
            ))}
          </SelectField>
        </div>

        <div className="grid gap-4 lg:grid-cols-2">
          {/* Section 1: AI Workout Generator (Editable) */}
          <div className="rounded-2xl border border-[#bde2dc] bg-gradient-to-br from-[#e3f4f1]/75 to-[#fbf7f2] p-4 space-y-3">
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-wider text-[#1d6e64]">
                  AI / Smart Split Generator
                </p>
                <p className="mt-0.5 text-xs text-[#4c5e5a]">
                  Auto-builds a 6-day routine from member goals &amp; BMI. Click any generated plan to customize exercises.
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
                <FiActivity size={13} /> Generate AI Plan
              </Button>
              <Button size="sm" variant="secondary" onClick={() => generate(true)} disabled={generating}>
                <FiEdit2 size={13} /> Generate &amp; Edit
              </Button>
            </div>
          </div>

          {/* Section 2: Manual Workout Designer */}
          <div className="rounded-2xl border border-[#f8cbbe] bg-gradient-to-br from-[#fdece6]/75 to-[#fbf7f2] p-4 space-y-3">
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-wider text-[#c8563a]">
                  Manual Workout Builder
                </p>
                <p className="mt-0.5 text-xs text-[#4c5e5a]">
                  Design a completely custom plan day-by-day — pick your own exercises, sets, reps, rest times &amp; cues.
                </p>
              </div>
              <FiPlus size={18} className="shrink-0 text-[#f28466]" />
            </div>
            <div>
              <Button size="sm" variant="coral" onClick={openManualCreate}>
                <FiPlus size={13} /> Add Manual Workout Plan
              </Button>
            </div>
          </div>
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

      <div className="grid gap-5 lg:grid-cols-[1.05fr_0.95fr]">
        <div className="overflow-hidden rounded-3xl border border-[#e6ece8] bg-white shadow-sm">
          <Table
            loading={loading}
            rows={plans}
            empty="You have not created a workout plan yet."
            columns={[
              {
                key: "title",
                label: "Plan",
                render: (row) => (
                  <button
                    className={`text-left font-semibold ${
                      row.id === selected?.id ? "text-[#2a9d8f]" : "text-[#162623]"
                    }`}
                    onClick={() => setSelectedId(row.id)}
                  >
                    {row.title}
                  </button>
                ),
              },
              { key: "member_name", label: "Member" },
              { key: "created_at", label: "Created", render: (row) => formatDate(row.created_at) },
            ]}
          />
        </div>

        <div className="rounded-3xl border border-[#e6ece8] bg-white p-5 shadow-sm">
          {selected ? (
            <>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h2 className="font-display text-lg font-bold text-[#162623]">{selected.title}</h2>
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
              <div className="mt-3 flex items-center gap-2">
                <Badge variant="green">{selected.exercises?.length || 0} exercises</Badge>
              </div>
              <p className="mt-3 text-sm leading-6 text-[#3f524e]">{selected.description}</p>
              <ul className="mt-4 space-y-2">
                {(selected.exercises || []).map((exercise) => (
                  <li
                    key={exercise.id}
                    className="rounded-2xl border border-[#eff4f1] bg-[#fbf9f6] px-3.5 py-2.5"
                  >
                    <p className="text-sm font-semibold text-[#162623]">{exercise.name}</p>
                    <p className="text-xs text-[#5e716d]">
                      {exercise.sets} sets · {exercise.reps} reps · {exercise.rest_seconds}s rest
                    </p>
                    {exercise.notes && <p className="mt-1 text-xs text-[#7a8b87]">{exercise.notes}</p>}
                  </li>
                ))}
              </ul>
            </>
          ) : (
            <p className="text-sm text-[#7a8b87]">Select a plan to view or edit its exercises.</p>
          )}
        </div>
      </div>

      {/* Manual Create / Edit Workout Plan Modal */}
      {builderOpen && (
        <Modal
          title={editingPlanId ? "Edit workout plan" : "Create manual workout plan"}
          eyebrow={editingPlanId ? "Customize AI or Manual Plan" : "Manual Workout Designer"}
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
                label="Plan Title"
                value={planTitle}
                onChange={(e) => setPlanTitle(e.target.value)}
                placeholder="e.g. 4-Day Strength & Hypertrophy"
                required
              />
            </div>

            <Field
              as="textarea"
              label="Plan Description"
              value={planDescription}
              onChange={(e) => setPlanDescription(e.target.value)}
              placeholder="Goals, weekly frequency, warm-up instructions…"
              required
            />

            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <p className="text-sm font-bold text-[#162623]">
                  Exercises ({exerciseRows.length})
                </p>
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  onClick={() => setExerciseRows((prev) => [...prev, emptyExercise()])}
                >
                  <FiPlus size={13} /> Add Exercise
                </Button>
              </div>

              <div className="space-y-3">
                {exerciseRows.map((row, idx) => (
                  <div
                    key={idx}
                    className="rounded-2xl border border-[#dce6e2] bg-[#fbf9f6] p-3.5 space-y-3"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-[#1d6e64]">
                        Exercise #{idx + 1}
                      </span>
                      {exerciseRows.length > 1 && (
                        <button
                          type="button"
                          onClick={() =>
                            setExerciseRows((prev) => prev.filter((_, i) => i !== idx))
                          }
                          className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-semibold text-rose-600 hover:bg-rose-50"
                        >
                          <FiTrash2 size={12} /> Remove
                        </button>
                      )}
                    </div>

                    <div className="grid gap-3 sm:grid-cols-2">
                      <Field
                        label="Exercise Name"
                        value={row.name}
                        onChange={(e) => updateExerciseRow(idx, "name", e.target.value)}
                        placeholder="e.g. Barbell Bench Press"
                        required
                      />
                      <SelectField
                        label="Day / Focus"
                        value={DAY_LABELS.includes(row.dayTag) ? row.dayTag : "custom"}
                        onChange={(e) => {
                          if (e.target.value !== "custom") {
                            updateExerciseRow(idx, "dayTag", e.target.value);
                          }
                        }}
                      >
                        {!DAY_LABELS.includes(row.dayTag) && row.dayTag && (
                          <option value="custom">{row.dayTag}</option>
                        )}
                        {DAY_LABELS.map((d) => (
                          <option key={d} value={d}>
                            {d}
                          </option>
                        ))}
                      </SelectField>
                    </div>

                    <div className="grid gap-3 sm:grid-cols-4">
                      <Field
                        label="Sets"
                        type="number"
                        min="1"
                        value={row.sets}
                        onChange={(e) => updateExerciseRow(idx, "sets", e.target.value)}
                      />
                      <Field
                        label="Reps"
                        type="number"
                        min="1"
                        value={row.reps}
                        onChange={(e) => updateExerciseRow(idx, "reps", e.target.value)}
                      />
                      <Field
                        label="Rest (sec)"
                        type="number"
                        min="10"
                        value={row.rest_seconds}
                        onChange={(e) => updateExerciseRow(idx, "rest_seconds", e.target.value)}
                      />
                      <Field
                        label="Form Cue / Notes"
                        value={row.notes}
                        onChange={(e) => updateExerciseRow(idx, "notes", e.target.value)}
                        placeholder="Controlled tempo"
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
              <Button type="submit" loading={savingBuilder}>
                <FiSave size={14} /> {editingPlanId ? "Save Changes" : "Save Manual Plan"}
              </Button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
}

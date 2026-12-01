import { useEffect, useState } from "react";
import { FiBookmark, FiCheckCircle, FiPlus, FiTrash2 } from "react-icons/fi";
import api from "../services/api";
import { fetchAll } from "../services/lists";
import { errorText, titleCase } from "../utils/response";

/**
 * Shared Workout & Diet Templates manager used across Admin and Trainer portals.
 */
export default function TemplatesPanel({
  kind = "workout",
  members = [],
  selectedMemberId = "",
  onApplied,
  refreshKey = 0,
  theme = "light",
}) {
  const isWorkout = kind === "workout";
  const endpoint = isWorkout ? "workout-templates/" : "diet-templates/";
  const dark = theme === "dark";

  const [templates, setTemplates] = useState([]);
  const [loadedMembers, setLoadedMembers] = useState([]);
  const [targetMember, setTargetMember] = useState(selectedMemberId || "");
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState(null);
  const [creating, setCreating] = useState(false);
  const [showCreate, setShowCreate] = useState(false);
  const [title, setTitle] = useState("");
  const [goal, setGoal] = useState("general_fitness");
  const [extra, setExtra] = useState(isWorkout ? "intermediate" : "2200");
  const [description, setDescription] = useState("");
  const [itemsText, setItemsText] = useState(
    isWorkout
      ? "Barbell Bench Press | 4 | 8 | 90 | Day 1 (Monday - Chest)\nIncline Dumbbell Press | 3 | 12 | 60 | Controlled tempo"
      : "breakfast | Oats & Whey | 1 bowl | High protein\nlunch | Grilled Chicken & Brown Rice | 1 plate | Balanced macros"
  );
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const effectiveMember = selectedMemberId || targetMember;
  const memberOptions = members.length > 0 ? members : loadedMembers;

  useEffect(() => {
    let active = true;
    const reqs = [fetchAll(endpoint)];
    if (members.length === 0 && !selectedMemberId) {
      reqs.push(fetchAll("members/"));
    }
    Promise.all(reqs)
      .then(([rows, memberRows]) => {
        if (!active) return;
        setTemplates(rows);
        if (Array.isArray(memberRows)) setLoadedMembers(memberRows);
      })
      .catch((err) => {
        if (active) setError(errorText(err, "Templates could not be loaded."));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [endpoint, refreshKey, members.length, selectedMemberId]);

  const reloadTemplates = async () => {
    try {
      const rows = await fetchAll(endpoint);
      setTemplates(rows);
    } catch (err) {
      setError(errorText(err, "Templates could not be refreshed."));
    }
  };

  const applyTemplate = async (tpl) => {
    if (!effectiveMember) {
      setError("Select a member before applying a template.");
      return;
    }
    setBusyId(tpl.id);
    setError("");
    setMessage("");
    try {
      await api.post(`${endpoint}${tpl.id}/apply/`, { member: Number(effectiveMember) });
      setMessage(`Applied "${isWorkout ? tpl.title : tpl.name}" to selected member.`);
      await onApplied?.();
    } catch (err) {
      setError(errorText(err, "Could not apply template."));
    } finally {
      setBusyId(null);
    }
  };

  const deleteTemplate = async (tplId) => {
    setBusyId(tplId);
    setError("");
    try {
      await api.delete(`${endpoint}${tplId}/`);
      setTemplates((prev) => prev.filter((item) => item.id !== tplId));
    } catch (err) {
      setError(errorText(err, "Could not delete template."));
    } finally {
      setBusyId(null);
    }
  };

  const createTemplate = async (event) => {
    event.preventDefault();
    if (!title.trim()) {
      setError("Template title is required.");
      return;
    }
    const parsedLines = itemsText
      .split("\n")
      .map((line) => line.trim())
      .filter(Boolean);

    if (parsedLines.length === 0) {
      setError(isWorkout ? "Add at least one exercise line." : "Add at least one meal line.");
      return;
    }

    setCreating(true);
    setError("");
    setMessage("");
    try {
      const payload = isWorkout
        ? {
            title: title.trim(),
            goal,
            fitness_level: extra || "intermediate",
            description: description.trim(),
            exercises: parsedLines.map((line) => {
              const [name, sets, reps, rest, notes] = line.split("|").map((s) => s.trim());
              return {
                name: name || "Exercise",
                sets: Number(sets) || 3,
                reps: Number(reps) || 10,
                rest_seconds: Number(rest) || 60,
                notes: notes || "",
              };
            }),
          }
        : {
            name: title.trim(),
            goal,
            calories_target: Number(extra) || 2200,
            description: description.trim(),
            meals: parsedLines.map((line) => {
              const [mealType, food, quantity, notes] = line.split("|").map((s) => s.trim());
              return {
                meal_type: mealType || "breakfast",
                food: food || "Balanced Meal",
                quantity: quantity || "1 serving",
                notes: notes || "",
              };
            }),
          };

      await api.post(endpoint, payload);
      setTitle("");
      setDescription("");
      setShowCreate(false);
      setMessage(`Created ${isWorkout ? "workout" : "diet"} template.`);
      await reloadTemplates();
    } catch (err) {
      setError(errorText(err, "Could not create template."));
    } finally {
      setCreating(false);
    }
  };

  const shellClass = dark
    ? "rounded-2xl border border-[#1e2a3a] bg-[#0d1520] p-5 text-[#f0f4f8]"
    : "rounded-2xl border border-[#e8ede9] bg-white p-5 shadow-sm text-[#1a2e1f]";
  const subTextClass = dark ? "text-xs text-[#4d6075]" : "text-xs text-[#6b7f72]";
  const inputClass = dark
    ? "w-full rounded-xl border border-[#1e2a3a] bg-[#0b0f14] px-3 py-2 text-sm text-[#f0f4f8] outline-none"
    : "w-full rounded-xl border border-[#d1ddd3] bg-white px-3 py-2 text-sm text-[#1a2e1f] outline-none";

  return (
    <div className={shellClass}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <FiBookmark className={dark ? "text-[#14b8a6]" : "text-[#3a7c59]"} size={17} />
          <div>
            <h3 className="font-display text-sm font-bold">
              {isWorkout ? "Workout Templates" : "Diet Templates"} ({templates.length})
            </h3>
            <p className={subTextClass}>
              Reuse proven templates across members in one click.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setShowCreate((open) => !open)}
          className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold transition ${
            dark
              ? "border border-[#1e2a3a] bg-[#0b0f14] text-[#c8d6e5] hover:border-[#14b8a6]"
              : "border border-[#d1ddd3] bg-[#f7faf7] text-[#2d6347] hover:bg-[#e8f5ee]"
          }`}
        >
          <FiPlus size={13} /> {showCreate ? "Close" : "New Template"}
        </button>
      </div>

      {!selectedMemberId && memberOptions.length > 0 && (
        <div className="mt-3 max-w-xs">
          <select
            value={targetMember}
            onChange={(e) => setTargetMember(e.target.value)}
            className={inputClass}
          >
            <option value="">Select member to apply template…</option>
            {memberOptions.map((m) => (
              <option key={m.id} value={m.id}>
                {m.username || m.user || `Member #${m.id}`}
              </option>
            ))}
          </select>
        </div>
      )}

      {showCreate && (
        <form onSubmit={createTemplate} className="mt-4 space-y-3 rounded-xl border border-current/10 p-4">
          <div className="grid gap-3 sm:grid-cols-3">
            <input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={isWorkout ? "Template title" : "Diet template name"}
              className={inputClass}
            />
            <select value={goal} onChange={(e) => setGoal(e.target.value)} className={inputClass}>
              <option value="weight_loss">Weight Loss</option>
              <option value="muscle_gain">Muscle Gain</option>
              <option value="maintenance">Maintenance</option>
              <option value="general_fitness">General Fitness</option>
            </select>
            <input
              value={extra}
              onChange={(e) => setExtra(e.target.value)}
              placeholder={isWorkout ? "Level (beginner/intermediate/advanced)" : "Calories target"}
              className={inputClass}
            />
          </div>
          <input
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Short description (optional)"
            className={inputClass}
          />
          <div>
            <p className={subTextClass}>
              {isWorkout
                ? "One exercise per line: Name | Sets | Reps | Rest(s) | Notes"
                : "One meal per line: meal_type | Food | Quantity | Notes"}
            </p>
            <textarea
              rows={3}
              value={itemsText}
              onChange={(e) => setItemsText(e.target.value)}
              className={`${inputClass} mt-1 font-mono text-xs`}
            />
          </div>
          <button
            type="submit"
            disabled={creating}
            className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold text-white ${
              dark ? "bg-[#14b8a6] hover:bg-[#0d9488]" : "bg-[#3a7c59] hover:bg-[#2d6347]"
            }`}
          >
            {creating ? "Saving..." : "Save Template"}
          </button>
        </form>
      )}

      {error && <p className="mt-3 text-xs font-medium text-red-500">{error}</p>}
      {message && (
        <p className={`mt-3 flex items-center gap-1.5 text-xs font-medium ${dark ? "text-[#14b8a6]" : "text-[#2d6347]"}`}>
          <FiCheckCircle size={13} /> {message}
        </p>
      )}

      {loading ? (
        <p className={`mt-3 ${subTextClass}`}>Loading templates…</p>
      ) : templates.length === 0 ? (
        <p className={`mt-3 ${subTextClass}`}>
          No reusable templates saved yet. Create one above or save an existing plan.
        </p>
      ) : (
        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {templates.map((tpl) => {
            const items = isWorkout ? tpl.exercises || [] : tpl.meals || [];
            return (
              <div
                key={tpl.id}
                className={`rounded-xl border p-3.5 ${
                  dark ? "border-[#1e2a3a] bg-[#0b0f14]" : "border-[#f0f5f1] bg-[#f7faf7]"
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <p className="text-sm font-bold">
                    {isWorkout ? tpl.title : tpl.name}
                  </p>
                  <button
                    type="button"
                    onClick={() => deleteTemplate(tpl.id)}
                    disabled={busyId === tpl.id}
                    className="text-rose-500 hover:text-rose-600"
                    title="Delete template"
                  >
                    <FiTrash2 size={14} />
                  </button>
                </div>
                <p className={`mt-1 ${subTextClass}`}>
                  {titleCase(tpl.goal)} ·{" "}
                  {isWorkout
                    ? `${titleCase(tpl.fitness_level)} · ${items.length} exercises`
                    : `${tpl.calories_target} kcal · ${items.length} meals`}
                </p>
                <button
                  type="button"
                  disabled={!effectiveMember || busyId === tpl.id}
                  onClick={() => applyTemplate(tpl)}
                  className={`mt-3 w-full rounded-lg px-3 py-1.5 text-xs font-semibold text-white transition disabled:opacity-50 ${
                    dark ? "bg-[#14b8a6] hover:bg-[#0d9488]" : "bg-[#3a7c59] hover:bg-[#2d6347]"
                  }`}
                >
                  {busyId === tpl.id ? "Applying..." : "Apply to Member"}
                </button>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

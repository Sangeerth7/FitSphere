import { useEffect, useState } from "react";
import { FiActivity, FiAward, FiClock, FiPlus, FiTrash2, FiZap } from "react-icons/fi";
import PageHeader from "../../components/ui/PageHeader";
import Alert from "../../components/ui/Alert";
import Badge from "../../components/ui/Badge";
import Button from "../../components/ui/Button";
import EmptyState from "../../components/ui/EmptyState";
import Modal from "../../components/ui/Modal";
import WeekdayStrip from "../../components/ui/WeekdayStrip";
import api from "../../services/api";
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
  const [logs, setLogs] = useState([]);
  const [prs, setPrs] = useState([]);
  const [dayKey, setDayKey] = useState("all");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [loading, setLoading] = useState(true);
  const [logOpen, setLogOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    exercise: "",
    exercise_name: "",
    sets_completed: "3",
    reps_completed: "10",
    weight_kg: "0",
    notes: "",
  });

  const loadData = () => {
    setError("");
    return Promise.all([
      fetchAll("workouts/"),
      fetchAll("workout-logs/"),
      api.get("workout-logs/personal-records/").then((r) => (Array.isArray(r.data) ? r.data : [])),
    ])
      .then(([plans, logRows, prRows]) => {
        setPlan(plans[0] || null);
        setLogs(logRows);
        setPrs(prRows);
      })
      .catch((err) => setError(errorText(err, "Workout plan could not be loaded.")))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    let active = true;
    Promise.all([
      fetchAll("workouts/"),
      fetchAll("workout-logs/"),
      api.get("workout-logs/personal-records/").then((r) => (Array.isArray(r.data) ? r.data : [])),
    ])
      .then(([plans, logRows, prRows]) => {
        if (!active) return;
        setPlan(plans[0] || null);
        setLogs(logRows);
        setPrs(prRows);
      })
      .catch((err) => active && setError(errorText(err, "Workout plan could not be loaded.")))
      .finally(() => active && setLoading(false));
    return () => { active = false; };
  }, []);

  const openLogModal = (ex = null) => {
    setForm({
      exercise: ex?.id ? String(ex.id) : "",
      exercise_name: ex?.name || "",
      sets_completed: String(ex?.sets || 3),
      reps_completed: String(ex?.reps || 10),
      weight_kg: "20",
      notes: "",
    });
    setNotice("");
    setError("");
    setLogOpen(true);
  };

  const handleLogSubmit = async (e) => {
    e.preventDefault();
    setSaving(true);
    setError("");
    setNotice("");
    try {
      const payload = {
        workout_plan: plan?.id || undefined,
        exercise: form.exercise ? Number(form.exercise) : undefined,
        exercise_name: form.exercise_name.trim(),
        sets_completed: Number(form.sets_completed) || 1,
        reps_completed: Number(form.reps_completed) || 1,
        weight_kg: Number(form.weight_kg) || 0,
        notes: form.notes.trim(),
      };
      const { data } = await api.post("workout-logs/", payload);
      setLogOpen(false);
      setNotice(
        data?.is_pr
          ? `New Personal Record on ${data.exercise_name}! (${data.weight_kg} kg · est. 1RM ${data.estimated_1rm} kg)`
          : `Logged ${data.exercise_name}: ${data.sets_completed}×${data.reps_completed} @ ${data.weight_kg} kg.`
      );
      await loadData();
    } catch (err) {
      setError(errorText(err, "Could not save workout log."));
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteLog = async (id) => {
    setError("");
    setNotice("");
    try {
      await api.delete(`workout-logs/${id}/`);
      setNotice("Workout log removed.");
      await loadData();
    } catch (err) {
      setError(errorText(err, "Could not delete workout log."));
    }
  };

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
        description="Browse your trainer-crafted routine, log actual sets/reps/weights, and track Personal Records."
        action={
          <Button size="sm" onClick={() => openLogModal(null)}>
            <FiPlus size={14} /> Log Set / Weight
          </Button>
        }
      />
      <Alert variant="success">{notice}</Alert>
      <Alert>{error}</Alert>

      {loading ? (
        <div className="h-72 animate-pulse rounded-3xl bg-[#efeae2]" />
      ) : !plan ? (
        <div className="rounded-3xl border border-[#e6ece8] bg-white/95 p-10 shadow-sm">
          <EmptyState
            icon={FiActivity}
            title="No workout plan yet"
            description="Your trainer will generate a personalised plan based on your profile and fitness goal. You can still log standalone exercises above."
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
                className="flex flex-wrap items-start justify-between gap-3 rounded-2xl border border-[#eef2ef] bg-[#fbf9f6] px-4 py-3.5 transition hover:border-[#bde2dc] hover:bg-white"
              >
                <div className="flex min-w-0 flex-1 items-start gap-3.5">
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
                </div>
                <Button variant="secondary" size="sm" onClick={() => openLogModal(ex)}>
                  <FiPlus size={12} /> Log Set
                </Button>
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Personal Records + Workout Logs */}
      <div className="grid gap-5 lg:grid-cols-2">
        <div className="rounded-3xl border border-[#e6ece8] bg-white/95 p-5 shadow-sm">
          <div className="flex items-center gap-2">
            <FiAward className="text-[#d97706]" size={18} />
            <h3 className="font-display text-base font-extrabold text-[#162623]">Personal Records (PRs)</h3>
          </div>
          {prs.length === 0 ? (
            <p className="mt-3 text-sm text-[#7a8b87]">Log weighted sets to automatically establish exercise PRs and estimated 1RM.</p>
          ) : (
            <div className="mt-3 space-y-2.5">
              {prs.map((pr) => (
                <div key={pr.exercise_name} className="flex items-center justify-between rounded-2xl border border-[#eef2ef] bg-[#fbf9f6] px-4 py-3">
                  <div>
                    <p className="text-sm font-bold text-[#162623]">{pr.exercise_name}</p>
                    <p className="text-xs text-[#7a8b87]">
                      {pr.best_sets}×{pr.best_reps} · {formatDate(pr.achieved_on)} · {pr.total_logs} logs
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="text-sm font-extrabold text-[#1d6e64]">{pr.best_weight_kg} kg</p>
                    <p className="text-[11px] text-[#7a8b87]">est. 1RM {pr.best_estimated_1rm} kg</p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="rounded-3xl border border-[#e6ece8] bg-white/95 p-5 shadow-sm">
          <h3 className="font-display text-base font-extrabold text-[#162623]">Recent Workout Logs</h3>
          {logs.length === 0 ? (
            <p className="mt-3 text-sm text-[#7a8b87]">No workout sets logged yet.</p>
          ) : (
            <div className="mt-3 space-y-2.5">
              {logs.slice(0, 12).map((item) => (
                <div key={item.id} className="flex items-center justify-between gap-2 rounded-2xl border border-[#eef2ef] bg-[#fbf9f6] px-4 py-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <p className="truncate text-sm font-bold text-[#162623]">{item.exercise_name}</p>
                      {item.is_pr && <Badge variant="amber">PR</Badge>}
                    </div>
                    <p className="text-xs text-[#5e716d]">
                      {item.sets_completed} sets × {item.reps_completed} reps @ {item.weight_kg} kg · {formatDate(item.logged_date)}
                    </p>
                    {item.notes && <p className="mt-0.5 text-[11px] text-[#7a8b87]">{item.notes}</p>}
                  </div>
                  <button
                    type="button"
                    onClick={() => handleDeleteLog(item.id)}
                    className="rounded-xl p-2 text-[#c8563a] hover:bg-[#fdece6]"
                    title="Delete log"
                  >
                    <FiTrash2 size={14} />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      <Modal open={logOpen} onClose={() => setLogOpen(false)} title="Log Workout Performance">
        <form onSubmit={handleLogSubmit} className="space-y-4">
          <div>
            <label className="mb-1 block text-xs font-bold uppercase tracking-wider text-[#5e716d]">Exercise Name</label>
            <input
              type="text"
              required
              value={form.exercise_name}
              onChange={(e) => setForm((prev) => ({ ...prev, exercise_name: e.target.value }))}
              placeholder="e.g. Barbell Bench Press"
              className="w-full rounded-xl border border-[#dce6e2] px-3.5 py-2 text-sm text-[#162623] outline-none focus:border-[#2a9d8f]"
            />
          </div>
          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="mb-1 block text-xs font-bold uppercase tracking-wider text-[#5e716d]">Sets</label>
              <input
                type="number"
                min="1"
                required
                value={form.sets_completed}
                onChange={(e) => setForm((prev) => ({ ...prev, sets_completed: e.target.value }))}
                className="w-full rounded-xl border border-[#dce6e2] px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold uppercase tracking-wider text-[#5e716d]">Reps</label>
              <input
                type="number"
                min="1"
                required
                value={form.reps_completed}
                onChange={(e) => setForm((prev) => ({ ...prev, reps_completed: e.target.value }))}
                className="w-full rounded-xl border border-[#dce6e2] px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold uppercase tracking-wider text-[#5e716d]">Weight (kg)</label>
              <input
                type="number"
                min="0"
                step="0.5"
                required
                value={form.weight_kg}
                onChange={(e) => setForm((prev) => ({ ...prev, weight_kg: e.target.value }))}
                className="w-full rounded-xl border border-[#dce6e2] px-3 py-2 text-sm"
              />
            </div>
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold uppercase tracking-wider text-[#5e716d]">Notes (optional)</label>
            <input
              type="text"
              value={form.notes}
              onChange={(e) => setForm((prev) => ({ ...prev, notes: e.target.value }))}
              placeholder="Tempo, RPE, or form cues"
              className="w-full rounded-xl border border-[#dce6e2] px-3.5 py-2 text-sm text-[#162623]"
            />
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => setLogOpen(false)}>Cancel</Button>
            <Button type="submit" loading={saving}>Save Workout Log</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

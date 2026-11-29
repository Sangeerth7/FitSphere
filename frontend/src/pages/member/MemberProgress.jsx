import { useCallback, useEffect, useMemo, useState } from "react";
import { FiActivity, FiCalendar, FiPlus, FiTrash2, FiTrendingUp, FiUsers, FiZap } from "react-icons/fi";
import PageHeader from "../../components/ui/PageHeader";
import Alert from "../../components/ui/Alert";
import StatCard from "../../components/ui/StatCard";
import Badge from "../../components/ui/Badge";
import Button from "../../components/ui/Button";
import Modal from "../../components/ui/Modal";
import { Field } from "../../components/ui/Field";
import api from "../../services/api";
import { fetchAll } from "../../services/lists";
import { errorText, formatDate, titleCase } from "../../utils/response";

function calcBmi(height, weight) {
  if (!height || !weight || height <= 0) return null;
  const hm = height / 100;
  return (weight / (hm * hm)).toFixed(1);
}

function bmiCategory(bmi) {
  if (!bmi) return { label: "Unknown", color: "slate" };
  const v = Number(bmi);
  if (v < 18.5) return { label: "Underweight", color: "amber" };
  if (v < 25)   return { label: "Normal", color: "green" };
  if (v < 30)   return { label: "Overweight", color: "amber" };
  return { label: "Obese", color: "rose" };
}

function currentStreak(records) {
  const presentDates = records
    .filter((r) => r.status === "present")
    .map((r) => r.date)
    .sort()
    .reverse();
  if (!presentDates.length) return 0;
  let streak = 0;
  let prev = null;
  for (const date of presentDates) {
    if (prev === null) { streak = 1; prev = date; continue; }
    const diff = (new Date(prev) - new Date(date)) / 86400000;
    if (diff <= 2) { streak++; prev = date; } else break;
  }
  return streak;
}

function WeightTrendChart({ series }) {
  if (!series || series.length === 0) {
    return (
      <p className="py-8 text-center text-sm text-[#6b7f72]">
        Log at least two measurements to visualize your weight and BMI trend.
      </p>
    );
  }
  const weights = series.map((pt) => Number(pt.weight));
  const minW = Math.min(...weights);
  const maxW = Math.max(...weights);
  const span = Math.max(1, maxW - minW);
  const w = 520;
  const h = 160;
  const padX = 24;
  const padY = 20;

  const coords = series.map((pt, i) => {
    const x = series.length === 1
      ? w / 2
      : padX + (i / (series.length - 1)) * (w - padX * 2);
    const y = h - padY - ((Number(pt.weight) - minW) / span) * (h - padY * 2);
    return { x, y, pt };
  });

  const polyline = coords.map((c) => `${c.x},${c.y}`).join(" ");

  return (
    <div className="space-y-3">
      <svg viewBox={`0 0 ${w} ${h}`} className="w-full h-44 overflow-visible">
        <line x1={padX} y1={padY} x2={w - padX} y2={padY} stroke="#e8ede9" strokeDasharray="3 3" />
        <line x1={padX} y1={h - padY} x2={w - padX} y2={h - padY} stroke="#e8ede9" strokeDasharray="3 3" />
        {coords.length > 1 && (
          <polyline fill="none" stroke="#3a7c59" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" points={polyline} />
        )}
        {coords.map(({ x, y, pt }) => (
          <g key={pt.id}>
            <circle cx={x} cy={y} r="5" fill="#2d6347" stroke="#ffffff" strokeWidth="2">
              <title>{`${pt.recorded_at}: ${pt.weight} kg${pt.bmi ? ` (BMI ${pt.bmi})` : ""}`}</title>
            </circle>
            <text x={x} y={y - 10} textAnchor="middle" className="fill-[#1a2e1f] text-[10px] font-semibold">
              {pt.weight}kg
            </text>
          </g>
        ))}
      </svg>
      <div className="flex justify-between text-[11px] text-[#6b7f72] px-1">
        <span>{formatDate(series[0].recorded_at)}</span>
        <span>Min {minW} kg · Max {maxW} kg</span>
        <span>{formatDate(series[series.length - 1].recorded_at)}</span>
      </div>
    </div>
  );
}

const emptyLog = (member) => ({
  recorded_at: new Date().toISOString().slice(0, 10),
  weight: member?.weight ? String(member.weight) : "",
  height: member?.height ? String(member.height) : "",
  body_fat_pct: "",
  chest_cm: "",
  waist_cm: "",
  hips_cm: "",
  arms_cm: "",
  notes: "",
});

export default function MemberProgress() {
  const [profile, setProfile] = useState(null);
  const [attendance, setAttendance] = useState([]);
  const [workouts, setWorkouts] = useState([]);
  const [diets, setDiets] = useState([]);
  const [summary, setSummary] = useState(null);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [loading, setLoading] = useState(true);
  const [logOpen, setLogOpen] = useState(false);
  const [form, setForm] = useState(() => emptyLog(null));
  const [saving, setSaving] = useState(false);

  const loadData = useCallback(async (showSpinner = false) => {
    if (showSpinner) setLoading(true);
    setError("");
    try {
      const [{ data: meData }, att, wk, dt, progRes] = await Promise.all([
        api.get("me/"),
        fetchAll("attendance/"),
        fetchAll("workouts/"),
        fetchAll("diet-plans/"),
        api.get("progress/summary/"),
      ]);
      setProfile(meData);
      setAttendance(att);
      setWorkouts(wk);
      setDiets(dt);
      setSummary(progRes.data);
    } catch (err) {
      setError(errorText(err, "Progress data could not be loaded."));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void Promise.resolve().then(() => loadData(false));
  }, [loadData]);

  const member = profile?.member;
  const bmi = useMemo(() => calcBmi(member?.height, member?.weight), [member]);
  const bmiCat = useMemo(() => bmiCategory(bmi), [bmi]);
  const streak = useMemo(() => currentStreak(attendance), [attendance]);
  const totalPresent = attendance.filter((r) => r.status === "present").length;
  const series = summary?.series || [];

  const openLogModal = () => {
    setForm(emptyLog(member));
    setError("");
    setLogOpen(true);
  };

  const handleSaveLog = async (e) => {
    e.preventDefault();
    if (!member?.id) {
      setError("Member profile is not linked yet.");
      return;
    }
    setSaving(true);
    setError("");
    setSuccess("");
    try {
      const payload = {
        member: member.id,
        recorded_at: form.recorded_at,
        weight: Number(form.weight),
        notes: form.notes,
      };
      ["height", "body_fat_pct", "chest_cm", "waist_cm", "hips_cm", "arms_cm"].forEach((key) => {
        if (form[key] !== "") payload[key] = Number(form[key]);
      });
      await api.post("progress/", payload);
      setLogOpen(false);
      setSuccess("Progress measurement logged successfully.");
      await loadData(false);
    } catch (err) {
      setError(errorText(err, "Could not save progress measurement."));
    } finally {
      setSaving(false);
    }
  };

  const deleteLog = async (logId) => {
    setError("");
    try {
      await api.delete(`progress/${logId}/`);
      setSuccess("Measurement entry deleted.");
      await loadData(false);
    } catch (err) {
      setError(errorText(err, "Could not delete entry."));
    }
  };

  const metrics = [
    { icon: FiActivity, label: "Active workout plans", value: loading ? undefined : workouts.length },
    { icon: FiZap, label: "Diet plans assigned", value: loading ? undefined : diets.length, iconColor: "bg-amber-50 text-amber-700" },
    { icon: FiCalendar, label: "Sessions attended", value: loading ? undefined : totalPresent, iconColor: "bg-sky-50 text-sky-700" },
    { icon: FiTrendingUp, label: "Current streak", value: loading ? undefined : `${streak} days`, iconColor: "bg-violet-50 text-violet-600" },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Analytics"
        title="My progress"
        description="Track body measurements over time, BMI trends, and workout consistency."
        actions={
          <Button onClick={openLogModal}>
            <FiPlus size={15} /> Log measurements
          </Button>
        }
      />
      <Alert>{error}</Alert>
      <Alert variant="success">{success}</Alert>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {metrics.map(({ icon, label, value, iconColor }) => (
          <StatCard key={label} icon={icon} label={label} value={value} iconColor={iconColor} />
        ))}
      </div>

      {/* Weight & BMI Trend Chart */}
      <div className="rounded-2xl border border-[#e8ede9] bg-white p-6 shadow-sm space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#3a7c59]">History &amp; Trends</p>
            <h2 className="mt-1 font-display text-lg font-bold text-[#1a2e1f]">Weight &amp; BMI progression</h2>
          </div>
          {summary?.weight_change != null && (
            <Badge variant={Number(summary.weight_change) <= 0 ? "green" : "amber"}>
              Change: {Number(summary.weight_change) > 0 ? `+${summary.weight_change}` : summary.weight_change} kg
            </Badge>
          )}
        </div>
        <WeightTrendChart series={series} />
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        <div className="rounded-2xl border border-[#e8ede9] bg-white p-6 shadow-sm">
          <div className="flex items-center gap-2">
            <FiUsers size={15} className="text-[#3a7c59]" />
            <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#3a7c59]">Body metrics</p>
          </div>
          <h2 className="mt-2 font-display text-lg font-bold text-[#1a2e1f]">Physical snapshot</h2>
          {member ? (
            <dl className="mt-4 space-y-2">
              {[
                ["Height", member.height ? `${member.height} cm` : "—"],
                ["Weight", member.weight ? `${member.weight} kg` : "—"],
                ["BMI", bmi ? `${bmi} (${bmiCat.label})` : "—"],
                ["Fitness goal", member.goal ? titleCase(member.goal) : "—"],
              ].map(([key, val]) => (
                <div key={key} className="flex items-center justify-between rounded-xl bg-[#f7faf7] px-4 py-2.5">
                  <dt className="text-sm text-[#6b7f72]">{key}</dt>
                  <dd className="text-sm font-semibold text-[#1a2e1f]">{val}</dd>
                </div>
              ))}
            </dl>
          ) : (
            <p className="mt-4 text-sm text-[#8fa898]">{loading ? "Loading…" : "Profile not found."}</p>
          )}
        </div>

        {/* Logged History List */}
        <div className="rounded-2xl border border-[#e8ede9] bg-white p-6 shadow-sm space-y-3">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#3a7c59]">Measurements</p>
              <h2 className="mt-1 font-display text-lg font-bold text-[#1a2e1f]">Recent entries ({series.length})</h2>
            </div>
          </div>
          {series.length === 0 ? (
            <p className="text-sm text-[#6b7f72]">No measurements logged yet.</p>
          ) : (
            <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
              {[...series].reverse().map((log) => (
                <div key={log.id} className="flex items-center justify-between rounded-xl border border-[#e8ede9] bg-[#f7faf7] px-4 py-2.5 text-sm">
                  <div>
                    <p className="font-semibold text-[#1a2e1f]">
                      {log.weight} kg {log.bmi ? `· BMI ${log.bmi}` : ""} {log.body_fat_pct ? `· ${log.body_fat_pct}% BF` : ""}
                    </p>
                    <p className="text-xs text-[#6b7f72]">
                      {formatDate(log.recorded_at)}
                      {log.waist_cm ? ` · Waist ${log.waist_cm}cm` : ""}
                      {log.notes ? ` · ${log.notes}` : ""}
                    </p>
                  </div>
                  <button
                    onClick={() => deleteLog(log.id)}
                    title="Delete entry"
                    className="rounded-lg p-1.5 text-[#6b7f72] hover:bg-rose-50 hover:text-rose-600"
                  >
                    <FiTrash2 size={14} />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {logOpen && (
        <Modal title="Log body measurements" eyebrow="Progress Tracking" onClose={() => setLogOpen(false)} size="md">
          <form onSubmit={handleSaveLog} className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Date" type="date" value={form.recorded_at} onChange={(e) => setForm((p) => ({ ...p, recorded_at: e.target.value }))} required />
              <Field label="Weight (kg) *" type="number" step="0.1" value={form.weight} onChange={(e) => setForm((p) => ({ ...p, weight: e.target.value }))} required />
              <Field label="Height (cm)" type="number" step="0.1" value={form.height} onChange={(e) => setForm((p) => ({ ...p, height: e.target.value }))} />
              <Field label="Body fat (%)" type="number" step="0.1" value={form.body_fat_pct} onChange={(e) => setForm((p) => ({ ...p, body_fat_pct: e.target.value }))} />
              <Field label="Chest (cm)" type="number" step="0.1" value={form.chest_cm} onChange={(e) => setForm((p) => ({ ...p, chest_cm: e.target.value }))} />
              <Field label="Waist (cm)" type="number" step="0.1" value={form.waist_cm} onChange={(e) => setForm((p) => ({ ...p, waist_cm: e.target.value }))} />
              <Field label="Hips (cm)" type="number" step="0.1" value={form.hips_cm} onChange={(e) => setForm((p) => ({ ...p, hips_cm: e.target.value }))} />
              <Field label="Arms (cm)" type="number" step="0.1" value={form.arms_cm} onChange={(e) => setForm((p) => ({ ...p, arms_cm: e.target.value }))} />
            </div>
            <Field label="Notes" value={form.notes} onChange={(e) => setForm((p) => ({ ...p, notes: e.target.value }))} placeholder="Morning fasted weigh-in" />
            <div className="flex justify-end gap-2">
              <Button type="button" variant="secondary" onClick={() => setLogOpen(false)}>Cancel</Button>
              <Button type="submit" loading={saving}>Save measurement</Button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
}

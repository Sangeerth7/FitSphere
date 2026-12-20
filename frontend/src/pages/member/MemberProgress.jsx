import { useCallback, useEffect, useMemo, useState } from "react";
import {
  FiActivity,
  FiCalendar,
  FiCamera,
  FiCheck,
  FiEdit2,
  FiPlus,
  FiTarget,
  FiTrash2,
  FiTrendingUp,
  FiUsers,
  FiZap,
} from "react-icons/fi";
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

const RANGE_OPTIONS = [
  { key: "30", label: "30D" },
  { key: "90", label: "90D" },
  { key: "180", label: "6M" },
  { key: "all", label: "All" },
];

const METRICS = [
  { key: "weight", label: "Weight", unit: "kg", stroke: "#2a9d8f", fill: "#2a9d8f" },
  { key: "bmi", label: "BMI", unit: "", stroke: "#6366f1", fill: "#6366f1" },
  { key: "body_fat_pct", label: "Body Fat", unit: "%", stroke: "#f28466", fill: "#f28466" },
  { key: "waist_cm", label: "Waist", unit: "cm", stroke: "#e9a83b", fill: "#e9a83b" },
];

const NUMERIC_OPTIONAL_FIELDS = [
  "height",
  "body_fat_pct",
  "chest_cm",
  "waist_cm",
  "hips_cm",
  "arms_cm",
];

function calcBmi(height, weight) {
  if (!height || !weight || Number(height) <= 0 || Number(weight) <= 0) return null;
  const hm = Number(height) / 100;
  return Number((Number(weight) / (hm * hm)).toFixed(1));
}

function bmiCategory(bmi) {
  if (bmi == null) return { label: "Unknown", color: "slate" };
  const v = Number(bmi);
  if (v < 18.5) return { label: "Underweight", color: "amber" };
  if (v < 25) return { label: "Normal", color: "green" };
  if (v < 30) return { label: "Overweight", color: "amber" };
  return { label: "Obese", color: "rose" };
}

function formatSigned(val, unit = "") {
  if (val == null || Number.isNaN(Number(val))) return "—";
  const num = Number(val);
  const prefix = num > 0 ? "+" : "";
  return `${prefix}${num.toFixed(1)}${unit ? ` ${unit}` : ""}`;
}

function emptyLog(member, existing = null) {
  if (existing) {
    return {
      recorded_at: existing.recorded_at || new Date().toISOString().slice(0, 10),
      weight: existing.weight != null ? String(existing.weight) : "",
      height: existing.height != null ? String(existing.height) : (member?.height ? String(member.height) : ""),
      body_fat_pct: existing.body_fat_pct != null ? String(existing.body_fat_pct) : "",
      chest_cm: existing.chest_cm != null ? String(existing.chest_cm) : "",
      waist_cm: existing.waist_cm != null ? String(existing.waist_cm) : "",
      hips_cm: existing.hips_cm != null ? String(existing.hips_cm) : "",
      arms_cm: existing.arms_cm != null ? String(existing.arms_cm) : "",
      notes: existing.notes || "",
    };
  }
  return {
    recorded_at: new Date().toISOString().slice(0, 10),
    weight: member?.weight ? String(member.weight) : "",
    height: member?.height ? String(member.height) : "",
    body_fat_pct: "",
    chest_cm: "",
    waist_cm: "",
    hips_cm: "",
    arms_cm: "",
    notes: "",
  };
}

function ProgressionChart({ series, metric }) {
  const points = useMemo(
    () =>
      (series || [])
        .filter((pt) => pt[metric.key] != null && !Number.isNaN(Number(pt[metric.key])))
        .map((pt) => ({ ...pt, value: Number(pt[metric.key]) })),
    [series, metric.key]
  );

  if (points.length === 0) {
    return (
      <p className="py-10 text-center text-sm text-[#5e716d]">
        No {metric.label.toLowerCase()} measurements recorded in this period yet.
      </p>
    );
  }

  const values = points.map((p) => p.value);
  const minV = Math.min(...values);
  const maxV = Math.max(...values);
  const avgV = values.reduce((a, b) => a + b, 0) / values.length;
  const deltaV = points.length > 1 ? values[values.length - 1] - values[0] : null;
  const span = Math.max(0.5, maxV - minV);
  const w = 540;
  const h = 175;
  const padX = 28;
  const padY = 24;

  const coords = points.map((pt, i) => {
    const x =
      points.length === 1
        ? w / 2
        : padX + (i / (points.length - 1)) * (w - padX * 2);
    const y =
      points.length === 1
        ? h / 2
        : h - padY - ((pt.value - minV) / span) * (h - padY * 2);
    return { x, y, pt };
  });

  const polyline = coords.map((c) => `${c.x},${c.y}`).join(" ");
  const areaPoints =
    coords.length > 1
      ? `${coords[0].x},${h - padY} ${polyline} ${coords[coords.length - 1].x},${h - padY}`
      : "";
  const minIdx = values.indexOf(minV);
  const maxIdx = values.indexOf(maxV);
  const gradId = `prog-grad-${metric.key}`;

  return (
    <div className="space-y-3">
      <svg viewBox={`0 0 ${w} ${h}`} className="h-48 w-full overflow-visible">
        <defs>
          <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={metric.fill} stopOpacity="0.26" />
            <stop offset="100%" stopColor={metric.fill} stopOpacity="0.01" />
          </linearGradient>
        </defs>
        {[padY, h / 2, h - padY].map((yPos) => (
          <line
            key={yPos}
            x1={padX}
            y1={yPos}
            x2={w - padX}
            y2={yPos}
            stroke="#e6ece8"
            strokeDasharray="3 3"
          />
        ))}
        {areaPoints && <polygon fill={`url(#${gradId})`} points={areaPoints} />}
        {coords.length > 1 && (
          <polyline
            fill="none"
            stroke={metric.stroke}
            strokeWidth="3"
            strokeLinecap="round"
            strokeLinejoin="round"
            points={polyline}
          />
        )}
        {coords.map(({ x, y, pt }, idx) => {
          const showLabel =
            coords.length <= 7 ||
            idx === 0 ||
            idx === coords.length - 1 ||
            idx === minIdx ||
            idx === maxIdx;
          return (
            <g key={pt.id}>
              <circle
                cx={x}
                cy={y}
                r={idx === coords.length - 1 ? 6 : 4.5}
                fill={idx === coords.length - 1 ? metric.stroke : "#ffffff"}
                stroke={metric.stroke}
                strokeWidth="2.5"
              >
                <title>
                  {`${formatDate(pt.recorded_at)}: ${pt.value}${metric.unit ? ` ${metric.unit}` : ""}`}
                </title>
              </circle>
              {showLabel && (
                <text
                  x={x}
                  y={y - 10}
                  textAnchor="middle"
                  className="fill-[#162623] text-[10px] font-bold"
                >
                  {pt.value}
                  {metric.unit}
                </text>
              )}
            </g>
          );
        })}
      </svg>
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-[#fbf9f6] px-4 py-2.5 text-xs text-[#4c5e5a]">
        <span>
          {formatDate(points[0].recorded_at)} → {formatDate(points[points.length - 1].recorded_at)}
        </span>
        <span className="font-semibold text-[#162623]">
          Min {minV.toFixed(1)}{metric.unit} · Avg {avgV.toFixed(1)}{metric.unit} · Max {maxV.toFixed(1)}{metric.unit}
          {deltaV != null ? ` · Δ ${formatSigned(deltaV, metric.unit)}` : ""}
        </span>
      </div>
    </div>
  );
}

export default function MemberProgress() {
  const [profile, setProfile] = useState(null);
  const [summary, setSummary] = useState(null);
  const [range, setRange] = useState("all");
  const [metricKey, setMetricKey] = useState("weight");
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [loading, setLoading] = useState(true);
  const [logOpen, setLogOpen] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState(() => emptyLog(null));
  const [saving, setSaving] = useState(false);
  const [goals, setGoals] = useState([]);
  const [photos, setPhotos] = useState([]);
  const [goalOpen, setGoalOpen] = useState(false);
  const [goalForm, setGoalForm] = useState(() => ({
    title: "",
    goal_type: "weight",
    current_value: "",
    target_value: "",
    unit: "kg",
    target_date: new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10),
  }));
  const [photoCaption, setPhotoCaption] = useState("");
  const [uploadingPhoto, setUploadingPhoto] = useState(false);

  const loadData = useCallback(async (selectedRange = range) => {
    setError("");
    try {
      const params = selectedRange === "all" ? {} : { days: selectedRange };
      const [{ data: meData }, { data: progData }, goalRows, photoRows] = await Promise.all([
        api.get("me/"),
        api.get("progress/summary/", { params }),
        fetchAll("goals/").catch(() => []),
        fetchAll("progress-photos/").catch(() => []),
      ]);
      setProfile(meData);
      setSummary(progData);
      setGoals(goalRows);
      setPhotos(photoRows);
    } catch (err) {
      setError(errorText(err, "Progress data could not be loaded."));
    } finally {
      setLoading(false);
    }
  }, [range]);

  useEffect(() => {
    let active = true;
    const params = range === "all" ? {} : { days: range };
    Promise.all([
      api.get("me/"),
      api.get("progress/summary/", { params }),
      fetchAll("goals/").catch(() => []),
      fetchAll("progress-photos/").catch(() => []),
    ])
      .then(([{ data: meData }, { data: progData }, goalRows, photoRows]) => {
        if (!active) return;
        setProfile(meData);
        setSummary(progData);
        setGoals(goalRows);
        setPhotos(photoRows);
        setError("");
      })
      .catch((err) => {
        if (!active) return;
        setError(errorText(err, "Progress data could not be loaded."));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, [range]);

  const member = profile?.member;
  const bmi = useMemo(() => calcBmi(member?.height, member?.weight), [member]);
  const bmiCat = useMemo(() => bmiCategory(bmi), [bmi]);
  const bmiMarkerPct = bmi == null ? 0 : Math.min(100, Math.max(0, ((bmi - 15) / 20) * 100));
  const series = useMemo(() => summary?.series || [], [summary]);
  const activeMetric = METRICS.find((m) => m.key === metricKey) || METRICS[0];
  const attendanceStats = summary?.attendance || {};
  const latestLog = summary?.latest;

  const openLogModal = (entry = null) => {
    setEditingId(entry?.id ?? null);
    setForm(emptyLog(member, entry));
    setError("");
    setLogOpen(true);
  };

  const handleSaveLog = async (e) => {
    e.preventDefault();
    if (!member?.id) {
      setError("Member profile is not linked yet.");
      return;
    }
    const weightVal = Number(form.weight);
    if (!weightVal || weightVal <= 0) {
      setError("Please enter a valid positive weight.");
      return;
    }
    setSaving(true);
    setError("");
    setSuccess("");
    try {
      const payload = {
        member: member.id,
        recorded_at: form.recorded_at,
        weight: weightVal,
        notes: form.notes,
      };
      NUMERIC_OPTIONAL_FIELDS.forEach((key) => {
        if (form[key] !== "") {
          payload[key] = Number(form[key]);
        } else if (editingId != null) {
          payload[key] = null;
        }
      });

      if (editingId != null) {
        await api.patch(`progress/${editingId}/`, payload);
        setSuccess("Progress measurement updated.");
      } else {
        await api.post("progress/", payload);
        setSuccess("Progress measurement logged successfully.");
      }
      setLogOpen(false);
      setEditingId(null);
      await loadData(range);
    } catch (err) {
      setError(errorText(err, "Could not save progress measurement."));
    } finally {
      setSaving(false);
    }
  };

  const deleteLog = async (log) => {
    if (!window.confirm(`Delete ${log.weight} kg record from ${formatDate(log.recorded_at)}?`)) {
      return;
    }
    setError("");
    setSuccess("");
    try {
      await api.delete(`progress/${log.id}/`);
      setSuccess("Measurement entry deleted.");
      await loadData(range);
    } catch (err) {
      setError(errorText(err, "Could not delete entry."));
    }
  };

  const handleSaveGoal = async (e) => {
    e.preventDefault();
    setError("");
    setSuccess("");
    try {
      await api.post("goals/", {
        ...goalForm,
        current_value: Number(goalForm.current_value || 0),
        target_value: Number(goalForm.target_value),
      });
      setGoalOpen(false);
      setGoalForm((p) => ({ ...p, title: "", current_value: "", target_value: "" }));
      setSuccess("Goal added!");
      await loadData(range);
    } catch (err) {
      setError(errorText(err, "Could not save goal."));
    }
  };

  const toggleGoalComplete = async (g) => {
    try {
      await api.patch(`goals/${g.id}/`, {
        status: g.status === "completed" ? "active" : "completed",
      });
      await loadData(range);
    } catch (err) {
      setError(errorText(err, "Could not update goal."));
    }
  };

  const handlePhotoUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingPhoto(true);
    setError("");
    setSuccess("");
    try {
      const fd = new FormData();
      fd.append("image", file);
      if (photoCaption.trim()) fd.append("caption", photoCaption.trim());
      await api.post("progress-photos/", fd, {
        headers: { "Content-Type": "multipart/form-data" },
      });
      setPhotoCaption("");
      setSuccess("Progress photo uploaded!");
      await loadData(range);
    } catch (err) {
      setError(errorText(err, "Could not upload photo."));
    } finally {
      setUploadingPhoto(false);
      e.target.value = "";
    }
  };

  const deletePhoto = async (id) => {
    try {
      await api.delete(`progress-photos/${id}/`);
      setSuccess("Progress photo deleted.");
      await loadData(range);
    } catch (err) {
      setError(errorText(err, "Could not delete photo."));
    }
  };

  const metrics = [
    {
      icon: FiActivity,
      label: "Weight change",
      value: loading
        ? undefined
        : summary?.weight_change != null
          ? formatSigned(summary.weight_change, "kg")
          : member?.weight
            ? `${member.weight} kg`
            : "—",
      hint:
        summary?.starting_weight != null && summary?.current_weight != null
          ? `${summary.starting_weight} → ${summary.current_weight} kg`
          : undefined,
    },
    {
      icon: FiZap,
      label: "Current BMI",
      value: loading ? undefined : bmi != null ? `${bmi}` : "—",
      hint: bmi != null ? `${bmiCat.label}${summary?.bmi_change ? ` · Δ ${formatSigned(summary.bmi_change)}` : ""}` : "Add height & weight",
      iconColor: "bg-amber-50 text-amber-700",
    },
    {
      icon: FiCalendar,
      label: "Sessions attended",
      value: loading ? undefined : attendanceStats.total_present ?? 0,
      hint: `${attendanceStats.last_30_days ?? 0} in last 30 days`,
      iconColor: "bg-sky-50 text-sky-700",
    },
    {
      icon: FiTrendingUp,
      label: "Check-in streak",
      value: loading ? undefined : `${attendanceStats.current_streak ?? 0}d`,
      hint: `Best streak: ${attendanceStats.best_streak ?? 0}d`,
      iconColor: "bg-violet-50 text-violet-600",
    },
  ];

  const compositionDeltas = [
    { label: "Body Fat", val: latestLog?.body_fat_pct, suffix: "%", delta: summary?.body_fat_change },
    { label: "Waist", val: latestLog?.waist_cm, suffix: "cm", delta: summary?.waist_change },
    { label: "Chest", val: latestLog?.chest_cm, suffix: "cm", delta: summary?.chest_change },
    { label: "Arms", val: latestLog?.arms_cm, suffix: "cm", delta: summary?.arms_change },
    { label: "Hips", val: latestLog?.hips_cm, suffix: "cm", delta: summary?.hips_change },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Analytics"
        title="My progress"
        description="Track body measurements, BMI progression, tape deltas, and workout consistency."
        actions={
          <Button onClick={() => openLogModal(null)}>
            <FiPlus size={15} /> Log measurements
          </Button>
        }
      />
      <Alert>{error}</Alert>
      <Alert variant="success">{success}</Alert>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {metrics.map(({ icon, label, value, hint, iconColor }) => (
          <StatCard key={label} icon={icon} label={label} value={value} hint={hint} iconColor={iconColor} />
        ))}
      </div>

      {/* Multi-Metric Progression Chart */}
      <div className="space-y-4 rounded-3xl border border-[#e6ece8] bg-white p-6 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#2a9d8f]">
              History &amp; Trends
            </p>
            <h2 className="mt-1 font-display text-lg font-bold text-[#162623]">
              {activeMetric.label} progression
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-full border border-[#e6ece8] bg-[#fbf9f6] p-1">
              {METRICS.map((m) => (
                <button
                  key={m.key}
                  type="button"
                  onClick={() => setMetricKey(m.key)}
                  className={`rounded-full px-3 py-1 text-xs font-bold transition ${
                    metricKey === m.key
                      ? "bg-[#162623] text-white"
                      : "text-[#5e716d] hover:text-[#162623]"
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>

            <div className="inline-flex rounded-full border border-[#e6ece8] bg-[#fbf9f6] p-1">
              {RANGE_OPTIONS.map((opt) => (
                <button
                  key={opt.key}
                  type="button"
                  onClick={() => setRange(opt.key)}
                  className={`rounded-full px-3 py-1 text-xs font-bold transition ${
                    range === opt.key
                      ? "bg-[#2a9d8f] text-white"
                      : "text-[#5e716d] hover:text-[#162623]"
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
        </div>
        <ProgressionChart series={series} metric={activeMetric} />
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        <div className="space-y-4 rounded-3xl border border-[#e6ece8] bg-white p-6 shadow-sm">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <FiUsers size={15} className="text-[#2a9d8f]" />
              <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#2a9d8f]">
                Body metrics
              </p>
            </div>
            {bmi != null && <Badge variant={bmiCat.color}>{bmiCat.label}</Badge>}
          </div>
          <h2 className="font-display text-lg font-bold text-[#162623]">Physical snapshot</h2>

          {bmi != null && (
            <div className="space-y-1.5 rounded-2xl bg-[#fbf9f6] p-4">
              <div className="flex items-baseline justify-between">
                <span className="text-xs font-semibold text-[#5e716d]">BMI Scale (15–35)</span>
                <span className="font-display text-xl font-extrabold text-[#162623]">{bmi}</span>
              </div>
              <div className="relative h-2.5 overflow-hidden rounded-full bg-gradient-to-r from-amber-300 via-emerald-400 via-60% to-rose-400">
                <span
                  className="absolute top-1/2 h-3.5 w-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white bg-[#162623] shadow"
                  style={{ left: `${bmiMarkerPct}%` }}
                />
              </div>
            </div>
          )}

          {member ? (
            <dl className="space-y-2">
              {[
                ["Height", member.height ? `${member.height} cm` : "—"],
                ["Current weight", member.weight ? `${member.weight} kg` : "—"],
                ["Fitness goal", member.goal ? titleCase(member.goal) : "—"],
              ].map(([key, val]) => (
                <div key={key} className="flex items-center justify-between rounded-xl bg-[#fbf9f6] px-4 py-2.5">
                  <dt className="text-sm text-[#5e716d]">{key}</dt>
                  <dd className="text-sm font-semibold text-[#162623]">{val}</dd>
                </div>
              ))}
            </dl>
          ) : (
            <p className="text-sm text-[#7a8b87]">{loading ? "Loading…" : "Profile not found."}</p>
          )}

          {compositionDeltas.some((c) => c.val != null) && (
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {compositionDeltas
                .filter((c) => c.val != null)
                .map((c) => (
                  <div key={c.label} className="rounded-2xl border border-[#eef2ef] bg-[#fbf9f6] px-3 py-2">
                    <p className="text-[11px] font-semibold text-[#5e716d]">{c.label}</p>
                    <p className="font-display text-sm font-bold text-[#162623]">
                      {c.val} {c.suffix}
                    </p>
                    {c.delta != null && (
                      <p className="text-[11px] font-semibold text-[#2a9d8f]">
                        {formatSigned(c.delta, c.suffix)}
                      </p>
                    )}
                  </div>
                ))}
            </div>
          )}
        </div>

        {/* Logged History List */}
        <div className="space-y-3 rounded-3xl border border-[#e6ece8] bg-white p-6 shadow-sm">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#2a9d8f]">
                Measurements
              </p>
              <h2 className="mt-1 font-display text-lg font-bold text-[#162623]">
                Entries ({series.length}{summary?.total_entries > series.length ? ` of ${summary.total_entries}` : ""})
              </h2>
            </div>
          </div>
          {series.length === 0 ? (
            <p className="text-sm text-[#5e716d]">
              {summary?.total_entries > 0
                ? "No measurements recorded in this timeframe. Switch to All to inspect older records."
                : "No measurements logged yet."}
            </p>
          ) : (
            <div className="max-h-96 space-y-2 overflow-y-auto pr-1">
              {[...series].reverse().map((log) => (
                <div
                  key={log.id}
                  className="flex items-center justify-between gap-2 rounded-xl border border-[#e6ece8] bg-[#fbf9f6] px-4 py-2.5 text-sm"
                >
                  <div className="min-w-0">
                    <p className="font-semibold text-[#162623]">
                      {log.weight} kg {log.bmi ? `· BMI ${log.bmi}` : ""}{" "}
                      {log.body_fat_pct ? `· ${log.body_fat_pct}% BF` : ""}
                    </p>
                    <p className="text-xs text-[#5e716d]">
                      {formatDate(log.recorded_at)}
                      {log.waist_cm ? ` · Waist ${log.waist_cm}cm` : ""}
                      {log.chest_cm ? ` · Chest ${log.chest_cm}cm` : ""}
                      {log.arms_cm ? ` · Arms ${log.arms_cm}cm` : ""}
                      {log.hips_cm ? ` · Hips ${log.hips_cm}cm` : ""}
                      {log.notes ? ` · ${log.notes}` : ""}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-1">
                    <button
                      type="button"
                      onClick={() => openLogModal(log)}
                      title="Edit entry"
                      className="rounded-lg p-1.5 text-[#5e716d] hover:bg-[#e3f4f1] hover:text-[#1d6e64]"
                    >
                      <FiEdit2 size={14} />
                    </button>
                    <button
                      type="button"
                      onClick={() => deleteLog(log)}
                      title="Delete entry"
                      className="rounded-lg p-1.5 text-[#5e716d] hover:bg-rose-50 hover:text-rose-600"
                    >
                      <FiTrash2 size={14} />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Goals & Progress Photos */}
      <div className="grid gap-5 lg:grid-cols-2">
        <div className="space-y-3 rounded-3xl border border-[#e6ece8] bg-white p-6 shadow-sm">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#2a9d8f]">Targets</p>
              <h2 className="mt-1 flex items-center gap-2 font-display text-lg font-bold text-[#162623]">
                <FiTarget size={16} /> Goals &amp; Target Dates
              </h2>
            </div>
            <Button type="button" size="sm" onClick={() => setGoalOpen(true)}>
              <FiPlus size={14} /> Add Goal
            </Button>
          </div>
          {goals.length === 0 ? (
            <p className="text-sm text-[#5e716d]">Set weight, strength, or visit milestones with a target date.</p>
          ) : (
            <div className="space-y-2">
              {goals.map((g) => (
                <div key={g.id} className="flex items-center justify-between gap-2 rounded-2xl border border-[#eef2ef] bg-[#fbf9f6] p-3.5">
                  <div>
                    <div className="flex items-center gap-2">
                      <p className="font-display text-sm font-bold text-[#162623]">{g.title}</p>
                      <Badge variant={g.status === "completed" ? "green" : "amber"}>{titleCase(g.status)}</Badge>
                    </div>
                    <p className="text-xs text-[#5e716d]">
                      {g.current_value} / {g.target_value} {g.unit} · Target {formatDate(g.target_date)}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => toggleGoalComplete(g)}
                    className="rounded-lg border border-[#dce6e2] bg-white px-2.5 py-1 text-xs font-bold text-[#1d6e64] hover:bg-[#e3f4f1]"
                  >
                    <FiCheck size={13} className="inline mr-1" />
                    {g.status === "completed" ? "Reopen" : "Complete"}
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="space-y-3 rounded-3xl border border-[#e6ece8] bg-white p-6 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#c8563a]">Visual Check-Ins</p>
              <h2 className="mt-1 flex items-center gap-2 font-display text-lg font-bold text-[#162623]">
                <FiCamera size={16} /> Progress Photos ({photos.length})
              </h2>
            </div>
            <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-[#2a9d8f] px-3.5 py-2 text-xs font-bold text-white hover:bg-[#21867a]">
              <FiCamera size={13} /> {uploadingPhoto ? "Uploading..." : "Upload Photo"}
              <input type="file" accept="image/*" onChange={handlePhotoUpload} className="hidden" disabled={uploadingPhoto} />
            </label>
          </div>
          <Field
            label="Photo caption (optional)"
            value={photoCaption}
            onChange={(e) => setPhotoCaption(e.target.value)}
            placeholder="Week 4 check-in"
          />
          {photos.length === 0 ? (
            <p className="text-sm text-[#5e716d]">Upload physique check-in photos over time.</p>
          ) : (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              {photos.map((ph) => (
                <div key={ph.id} className="group relative overflow-hidden rounded-2xl border border-[#e6ece8] bg-[#fbf9f6]">
                  <img src={ph.image_url} alt={ph.caption || "Progress"} className="h-32 w-full object-cover" />
                  <div className="p-2 text-[11px]">
                    <p className="truncate font-semibold text-[#162623]">{ph.caption || formatDate(ph.taken_at)}</p>
                    <p className="text-[#7a8b87]">{formatDate(ph.taken_at)}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => deletePhoto(ph.id)}
                    className="absolute right-1.5 top-1.5 rounded-full bg-white/90 p-1.5 text-rose-600 shadow"
                    title="Delete photo"
                  >
                    <FiTrash2 size={12} />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {goalOpen && (
        <Modal title="New Personal Goal" eyebrow="Progress Target" onClose={() => setGoalOpen(false)} size="sm">
          <form onSubmit={handleSaveGoal} className="space-y-3">
            <Field label="Goal Title *" value={goalForm.title} onChange={(e) => setGoalForm((p) => ({ ...p, title: e.target.value }))} required placeholder="Bench 80kg / Reach 72kg" />
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Current Value" type="number" step="0.1" value={goalForm.current_value} onChange={(e) => setGoalForm((p) => ({ ...p, current_value: e.target.value }))} />
              <Field label="Target Value *" type="number" step="0.1" value={goalForm.target_value} onChange={(e) => setGoalForm((p) => ({ ...p, target_value: e.target.value }))} required />
              <Field label="Unit" value={goalForm.unit} onChange={(e) => setGoalForm((p) => ({ ...p, unit: e.target.value }))} placeholder="kg / % / reps" />
              <Field label="Target Date *" type="date" value={goalForm.target_date} onChange={(e) => setGoalForm((p) => ({ ...p, target_date: e.target.value }))} required />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="secondary" onClick={() => setGoalOpen(false)}>Cancel</Button>
              <Button type="submit">Save Goal</Button>
            </div>
          </form>
        </Modal>
      )}

      {logOpen && (
        <Modal
          title={editingId != null ? "Edit measurement entry" : "Log body measurements"}
          eyebrow="Progress Tracking"
          onClose={() => {
            setLogOpen(false);
            setEditingId(null);
          }}
          size="md"
        >
          <form onSubmit={handleSaveLog} className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <Field
                label="Date"
                type="date"
                value={form.recorded_at}
                onChange={(e) => setForm((p) => ({ ...p, recorded_at: e.target.value }))}
                required
              />
              <Field
                label="Weight (kg) *"
                type="number"
                step="0.1"
                value={form.weight}
                onChange={(e) => setForm((p) => ({ ...p, weight: e.target.value }))}
                required
              />
              <Field
                label="Height (cm)"
                type="number"
                step="0.1"
                value={form.height}
                onChange={(e) => setForm((p) => ({ ...p, height: e.target.value }))}
              />
              <Field
                label="Body fat (%)"
                type="number"
                step="0.1"
                value={form.body_fat_pct}
                onChange={(e) => setForm((p) => ({ ...p, body_fat_pct: e.target.value }))}
              />
              <Field
                label="Chest (cm)"
                type="number"
                step="0.1"
                value={form.chest_cm}
                onChange={(e) => setForm((p) => ({ ...p, chest_cm: e.target.value }))}
              />
              <Field
                label="Waist (cm)"
                type="number"
                step="0.1"
                value={form.waist_cm}
                onChange={(e) => setForm((p) => ({ ...p, waist_cm: e.target.value }))}
              />
              <Field
                label="Hips (cm)"
                type="number"
                step="0.1"
                value={form.hips_cm}
                onChange={(e) => setForm((p) => ({ ...p, hips_cm: e.target.value }))}
              />
              <Field
                label="Arms (cm)"
                type="number"
                step="0.1"
                value={form.arms_cm}
                onChange={(e) => setForm((p) => ({ ...p, arms_cm: e.target.value }))}
              />
            </div>
            <Field
              label="Notes"
              value={form.notes}
              onChange={(e) => setForm((p) => ({ ...p, notes: e.target.value }))}
              placeholder="Morning fasted weigh-in"
            />
            <div className="flex justify-end gap-2">
              <Button
                type="button"
                variant="secondary"
                onClick={() => {
                  setLogOpen(false);
                  setEditingId(null);
                }}
              >
                Cancel
              </Button>
              <Button type="submit" loading={saving}>
                {editingId != null ? "Update measurement" : "Save measurement"}
              </Button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
}

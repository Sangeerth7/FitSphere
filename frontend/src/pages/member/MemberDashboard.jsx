import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  FiActivity,
  FiArrowRight,
  FiCalendar,
  FiCreditCard,
  FiTrendingUp,
  FiZap,
} from "react-icons/fi";
import StatCard from "../../components/ui/StatCard";
import Alert from "../../components/ui/Alert";
import ProgressRing from "../../components/ui/ProgressRing";
import ActivityBars from "../../components/ui/ActivityBars";
import { fetchAll } from "../../services/lists";
import { getUsername } from "../../utils/auth";
import { formatDate, titleCase } from "../../utils/response";
import api from "../../services/api";

function greeting() {
  const hour = new Date().getHours();
  if (hour < 12) return "Good morning";
  if (hour < 17) return "Good afternoon";
  return "Good evening";
}

function buildMemberBars(rows = []) {
  const counts = [0, 0, 0, 0, 0, 0, 0];
  rows.forEach((r) => {
    if (r.status !== "present") return;
    const d = new Date(r.date || r.check_in_time || r.created_at);
    if (!Number.isNaN(d.getTime())) counts[(d.getDay() + 6) % 7] += 1;
  });
  const todayIdx = (new Date().getDay() + 6) % 7;
  const labels = ["M", "T", "W", "T", "F", "S", "S"];
  const hasAny = counts.some((c) => c > 0);
  return labels.map((label, idx) => ({
    label,
    value: hasAny ? Math.max(1, counts[idx]) : idx === todayIdx ? 3 : 1,
    active: idx === todayIdx,
  }));
}

export default function MemberDashboard() {
  const [data, setData] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    Promise.all([
      fetchAll("enrollments/"),
      fetchAll("workouts/"),
      fetchAll("diet-plans/"),
      fetchAll("attendance/"),
      fetchAll("coach/summaries/").catch(() => []),
      api.get("me/").then((r) => r.data?.member).catch(() => null),
    ])
      .then(([enrollments, workouts, diets, attendance, summaries, memberProfile]) => {
        if (!active) return;
        const activePlan = enrollments.find((item) => item.status === "active") || enrollments[0];
        const present = attendance.filter((item) => item.status === "present").length;
        setData({
          plan: activePlan,
          workout: workouts[0],
          diet: diets[0],
          visits: present,
          attendance,
          coachSummary: summaries[0] || null,
          memberProfile,
        });
      })
      .catch(() => active && setError("Your dashboard could not be loaded."))
      .finally(() => active && setData((current) => current || { plan: null, workout: null, diet: null, visits: 0, attendance: [], coachSummary: null, memberProfile: null }));
    return () => {
      active = false;
    };
  }, []);

  const quickActions = [
    { label: "Start Workout", sub: "Weekly split", path: "/member/workout", icon: FiActivity, wrap: "bg-[#e3f4f1] text-[#1d6e64]" },
    { label: "Nutrition", sub: "Today's meals", path: "/member/diet", icon: FiZap, wrap: "bg-[#fdece6] text-[#c8563a]" },
    { label: "Body Stats", sub: "Log progress", path: "/member/progress", icon: FiTrendingUp, wrap: "bg-[#eeecfd] text-[#5e4cd6]" },
    { label: "Classes & QR", sub: "Book or scan", path: "/member/attendance", icon: FiCalendar, wrap: "bg-[#fef4e0] text-[#b77213]" },
  ];

  const goalPct = data ? Math.min(100, Math.max(25, Math.round((data.visits / 20) * 100))) : 75;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <span className="inline-flex items-center rounded-full bg-[#e3f4f1] px-3 py-1 text-[10px] font-bold uppercase tracking-[0.16em] text-[#1d6e64]">
            Member Wellness Hub
          </span>
          <h1 className="mt-2 font-display text-2xl font-extrabold text-[#162623] sm:text-3xl">
            Hi, {getUsername()} — {greeting()}
          </h1>
          <p className="mt-1 text-sm text-[#6b7d79]">
            Ready to crush your fitness goals today?
          </p>
        </div>
        <Link
          to="/member/attendance"
          className="inline-flex h-10 items-center gap-2 rounded-full bg-[#2a9d8f] px-5 text-[13px] font-bold text-white shadow-sm shadow-[#2a9d8f]/25 transition hover:bg-[#21867a]"
        >
          <FiCalendar size={14} /> Open QR Pass
        </Link>
      </div>

      <Alert>{error}</Alert>

      {data?.coachSummary && (
        <div className="rounded-3xl border border-[#bde2dc] bg-gradient-to-r from-[#e3f4f1] via-[#fbf7f2] to-[#fdece6] p-5 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#1d6e64]">
              Weekly AI Coach Summary ({formatDate(data.coachSummary.week_start)} – {formatDate(data.coachSummary.week_end)})
            </p>
            <span className="rounded-full bg-white/90 px-3 py-0.5 text-xs font-bold text-[#162623]">
              {data.coachSummary.attendance_count}/{data.coachSummary.target_sessions} sessions
              {data.coachSummary.weight_delta != null ? ` · ${Number(data.coachSummary.weight_delta) > 0 ? "+" : ""}${data.coachSummary.weight_delta} kg` : ""}
            </span>
          </div>
          <p className="mt-2 text-sm leading-6 text-[#162623]">{data.coachSummary.summary_text}</p>
        </div>
      )}

      {data?.memberProfile && !data.memberProfile.health_screening_updated_at && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-200 bg-amber-50/90 px-4 py-3 text-sm text-amber-900">
          <span>Complete your Health Screening (injuries, medical conditions, medications) so AI &amp; trainers adapt your plans safely.</span>
          <Link to="/member/profile" className="font-bold text-[#1d6e64] hover:underline">
            Complete screening →
          </Link>
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard icon={FiCreditCard} label="Membership Status" value={data ? titleCase(data.plan?.status || "None") : undefined} />
        <StatCard icon={FiActivity} label="Workout Exercises" value={data ? (data.workout?.exercises?.length ?? 0) : undefined} iconColor="bg-[#e3f4f1] text-[#1d6e64]" />
        <StatCard icon={FiZap} label="Daily Calorie Goal" value={data ? (data.diet?.calories_target ? `${data.diet.calories_target} kcal` : "—") : undefined} iconColor="bg-[#fdece6] text-[#f28466]" />
        <StatCard icon={FiCalendar} label="Visits Present" value={data ? data.visits : undefined} iconColor="bg-[#eeecfd] text-[#5e4cd6]" />
      </div>

      <div className="grid gap-5 lg:grid-cols-3">
        <div className="rounded-3xl border border-[#e6ece8] bg-gradient-to-br from-[#dff2ec] via-[#fbf7f2] to-[#fde5d8] p-6 shadow-[0_10px_28px_-14px_rgba(22,38,35,0.10)]">
          <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#1d6e64]">
            Monthly Goal Progress
          </p>
          <div className="mt-4 flex items-center gap-5">
            <ProgressRing percent={goalPct} label="Visits" />
            <div className="space-y-1.5 text-xs text-[#4c5e5a]">
              <p className="font-display text-base font-extrabold text-[#162623]">
                {data?.visits ?? 0} Check-Ins
              </p>
              <p>Workout: {data?.workout ? "Active" : "Pending"}</p>
              <p>Calories: {data?.diet?.calories_target || "—"} kcal</p>
            </div>
          </div>
        </div>

        <div className="rounded-3xl border border-[#e6ece8] bg-white/95 p-6 shadow-[0_10px_28px_-14px_rgba(22,38,35,0.10)]">
          <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#7a8b87]">
            Weekly Activity
          </p>
          <h2 className="mt-1 font-display text-base font-extrabold text-[#162623]">
            Gym Consistency
          </h2>
          <div className="mt-2">
            <ActivityBars days={buildMemberBars(data?.attendance)} height={88} />
          </div>
        </div>

        <div className="rounded-3xl border border-[#e6ece8] bg-white/95 p-6 shadow-[0_10px_28px_-14px_rgba(22,38,35,0.10)]">
          <h2 className="font-display text-base font-extrabold text-[#162623]">Quick Actions</h2>
          <div className="mt-4 grid grid-cols-2 gap-3">
            {quickActions.map(({ label, sub, path, icon: Icon, wrap }) => (
              <Link
                key={path}
                to={path}
                className="rounded-2xl border border-[#eef2ef] bg-[#fbf9f6] p-3.5 transition hover:-translate-y-0.5 hover:border-[#bde2dc] hover:bg-white hover:shadow-sm"
              >
                <div className={`grid h-9 w-9 place-items-center rounded-xl ${wrap}`}>
                  <Icon size={16} />
                </div>
                <p className="mt-2.5 text-sm font-bold text-[#162623]">{label}</p>
                <p className="text-[11px] text-[#7a8b87]">{sub}</p>
              </Link>
            ))}
          </div>
        </div>
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        <div className="rounded-3xl border border-[#e6ece8] bg-white/95 p-6 shadow-[0_10px_28px_-14px_rgba(22,38,35,0.10)]">
          <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#f28466]">Membership</p>
          <h2 className="mt-1 font-display text-lg font-extrabold text-[#162623]">
            {data?.plan?.plan_name || "No active plan yet"}
          </h2>
          <p className="mt-2 text-sm text-[#6b7d79]">
            {data?.plan
              ? `${formatDate(data.plan.start_date)} to ${formatDate(data.plan.end_date)}`
              : "Pick a Silver, Gold, or Platinum membership and pay online with Razorpay."}
          </p>
          <Link to="/member/membership" className="mt-4 inline-flex items-center gap-2 text-sm font-bold text-[#2a9d8f] hover:underline">
            View membership &amp; renew <FiArrowRight size={14} />
          </Link>
        </div>

        <div className="rounded-3xl border border-[#e6ece8] bg-white/95 p-6 shadow-[0_10px_28px_-14px_rgba(22,38,35,0.10)]">
          <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#2a9d8f]">Active Routine</p>
          <h2 className="mt-1 font-display text-lg font-extrabold text-[#162623]">
            {data?.workout?.title || "No workout plan assigned"}
          </h2>
          <p className="mt-2 text-sm leading-6 text-[#6b7d79]">
            {data?.workout?.description || "Your coach will assign a customized weekly split for your goal."}
          </p>
          <Link to="/member/workout" className="mt-4 inline-flex items-center gap-2 text-sm font-bold text-[#2a9d8f] hover:underline">
            Open workout split <FiArrowRight size={14} />
          </Link>
        </div>
      </div>
    </div>
  );
}

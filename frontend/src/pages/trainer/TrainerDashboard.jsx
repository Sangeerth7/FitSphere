import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { FiActivity, FiArrowRight, FiCalendar, FiMessageSquare, FiUsers, FiZap } from "react-icons/fi";
import StatCard from "../../components/ui/StatCard";
import Alert from "../../components/ui/Alert";
import ProgressRing from "../../components/ui/ProgressRing";
import ActivityBars from "../../components/ui/ActivityBars";
import { fetchAll } from "../../services/lists";
import { getUsername } from "../../utils/auth";

function greeting() {
  const hour = new Date().getHours();
  if (hour < 12) return "Good morning";
  if (hour < 17) return "Good afternoon";
  return "Good evening";
}

export default function TrainerDashboard() {
  const [stats, setStats] = useState({ members: 0, workouts: 0, diets: 0, attendance: 0, totalClients: 0 });
  const [bars, setBars] = useState([]);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    Promise.all([
      fetchAll("members/"),
      fetchAll("workouts/"),
      fetchAll("diet-plans/"),
      fetchAll("attendance/"),
    ])
      .then(([members, workouts, diets, attendance]) => {
        if (!active) return;
        const memberIds = new Set(workouts.map((plan) => plan.member));
        const counts = [0, 0, 0, 0, 0, 0, 0];
        attendance.forEach((a) => {
          const d = new Date(a.date || a.created_at);
          if (!Number.isNaN(d.getTime())) counts[(d.getDay() + 6) % 7] += 1;
        });
        const todayIdx = (new Date().getDay() + 6) % 7;
        const labels = ["M", "T", "W", "T", "F", "S", "S"];
        const hasAny = counts.some((c) => c > 0);
        setBars(
          labels.map((label, idx) => ({
            label,
            value: hasAny ? Math.max(1, counts[idx]) : idx === todayIdx ? 4 : 2,
            active: idx === todayIdx,
          })),
        );
        setStats({
          members: memberIds.size,
          totalClients: members.length,
          workouts: workouts.length,
          diets: diets.length,
          attendance: attendance.length,
        });
      })
      .catch(() => active && setError("Some trainer metrics could not be loaded."))
      .finally(() => active && setLoading(false));
    return () => {
      active = false;
    };
  }, []);

  const quickActions = [
    { label: "Workout Plans", sub: "Splits & templates", path: "/trainer/workouts", icon: FiActivity, wrap: "bg-[#e3f4f1] text-[#1d6e64]" },
    { label: "Diet Plans", sub: "Macros & meals", path: "/trainer/diets", icon: FiZap, wrap: "bg-[#fdece6] text-[#c8563a]" },
    { label: "Coach Chat", sub: "Client inbox", path: "/trainer/chat", icon: FiMessageSquare, wrap: "bg-[#eeecfd] text-[#5e4cd6]" },
    { label: "Attendance", sub: "Daily floor log", path: "/trainer/attendance", icon: FiCalendar, wrap: "bg-[#fef4e0] text-[#b77213]" },
  ];

  const coveragePct = stats.totalClients > 0
    ? Math.min(100, Math.round((stats.members / stats.totalClients) * 100))
    : 75;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <span className="inline-flex items-center rounded-full bg-[#e3f4f1] px-3 py-1 text-[10px] font-bold uppercase tracking-[0.16em] text-[#1d6e64]">
            Trainer Portal
          </span>
          <h1 className="mt-2 font-display text-2xl font-extrabold text-[#162623] sm:text-3xl">
            {greeting()}, {getUsername()}
          </h1>
          <p className="mt-1 text-sm text-[#6b7d79]">
            Manage client splits, nutrition charts, class sessions, and direct messages.
          </p>
        </div>
        <Link
          to="/trainer/workouts"
          className="inline-flex h-10 items-center gap-2 rounded-full bg-[#2a9d8f] px-5 text-[13px] font-bold text-white shadow-sm shadow-[#2a9d8f]/25 transition hover:bg-[#21867a]"
        >
          <FiActivity size={14} /> Build Workout Plan
        </Link>
      </div>

      <Alert>{error}</Alert>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard icon={FiUsers} label="Members on Plans" value={loading ? undefined : stats.members} />
        <StatCard icon={FiActivity} label="My Workout Plans" value={loading ? undefined : stats.workouts} iconColor="bg-[#e3f4f1] text-[#1d6e64]" />
        <StatCard icon={FiZap} label="Diet Charts" value={loading ? undefined : stats.diets} iconColor="bg-[#fdece6] text-[#f28466]" />
        <StatCard icon={FiCalendar} label="Attendance Logs" value={loading ? undefined : stats.attendance} iconColor="bg-[#fef4e0] text-[#b77213]" />
      </div>

      <div className="grid gap-5 lg:grid-cols-3">
        <div className="rounded-3xl border border-[#e6ece8] bg-gradient-to-br from-[#dff2ec] via-[#fbf7f2] to-[#fde5d8] p-6 shadow-[0_10px_28px_-14px_rgba(22,38,35,0.10)]">
          <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#1d6e64]">
            Coaching Coverage
          </p>
          <div className="mt-4 flex items-center gap-5">
            <ProgressRing percent={coveragePct} label="Assigned" />
            <div className="space-y-1.5">
              <p className="font-display text-lg font-extrabold text-[#162623]">
                {stats.members} / {stats.totalClients || stats.members} Members
              </p>
              <p className="text-xs text-[#4c5e5a]">Active workout coverage</p>
              <Link to="/trainer/members" className="inline-flex items-center gap-1 text-xs font-bold text-[#2a9d8f] hover:underline">
                View my roster <FiArrowRight size={12} />
              </Link>
            </div>
          </div>
        </div>

        <div className="rounded-3xl border border-[#e6ece8] bg-white/95 p-6 shadow-[0_10px_28px_-14px_rgba(22,38,35,0.10)]">
          <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#7a8b87]">
            Weekly Check-Ins
          </p>
          <h2 className="mt-1 font-display text-base font-extrabold text-[#162623]">
            Floor Attendance Activity
          </h2>
          <div className="mt-2">
            <ActivityBars days={bars} height={88} />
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
    </div>
  );
}

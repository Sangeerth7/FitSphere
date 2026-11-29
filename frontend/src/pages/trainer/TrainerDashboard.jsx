import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { FiActivity, FiArrowRight, FiCalendar, FiUsers, FiZap } from "react-icons/fi";
import StatCard from "../../components/ui/StatCard";
import Alert from "../../components/ui/Alert";
import { fetchAll } from "../../services/lists";
import { getUsername } from "../../utils/auth";

function greeting() {
  const hour = new Date().getHours();
  if (hour < 12) return "Good morning";
  if (hour < 17) return "Good afternoon";
  return "Good evening";
}

export default function TrainerDashboard() {
  const [stats, setStats] = useState({ members: 0, workouts: 0, diets: 0, attendance: 0 });
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    Promise.all([
      fetchAll("workouts/"),
      fetchAll("diet-plans/"),
      fetchAll("attendance/"),
    ])
      .then(([workouts, diets, attendance]) => {
        if (!active) return;
        const memberIds = new Set(workouts.map((plan) => plan.member));
        setStats({
          members: memberIds.size,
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

  const links = [
    { label: "Review members and generate a plan", path: "/trainer/members", icon: FiUsers },
    { label: "Open workout plans", path: "/trainer/workouts", icon: FiActivity },
    { label: "Open diet plans", path: "/trainer/diets", icon: FiZap },
    { label: "Mark attendance", path: "/trainer/attendance", icon: FiCalendar },
  ];

  return (
    <div className="space-y-7">
      <div>
        <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-[#3a7c59]">Trainer portal</p>
        <h1 className="mt-1.5 font-display text-2xl font-bold text-[#1a2e1f] sm:text-3xl">
          {greeting()}, {getUsername()}.
        </h1>
        <p className="mt-1 text-sm text-[#6b7f72]">Plans you create are tied to your trainer profile. Diet plans are shared with the coaching team.</p>
      </div>
      <Alert>{error}</Alert>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard icon={FiUsers} label="Members on my plans" value={loading ? undefined : stats.members} />
        <StatCard icon={FiActivity} label="My workout plans" value={loading ? undefined : stats.workouts} iconColor="bg-[#eef6f1] text-[#2d6347]" />
        <StatCard icon={FiZap} label="Diet plans" value={loading ? undefined : stats.diets} iconColor="bg-amber-50 text-amber-700" />
        <StatCard icon={FiCalendar} label="Attendance records" value={loading ? undefined : stats.attendance} iconColor="bg-sky-50 text-sky-700" />
      </div>
      <div className="rounded-2xl border border-[#e8ede9] bg-white p-6 shadow-sm">
        <h2 className="font-display text-base font-bold text-[#1a2e1f]">Today’s coaching desk</h2>
        <div className="mt-4 grid gap-2 sm:grid-cols-2">
          {links.map(({ label, path, icon: Icon }) => (
            <Link key={path} to={path} className="flex items-center justify-between rounded-xl border border-[#f0f5f1] px-4 py-3 text-sm font-semibold text-[#4a5c4f] transition hover:border-[#c0deca] hover:bg-[#f7faf7]">
              <span className="flex items-center gap-2"><Icon size={15} className="text-[#3a7c59]" />{label}</span>
              <FiArrowRight size={14} className="text-[#8fa898]" />
            </Link>
          ))}
        </div>
      </div>
    </div>
  );
}

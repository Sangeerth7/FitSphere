import { useEffect, useState } from "react";
import {
  FiActivity,
  FiArrowRight,
  FiBarChart2,
  FiCalendar,
  FiCreditCard,
  FiUsers,
  FiUserCheck,
  FiZap,
} from "react-icons/fi";
import { Link } from "react-router-dom";
import api from "../services/api";
import ActivityBars from "../components/ui/ActivityBars";
import Alert from "../components/ui/Alert";
import ProgressRing from "../components/ui/ProgressRing";
import StatCard from "../components/ui/StatCard";
import { getUsername } from "../utils/auth";
import { getRows } from "../utils/response";

const statConfig = [
  { key: "members", label: "Total Members", icon: FiUsers, iconColor: "bg-[#e3f4f1] text-[#2a9d8f]" },
  { key: "trainers", label: "Active Trainers", icon: FiUserCheck, iconColor: "bg-[#eeecfd] text-[#5e4cd6]" },
  { key: "plans", label: "Membership Plans", icon: FiActivity, iconColor: "bg-[#fdece6] text-[#f28466]" },
  { key: "attendance", label: "Attendance Logs", icon: FiCalendar, iconColor: "bg-[#fef4e0] text-[#b77213]" },
];

const quickTiles = [
  { label: "Members", sub: "Profiles & QR", path: "/members", icon: FiUsers, wrap: "bg-[#e3f4f1] text-[#1d6e64]" },
  { label: "QR Kiosk", sub: "Scan check-ins", path: "/attendance", icon: FiCalendar, wrap: "bg-[#fdece6] text-[#c8563a]" },
  { label: "Classes", sub: "Group schedule", path: "/sessions", icon: FiActivity, wrap: "bg-[#eeecfd] text-[#5e4cd6]" },
  { label: "Reports", sub: "CSV & Revenue", path: "/reports", icon: FiBarChart2, wrap: "bg-[#fef4e0] text-[#b77213]" },
];

const weekdayLabels = ["M", "T", "W", "T", "F", "S", "S"];

function buildWeeklyBars(rows = []) {
  const counts = [0, 0, 0, 0, 0, 0, 0];
  rows.forEach((r) => {
    const raw = r.date || r.check_in_time || r.created_at;
    if (!raw) return;
    const d = new Date(raw);
    if (!Number.isNaN(d.getTime())) {
      const idx = (d.getDay() + 6) % 7;
      counts[idx] += 1;
    }
  });
  const todayIdx = (new Date().getDay() + 6) % 7;
  const max = Math.max(...counts);
  return weekdayLabels.map((label, idx) => ({
    label,
    value: max === 0 ? (idx === todayIdx ? 4 : 1) : Math.max(1, counts[idx]),
    active: idx === todayIdx,
  }));
}

function getGreeting() {
  const h = new Date().getHours();
  if (h < 12) return "Good morning";
  if (h < 17) return "Good afternoon";
  return "Good evening";
}

export default function Dashboard() {
  const [counts, setCounts] = useState({});
  const [attendanceRows, setAttendanceRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const username = getUsername();

  useEffect(() => {
    let active = true;
    const endpoints = statConfig.map((s) => s.key);
    Promise.all(endpoints.map((ep) => api.get(`${ep}/`)))
      .then((responses) => {
        if (!active) return;
        const rowsList = responses.map((res) => getRows(res.data));
        setCounts(Object.fromEntries(rowsList.map((rows, i) => [endpoints[i], rows.length])));
        setAttendanceRows(rowsList[3] || []);
      })
      .catch(() => active && setError("Some dashboard metrics could not be loaded."))
      .finally(() => active && setLoading(false));
    return () => {
      active = false;
    };
  }, []);

  const presentCount = attendanceRows.filter((r) => r.status === "present").length;
  const attendancePct = attendanceRows.length
    ? Math.round((presentCount / attendanceRows.length) * 100)
    : 82;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <span className="inline-flex items-center rounded-full bg-[#e3f4f1] px-3 py-1 text-[10px] font-bold uppercase tracking-[0.16em] text-[#1d6e64]">
            Admin Overview
          </span>
          <h1 className="mt-2 font-display text-2xl font-extrabold text-[#162623] sm:text-3xl">
            {getGreeting()}, {username}
          </h1>
          <p className="mt-1 text-sm text-[#6b7d79]">
            Live gym operations, attendance pulse, group schedules, and revenue health.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link
            to="/sessions"
            className="inline-flex h-10 items-center gap-2 rounded-full bg-[#2a9d8f] px-5 text-[13px] font-bold text-white shadow-sm shadow-[#2a9d8f]/25 transition hover:bg-[#21867a]"
          >
            <FiCalendar size={14} /> Classes &amp; Sessions
          </Link>
          <Link
            to="/reports"
            className="inline-flex h-10 items-center gap-2 rounded-full bg-[#f28466] px-5 text-[13px] font-bold text-white shadow-sm shadow-[#f28466]/25 transition hover:bg-[#e36f50]"
          >
            <FiBarChart2 size={14} /> Reports &amp; CSV
          </Link>
        </div>
      </div>

      <Alert variant="warning">{error}</Alert>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {statConfig.map(({ key, label, icon, iconColor }) => (
          <StatCard
            key={key}
            icon={icon}
            label={label}
            value={loading ? undefined : counts[key] ?? 0}
            iconColor={iconColor}
          />
        ))}
      </div>

      <div className="grid gap-5 lg:grid-cols-3">
        <div className="relative overflow-hidden rounded-3xl border border-[#e6ece8] bg-gradient-to-br from-[#dff2ec] via-[#fbf7f2] to-[#fde5d8] p-6 shadow-[0_10px_28px_-14px_rgba(22,38,35,0.10)]">
          <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#1d6e64]">
            Floor Attendance Pulse
          </p>
          <div className="mt-4 flex items-center gap-5">
            <ProgressRing percent={attendancePct} label="Present" />
            <div className="space-y-1.5">
              <p className="font-display text-lg font-extrabold text-[#162623]">
                {presentCount} Check-Ins
              </p>
              <p className="text-xs text-[#4c5e5a]">
                Out of {attendanceRows.length || 0} recent floor logs
              </p>
              <Link
                to="/attendance"
                className="inline-flex items-center gap-1 text-xs font-bold text-[#2a9d8f] hover:underline"
              >
                Open QR Kiosk <FiArrowRight size={12} />
              </Link>
            </div>
          </div>
        </div>

        <div className="rounded-3xl border border-[#e6ece8] bg-white/95 p-6 shadow-[0_10px_28px_-14px_rgba(22,38,35,0.10)]">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#7a8b87]">
                Weekly Activity
              </p>
              <h2 className="mt-1 font-display text-base font-extrabold text-[#162623]">
                Gym Traffic (Mon–Sun)
              </h2>
            </div>
            <FiZap size={16} className="text-[#f28466]" />
          </div>
          <div className="mt-2">
            <ActivityBars days={buildWeeklyBars(attendanceRows)} height={88} />
          </div>
        </div>

        <div className="rounded-3xl border border-[#e6ece8] bg-white/95 p-6 shadow-[0_10px_28px_-14px_rgba(22,38,35,0.10)]">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-base font-extrabold text-[#162623]">Quick Actions</h2>
            <FiCreditCard size={15} className="text-[#2a9d8f]" />
          </div>
          <div className="mt-4 grid grid-cols-2 gap-3">
            {quickTiles.map(({ label, sub, path, icon: Icon, wrap }) => (
              <Link
                key={path}
                to={path}
                className="group rounded-2xl border border-[#eef2ef] bg-[#fbf9f6] p-3.5 transition hover:-translate-y-0.5 hover:border-[#bde2dc] hover:bg-white hover:shadow-sm"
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

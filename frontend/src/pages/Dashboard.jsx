import { useEffect, useState } from "react";
import {
  FiActivity,
  FiBarChart2,
  FiCalendar,
  FiCreditCard,
  FiUsers,
  FiUserCheck,
  FiZap,
  FiArrowRight,
} from "react-icons/fi";
import { Link } from "react-router-dom";
import api from "../services/api";
import StatCard from "../components/ui/StatCard";
import { getUsername, getRole } from "../utils/auth";
import { getRows } from "../utils/response";

const statConfig = [
  { key: "members",    label: "Total Members",      icon: FiUsers,     iconColor: "bg-[#0f3a37] text-[#14b8a6]" },
  { key: "trainers",   label: "Trainers",            icon: FiUserCheck, iconColor: "bg-[#1a2800] text-amber-400" },
  { key: "plans",      label: "Active Plans",        icon: FiActivity,  iconColor: "bg-[#0a1a2e] text-sky-400" },
  { key: "attendance", label: "Attendance Records",  icon: FiCalendar,  iconColor: "bg-[#2d0a2e] text-rose-400" },
];

const quickLinks = [
  { label: "Review member profiles",   path: "/members",     icon: FiUsers },
  { label: "Check today's attendance", path: "/attendance",  icon: FiCalendar },
  { label: "Classes & session slots",  path: "/sessions",    icon: FiCalendar },
  { label: "View enrollments",         path: "/enrollments", icon: FiCreditCard },
  { label: "Reports & CSV exports",    path: "/reports",     icon: FiBarChart2 },
];

function getGreeting() {
  const h = new Date().getHours();
  if (h < 12) return "Good morning";
  if (h < 17) return "Good afternoon";
  return "Good evening";
}

export default function Dashboard() {
  const [counts, setCounts] = useState({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const username = getUsername();
  const role = getRole();

  useEffect(() => {
    const endpoints = statConfig.map((s) => s.key);
    Promise.all(endpoints.map((ep) => api.get(`${ep}/`)))
      .then((responses) => {
        setCounts(
          Object.fromEntries(
            responses.map((res, i) => [endpoints[i], getRows(res.data).length])
          )
        );
      })
      .catch(() => setError("Some dashboard metrics could not be loaded."))
      .finally(() => setLoading(false));
  }, []);

  return (
    <div className="space-y-7">
      {/* Page header */}
      <div>
        <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-[#14b8a6]">
          Overview
        </p>
        <h1 className="mt-1.5 font-display text-2xl font-bold text-[#f0f4f8] sm:text-3xl">
          {getGreeting()}, {username}.
        </h1>
        <p className="mt-1 text-sm text-[#4d6075]">
          Here is the current pulse of your gym operations.
        </p>
      </div>

      {/* Error */}
      {error && (
        <div className="flex items-start gap-3 rounded-xl border border-amber-900/50 bg-amber-950/30 px-4 py-3 text-sm text-amber-300">
          <span className="mt-0.5 h-2 w-2 shrink-0 rounded-full bg-amber-500" />
          {error}
        </div>
      )}

      {/* Stat cards */}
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

      {/* Lower grid */}
      <div className="grid gap-5 lg:grid-cols-[1.5fr_1fr]">
        {/* FitSphere Intelligence panel */}
        <div className="relative overflow-hidden rounded-2xl border border-[#1e2a3a] bg-[#0d1520] p-7">
          {/* Background accent */}
          <div className="pointer-events-none absolute -right-16 -top-16 h-48 w-48 rounded-full bg-[#14b8a6]/5 blur-3xl" />
          <div
            className="pointer-events-none absolute inset-0 opacity-[0.025]"
            style={{
              backgroundImage: "radial-gradient(circle, #14b8a6 1px, transparent 1px)",
              backgroundSize: "24px 24px",
            }}
          />

          <div className="relative">
            <div className="flex items-center gap-2.5">
              <div className="grid h-8 w-8 place-items-center rounded-lg bg-[#14b8a6]/15 text-[#14b8a6]">
                <FiZap size={16} />
              </div>
              <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-[#14b8a6]">
                FitSphere Operations
              </p>
            </div>

            <h2 className="mt-4 font-display text-2xl font-bold leading-snug text-[#f0f4f8]">
              Run classes, check-ins, and revenue in one place.
            </h2>
            <p className="mt-3 max-w-lg text-sm leading-6 text-[#4d6075]">
              Schedule group sessions across trainers, track QR attendance logs, verify
              payments, and export accounting-ready CSV reports while trainers manage
              member workouts and nutrition.
            </p>

            <div className="mt-6 flex flex-wrap gap-3">
              <Link
                to="/sessions"
                className="inline-flex items-center gap-2 rounded-xl bg-[#14b8a6] px-4 py-2.5 text-sm font-bold text-white shadow-lg shadow-teal-900/30 transition hover:bg-[#0d9488]"
              >
                <FiCalendar size={15} /> Sessions & Classes
              </Link>
              <Link
                to="/reports"
                className="inline-flex items-center gap-2 rounded-xl border border-[#1e2a3a] bg-[#141c26] px-4 py-2.5 text-sm font-semibold text-[#8fa3b8] transition hover:border-[#253347] hover:text-[#f0f4f8]"
              >
                <FiBarChart2 size={15} /> Reports & CSV
              </Link>
            </div>
          </div>
        </div>

        {/* Quick links */}
        <div className="rounded-2xl border border-[#1e2a3a] bg-[#141c26] p-6">
          <div className="flex items-center gap-2.5 border-b border-[#1e2a3a] pb-4">
            <FiCreditCard size={15} className="text-[#14b8a6]" />
            <h2 className="font-display text-base font-bold text-[#f0f4f8]">Quick access</h2>
          </div>

          <nav className="mt-4 space-y-1">
            {quickLinks
              .filter(({ path }) => path !== "/plans" || role === "admin")
              .map(({ label, path, icon: Icon }) => (
                <Link
                  key={path}
                  to={path}
                  className="flex items-center justify-between rounded-xl px-3 py-2.5 text-sm text-[#4d6075] transition hover:bg-[#1a2233] hover:text-[#8fa3b8] group"
                >
                  <div className="flex items-center gap-2.5">
                    <Icon size={14} className="text-[#2d4057] group-hover:text-[#14b8a6]" />
                    {label}
                  </div>
                  <FiArrowRight size={13} className="opacity-0 group-hover:opacity-100 transition text-[#14b8a6]" />
                </Link>
              ))}
          </nav>
        </div>
      </div>
    </div>
  );
}

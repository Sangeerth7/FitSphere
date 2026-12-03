import { useEffect, useState } from "react";
import { FiBell, FiKey, FiMenu } from "react-icons/fi";
import { Link, useLocation } from "react-router-dom";
import api from "../services/api";
import { getRole, getUsername } from "../utils/auth";
import Modal from "./ui/Modal";
import { ChangePasswordForm } from "./ChangePasswordCard";

const routeLabels = [
  ["/trainer/notifications", "Notifications"],
  ["/trainer/sessions", "Sessions & PT"],
  ["/trainer/chat", "Coach Chat"],
  ["/trainer/members", "My Members"],
  ["/trainer/workouts", "Workouts"],
  ["/trainer/diets", "Diet Plans"],
  ["/trainer/attendance", "Attendance"],
  ["/trainer/profile", "Profile"],
  ["/trainer", "Dashboard"],
  ["/member/notifications", "Notifications"],
  ["/member/sessions", "Classes & PT"],
  ["/member/chat", "Coach Chat"],
  ["/member/membership", "My Membership"],
  ["/member/workout", "My Workout"],
  ["/member/diet", "My Diet"],
  ["/member/attendance", "My Attendance"],
  ["/member/progress", "My Progress"],
  ["/member/profile", "Profile"],
  ["/member", "Dashboard"],
  ["/notifications", "Notifications"],
  ["/reports", "Reports & CSV"],
  ["/sessions", "Sessions & Classes"],
  ["/members", "Members"],
  ["/trainers", "Trainers"],
  ["/plans", "Membership Plans"],
  ["/enrollments", "Enrollments"],
  ["/payments", "Payments"],
  ["/attendance", "Attendance"],
];

function pageLabel(pathname) {
  if (pathname === "/") return "Dashboard";
  const match = routeLabels.find(([path]) => pathname === path);
  return match?.[1] ?? "FitSphere";
}

export default function Navbar({ onMenu }) {
  const username = getUsername();
  const role = getRole();
  const location = useLocation();
  const [pwOpen, setPwOpen] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);

  useEffect(() => {
    let active = true;
    api
      .get("notifications/unread-count/")
      .then(({ data }) => {
        if (active && typeof data?.unread_count === "number") {
          setUnreadCount(data.unread_count);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [location.pathname]);

  const notificationsPath =
    role === "trainer"
      ? "/trainer/notifications"
      : role === "member"
        ? "/member/notifications"
        : "/notifications";

  return (
    <>
    <header className="flex h-16 shrink-0 items-center justify-between border-b border-[#e6ece8] bg-white/80 px-4 backdrop-blur-md sm:px-6">
      <div className="flex items-center gap-3">
        <button
          className="rounded-xl p-2 text-[#4c5e5a] transition hover:bg-[#f2efe9] hover:text-[#162623] lg:hidden"
          onClick={onMenu}
          aria-label="Open navigation"
        >
          <FiMenu size={20} />
        </button>
        <div className="hidden items-center gap-2 text-sm sm:flex">
          <span className="text-[#7a8b87]">FitSphere</span>
          <span className="text-[#cfe0dc]">/</span>
          <span className="font-display font-bold text-[#162623]">{pageLabel(location.pathname)}</span>
        </div>
      </div>

      <div className="flex items-center gap-2.5">
        <Link
          to={notificationsPath}
          title="Notifications"
          className="relative inline-flex h-9 w-9 items-center justify-center rounded-full border border-[#dce6e2] bg-white text-[#4c5e5a] transition hover:bg-[#f2f7f5]"
        >
          <FiBell size={15} />
          {unreadCount > 0 && (
            <span className="absolute -right-1 -top-1 inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-[#f28466] px-1 text-[10px] font-bold text-white shadow-sm">
              {unreadCount > 9 ? "9+" : unreadCount}
            </span>
          )}
        </Link>
        <button
          type="button"
          onClick={() => setPwOpen(true)}
          title="Change password"
          className="inline-flex h-9 items-center gap-1.5 rounded-full border border-[#dce6e2] bg-white px-3 text-xs font-semibold text-[#4c5e5a] transition hover:bg-[#f2f7f5]"
        >
          <FiKey size={13} /> <span className="hidden sm:inline">Password</span>
        </button>
        <span className="hidden rounded-full border border-[#bde2dc] bg-[#e3f4f1] px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-[#1d6e64] sm:inline-flex">
          {role || "guest"}
        </span>
        <div className="flex items-center gap-2">
          <p className="hidden text-[13px] font-bold text-[#162623] sm:block">{username}</p>
          <div className="grid h-9 w-9 place-items-center rounded-full bg-gradient-to-br from-[#2a9d8f] to-[#f28466] text-[13px] font-bold text-white">
            {username.slice(0, 1).toUpperCase()}
          </div>
        </div>
      </div>
    </header>
    {pwOpen && (
      <Modal title="Change password" eyebrow="Account Security" onClose={() => setPwOpen(false)} size="sm">
        <ChangePasswordForm />
      </Modal>
    )}
    </>
  );
}

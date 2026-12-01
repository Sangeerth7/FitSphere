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
  ["/workouts", "Workout Plans"],
  ["/diets", "Diet Plans"],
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
    <header className="flex h-16 shrink-0 items-center justify-between border-b border-[#e8ede9] bg-white px-4 sm:px-6">
      <div className="flex items-center gap-3">
        <button
          className="rounded-lg p-2 text-[#6b7f72] transition hover:bg-[#f5f7f5] hover:text-[#1a2e1f] lg:hidden"
          onClick={onMenu}
          aria-label="Open navigation"
        >
          <FiMenu size={20} />
        </button>
        <div className="hidden items-center gap-2 text-sm sm:flex">
          <span className="text-[#8fa898]">FitSphere</span>
          <span className="text-[#d1ddd3]">/</span>
          <span className="font-semibold text-[#1a2e1f]">{pageLabel(location.pathname)}</span>
        </div>
      </div>

      <div className="flex items-center gap-3">
        <Link
          to={notificationsPath}
          title="Notifications"
          className="relative inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#d1ddd3] bg-white text-[#4a5c4f] transition hover:bg-[#f5f7f5]"
        >
          <FiBell size={15} />
          {unreadCount > 0 && (
            <span className="absolute -right-1.5 -top-1.5 inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-rose-500 px-1 text-[10px] font-bold text-white">
              {unreadCount > 9 ? "9+" : unreadCount}
            </span>
          )}
        </Link>
        <button
          type="button"
          onClick={() => setPwOpen(true)}
          title="Change password"
          className="inline-flex items-center gap-1.5 rounded-lg border border-[#d1ddd3] bg-white px-2.5 py-1 text-xs font-semibold text-[#4a5c4f] transition hover:bg-[#f5f7f5]"
        >
          <FiKey size={13} /> <span className="hidden sm:inline">Password</span>
        </button>
        <span className="hidden rounded-full border border-[#d1ddd3] bg-[#f5f7f5] px-2.5 py-1 text-[11px] font-bold uppercase tracking-wider text-[#3a7c59] sm:inline-flex">
          {role || "guest"}
        </span>
        <div className="flex items-center gap-2">
          <p className="hidden text-[13px] font-semibold text-[#1a2e1f] sm:block">{username}</p>
          <div className="grid h-8 w-8 place-items-center rounded-full bg-[#e8f5ee] text-[13px] font-bold text-[#3a7c59]">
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

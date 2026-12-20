import { NavLink, useNavigate } from "react-router-dom";
import {
  FiActivity,
  FiBarChart2,
  FiBell,
  FiCalendar,
  FiCreditCard,
  FiGrid,
  FiHeart,
  FiLogOut,
  FiMessageSquare,
  FiTrendingUp,
  FiUser,
  FiUsers,
  FiUserCheck,
  FiZap,
} from "react-icons/fi";
import { getRole, getUsername, logout } from "../utils/auth";

const adminNav = [
  { label: "Dashboard", path: "/", icon: FiGrid, group: "main" },
  { label: "Members", path: "/members", icon: FiUsers, group: "main" },
  { label: "Trainers", path: "/trainers", icon: FiUserCheck, group: "main" },
  { label: "Membership Plans", path: "/plans", icon: FiBarChart2, group: "main" },
  { label: "Enrollments", path: "/enrollments", icon: FiHeart, group: "operations" },
  { label: "Payments", path: "/payments", icon: FiCreditCard, group: "operations" },
  { label: "Attendance", path: "/attendance", icon: FiCalendar, group: "operations" },
  { label: "Sessions & Classes", path: "/sessions", icon: FiCalendar, group: "operations" },
  { label: "Reports & CSV", path: "/reports", icon: FiBarChart2, group: "operations" },
  { label: "Churn & Birthdays", path: "/retention", icon: FiTrendingUp, group: "operations" },
  { label: "Challenges & Reviews", path: "/engagement", icon: FiHeart, group: "operations" },
  { label: "Notifications", path: "/notifications", icon: FiBell, group: "operations" },
];

const trainerNav = [
  { label: "Dashboard", path: "/trainer", icon: FiGrid, group: "portal" },
  { label: "My Members", path: "/trainer/members", icon: FiUsers, group: "portal" },
  { label: "Workouts", path: "/trainer/workouts", icon: FiActivity, group: "portal" },
  { label: "Diet Plans", path: "/trainer/diets", icon: FiZap, group: "portal" },
  { label: "Attendance", path: "/trainer/attendance", icon: FiCalendar, group: "portal" },
  { label: "Sessions & PT", path: "/trainer/sessions", icon: FiCalendar, group: "portal" },
  { label: "Coach Chat", path: "/trainer/chat", icon: FiMessageSquare, group: "account" },
  { label: "Challenges & Ratings", path: "/trainer/engagement", icon: FiHeart, group: "account" },
  { label: "Notifications", path: "/trainer/notifications", icon: FiBell, group: "account" },
  { label: "Profile", path: "/trainer/profile", icon: FiUser, group: "account" },
];

const memberNav = [
  { label: "Dashboard", path: "/member", icon: FiGrid, group: "portal" },
  { label: "My Membership", path: "/member/membership", icon: FiCreditCard, group: "portal" },
  { label: "My Workout", path: "/member/workout", icon: FiActivity, group: "portal" },
  { label: "My Diet", path: "/member/diet", icon: FiZap, group: "portal" },
  { label: "My Attendance", path: "/member/attendance", icon: FiCalendar, group: "portal" },
  { label: "Classes & PT", path: "/member/sessions", icon: FiCalendar, group: "portal" },
  { label: "Coach Chat", path: "/member/chat", icon: FiMessageSquare, group: "portal" },
  { label: "My Progress", path: "/member/progress", icon: FiTrendingUp, group: "portal" },
  { label: "Badges & Challenges", path: "/member/engagement", icon: FiHeart, group: "portal" },
  { label: "Notifications", path: "/member/notifications", icon: FiBell, group: "account" },
  { label: "Profile", path: "/member/profile", icon: FiUser, group: "account" },
];

const groupLabels = {
  main: "Management",
  operations: "Operations",
  portal: "My portal",
  account: "Account",
};

function NavGroup({ label, items }) {
  if (!items.length) return null;
  return (
    <div className="mb-5">
      <p className="mb-2 px-3 text-[10px] font-bold uppercase tracking-[0.18em] text-[#8ea09c]">
        {label}
      </p>
      <nav className="space-y-1">
        {items.map(({ label: itemLabel, path, icon: Icon }) => (
          <NavLink
            key={path}
            to={path}
            end={path === "/" || path === "/trainer" || path === "/member"}
            className={({ isActive }) =>
              `group flex items-center gap-3 rounded-2xl px-3 py-2.5 text-[13px] font-semibold transition-all duration-150 ${
                isActive
                  ? "bg-gradient-to-r from-[#2a9d8f] to-[#23887b] text-white shadow-md shadow-[#2a9d8f]/20"
                  : "text-[#4c5e5a] hover:bg-[#f2efe9]/80 hover:text-[#162623]"
              }`
            }
          >
            {({ isActive }) => (
              <>
                <span
                  className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-xl transition-all ${
                    isActive
                      ? "bg-white/20 text-white"
                      : "bg-[#f4f1ec] text-[#7a8b87] group-hover:bg-white group-hover:text-[#2a9d8f]"
                  }`}
                >
                  <Icon size={15} />
                </span>
                <span className="truncate">{itemLabel}</span>
                {isActive && <span className="ml-auto h-1.5 w-1.5 shrink-0 rounded-full bg-white" />}
              </>
            )}
          </NavLink>
        ))}
      </nav>
    </div>
  );
}

export default function Sidebar({ onClose }) {
  const role = getRole();
  const username = getUsername();
  const navigate = useNavigate();
  const navItems = role === "admin" ? adminNav : role === "trainer" ? trainerNav : memberNav;

  const handleLogout = () => {
    logout();
    navigate("/login");
    onClose?.();
  };

  const grouped = Object.entries(
    navItems.reduce((groups, item) => {
      groups[item.group] = groups[item.group] || [];
      groups[item.group].push(item);
      return groups;
    }, {}),
  );

  return (
    <aside className="flex h-full w-64 flex-col border-r border-[#e6ece8] bg-white/90 backdrop-blur-md">
      <div className="flex h-16 shrink-0 items-center gap-3 border-b border-[#eff4f1] px-5">
        <div className="grid h-9 w-9 place-items-center rounded-2xl bg-gradient-to-br from-[#2a9d8f] to-[#f28466] text-base font-black text-white shadow-sm">
          F
        </div>
        <div className="min-w-0">
          <p className="font-display text-[16px] font-extrabold tracking-tight text-[#162623]">FitSphere</p>
          <p className="text-[9px] font-bold uppercase tracking-[0.18em] text-[#2a9d8f]">Wellness &amp; Gym</p>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto px-3.5 py-4">
        {grouped.map(([group, items]) => (
          <NavGroup key={group} label={groupLabels[group]} items={items} />
        ))}
      </div>

      <div className="shrink-0 border-t border-[#eff4f1] p-3">
        <div className="flex items-center gap-3 rounded-2xl bg-[#fbf7f2] px-3 py-2.5">
          <div className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-[#e3f4f1] text-[13px] font-bold text-[#1d6e64]">
            {username.slice(0, 1).toUpperCase()}
          </div>
          <div className="min-w-0 flex-1">
            <p className="truncate text-[13px] font-bold text-[#162623]">{username}</p>
            <p className="text-[10px] font-semibold capitalize text-[#7a8b87]">{role || "account"}</p>
          </div>
          <button
            onClick={handleLogout}
            className="shrink-0 rounded-xl p-1.5 text-[#7a8b87] transition hover:bg-[#fdece6] hover:text-[#c8563a]"
            title="Sign out"
          >
            <FiLogOut size={15} />
          </button>
        </div>
      </div>
    </aside>
  );
}

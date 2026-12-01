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
  { label: "Workout Plans", path: "/workouts", icon: FiActivity, group: "fitness" },
  { label: "Diet Plans", path: "/diets", icon: FiZap, group: "fitness" },
  { label: "Reports & CSV", path: "/reports", icon: FiBarChart2, group: "operations" },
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
  { label: "Notifications", path: "/member/notifications", icon: FiBell, group: "account" },
  { label: "Profile", path: "/member/profile", icon: FiUser, group: "account" },
];

const groupLabels = {
  main: "Management",
  operations: "Operations",
  fitness: "Fitness & AI",
  portal: "My portal",
  account: "Account",
};

function NavGroup({ label, items }) {
  if (!items.length) return null;
  return (
    <div className="mb-5">
      <p className="mb-1.5 px-3 text-[10px] font-bold uppercase tracking-[0.18em] text-[#8fa898]">
        {label}
      </p>
      <nav className="space-y-0.5">
        {items.map(({ label: itemLabel, path, icon: Icon }) => (
          <NavLink
            key={path}
            to={path}
            end={path === "/" || path === "/trainer" || path === "/member"}
            className={({ isActive }) =>
              `group flex items-center gap-3 rounded-xl px-3 py-2.5 text-[13px] font-medium transition-all duration-150 ${
                isActive
                  ? "bg-[#e8f5ee] text-[#2d6347]"
                  : "text-[#4a5c4f] hover:bg-[#f5f7f5] hover:text-[#1a2e1f]"
              }`
            }
          >
            {({ isActive }) => (
              <>
                <span
                  className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg transition-all ${
                    isActive ? "bg-white text-[#3a7c59]" : "text-[#8fa898] group-hover:text-[#4a5c4f]"
                  }`}
                >
                  <Icon size={15} />
                </span>
                <span className="truncate">{itemLabel}</span>
                {isActive && <span className="ml-auto h-1.5 w-1.5 shrink-0 rounded-full bg-[#3a7c59]" />}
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
    <aside className="flex h-full w-64 flex-col border-r border-[#e8ede9] bg-white">
      <div className="flex h-16 shrink-0 items-center gap-3 border-b border-[#e8ede9] px-5">
        <div className="grid h-8 w-8 place-items-center rounded-lg bg-[#3a7c59] text-base font-black text-white shadow-sm shadow-[#3a7c59]/20">
          F
        </div>
        <div className="min-w-0">
          <p className="font-display text-[15px] font-bold tracking-tight text-[#1a2e1f]">FitSphere</p>
          <p className="text-[9px] font-bold uppercase tracking-[0.18em] text-[#3a7c59]">Gym Management</p>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto px-3 py-4">
        {grouped.map(([group, items]) => (
          <NavGroup key={group} label={groupLabels[group]} items={items} />
        ))}
      </div>

      <div className="shrink-0 border-t border-[#e8ede9] p-3">
        <div className="flex items-center gap-3 rounded-xl px-2 py-2.5">
          <div className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-[#e8f5ee] text-[13px] font-bold text-[#3a7c59]">
            {username.slice(0, 1).toUpperCase()}
          </div>
          <div className="min-w-0 flex-1">
            <p className="truncate text-[13px] font-semibold text-[#1a2e1f]">{username}</p>
            <p className="text-[10px] capitalize text-[#8fa898]">{role || "account"}</p>
          </div>
          <button
            onClick={handleLogout}
            className="shrink-0 rounded-lg p-1.5 text-[#8fa898] transition hover:bg-[#f5f7f5] hover:text-red-600"
            title="Sign out"
          >
            <FiLogOut size={15} />
          </button>
        </div>
      </div>
    </aside>
  );
}

import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { FiActivity, FiArrowRight, FiCalendar, FiCreditCard, FiZap } from "react-icons/fi";
import StatCard from "../../components/ui/StatCard";
import Alert from "../../components/ui/Alert";
import { fetchAll } from "../../services/lists";
import { getUsername } from "../../utils/auth";
import { formatDate, titleCase } from "../../utils/response";

function greeting() {
  const hour = new Date().getHours();
  if (hour < 12) return "Good morning";
  if (hour < 17) return "Good afternoon";
  return "Good evening";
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
    ])
      .then(([enrollments, workouts, diets, attendance]) => {
        if (!active) return;
        const activePlan = enrollments.find((item) => item.status === "active") || enrollments[0];
        const present = attendance.filter((item) => item.status === "present").length;
        setData({
          plan: activePlan,
          workout: workouts[0],
          diet: diets[0],
          visits: present,
        });
      })
      .catch(() => active && setError("Your dashboard could not be loaded."))
      .finally(() => active && setData((current) => current || { plan: null, workout: null, diet: null, visits: 0 }));
    return () => {
      active = false;
    };
  }, []);

  return (
    <div className="space-y-7">
      <div>
        <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-[#3a7c59]">Member portal</p>
        <h1 className="mt-1.5 font-display text-2xl font-bold text-[#1a2e1f] sm:text-3xl">{greeting()}, {getUsername()}.</h1>
        <p className="mt-1 text-sm text-[#6b7f72]">This page only shows records linked to your member profile.</p>
      </div>
      <Alert>{error}</Alert>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard icon={FiCreditCard} label="Membership" value={data ? titleCase(data.plan?.status) : undefined} />
        <StatCard icon={FiActivity} label="Latest workout" value={data ? (data.workout ? "Ready" : "None") : undefined} iconColor="bg-[#eef6f1] text-[#2d6347]" />
        <StatCard icon={FiZap} label="Diet calories" value={data ? (data.diet?.calories_target || "—") : undefined} iconColor="bg-amber-50 text-amber-700" />
        <StatCard icon={FiCalendar} label="Visits marked present" value={data ? data.visits : undefined} iconColor="bg-sky-50 text-sky-700" />
      </div>
      <div className="grid gap-5 lg:grid-cols-2">
        <div className="rounded-2xl border border-[#e8ede9] bg-white p-6 shadow-sm">
          <h2 className="font-display text-lg font-bold text-[#1a2e1f]">{data?.plan?.plan_name || "No membership yet"}</h2>
          <p className="mt-2 text-sm text-[#6b7f72]">
            {data?.plan ? `${formatDate(data.plan.start_date)} to ${formatDate(data.plan.end_date)}` : "Ask the front desk to enroll you in a plan."}
          </p>
          <Link to="/member/membership" className="mt-4 inline-flex items-center gap-2 text-sm font-semibold text-[#3a7c59]">
            View membership <FiArrowRight size={14} />
          </Link>
        </div>
        <div className="rounded-2xl border border-[#e8ede9] bg-white p-6 shadow-sm">
          <h2 className="font-display text-lg font-bold text-[#1a2e1f]">{data?.workout?.title || "No workout plan yet"}</h2>
          <p className="mt-2 text-sm leading-6 text-[#6b7f72]">{data?.workout?.description || "Your trainer can generate a plan from your profile."}</p>
          <Link to="/member/workout" className="mt-4 inline-flex items-center gap-2 text-sm font-semibold text-[#3a7c59]">
            Open workout <FiArrowRight size={14} />
          </Link>
        </div>
      </div>
    </div>
  );
}

import { useEffect, useMemo, useState } from "react";
import { FiActivity, FiCalendar, FiTrendingUp, FiUsers, FiZap } from "react-icons/fi";
import PageHeader from "../../components/ui/PageHeader";
import Alert from "../../components/ui/Alert";
import StatCard from "../../components/ui/StatCard";
import Badge from "../../components/ui/Badge";
import api from "../../services/api";
import { fetchAll } from "../../services/lists";
import { errorText, titleCase } from "../../utils/response";

function calcBmi(height, weight) {
  if (!height || !weight || height <= 0) return null;
  const hm = height / 100;
  return (weight / (hm * hm)).toFixed(1);
}

function bmiCategory(bmi) {
  if (!bmi) return { label: "Unknown", color: "slate" };
  const v = Number(bmi);
  if (v < 18.5) return { label: "Underweight", color: "amber" };
  if (v < 25)   return { label: "Normal", color: "green" };
  if (v < 30)   return { label: "Overweight", color: "amber" };
  return { label: "Obese", color: "rose" };
}

function currentStreak(records) {
  // Count consecutive present days ending today (or most recent)
  const presentDates = records
    .filter((r) => r.status === "present")
    .map((r) => r.date)
    .sort()
    .reverse();
  if (!presentDates.length) return 0;
  let streak = 0;
  let prev = null;
  for (const date of presentDates) {
    if (prev === null) { streak = 1; prev = date; continue; }
    const diff = (new Date(prev) - new Date(date)) / 86400000;
    if (diff <= 2) { streak++; prev = date; } else break;
  }
  return streak;
}

export default function MemberProgress() {
  const [profile, setProfile] = useState(null);
  const [attendance, setAttendance] = useState([]);
  const [workouts, setWorkouts] = useState([]);
  const [diets, setDiets] = useState([]);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    Promise.all([
      api.get("me/"),
      fetchAll("attendance/"),
      fetchAll("workouts/"),
      fetchAll("diet-plans/"),
    ])
      .then(([{ data }, att, wk, dt]) => {
        if (!active) return;
        setProfile(data);
        setAttendance(att);
        setWorkouts(wk);
        setDiets(dt);
      })
      .catch((err) => active && setError(errorText(err, "Progress data could not be loaded.")))
      .finally(() => active && setLoading(false));
    return () => { active = false; };
  }, []);

  const member = profile?.member;
  const bmi = useMemo(() => calcBmi(member?.height, member?.weight), [member]);
  const bmiCat = useMemo(() => bmiCategory(bmi), [bmi]);
  const streak = useMemo(() => currentStreak(attendance), [attendance]);
  const totalPresent = attendance.filter((r) => r.status === "present").length;

  const metrics = [
    { icon: FiActivity, label: "Active workout plans", value: loading ? undefined : workouts.length },
    { icon: FiZap, label: "Diet plans assigned", value: loading ? undefined : diets.length, iconColor: "bg-amber-50 text-amber-700" },
    { icon: FiCalendar, label: "Sessions attended", value: loading ? undefined : totalPresent, iconColor: "bg-sky-50 text-sky-700" },
    { icon: FiTrendingUp, label: "Current streak", value: loading ? undefined : `${streak} days`, iconColor: "bg-violet-50 text-violet-600" },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Analytics"
        title="My progress"
        description="A snapshot of your body metrics, attendance consistency, and fitness plan status."
      />
      <Alert>{error}</Alert>

      {/* Metric stat cards */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {metrics.map(({ icon, label, value, iconColor }) => (
          <StatCard key={label} icon={icon} label={label} value={value} iconColor={iconColor} />
        ))}
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        {/* Body metrics */}
        <div className="rounded-2xl border border-[#e8ede9] bg-white p-6 shadow-sm">
          <div className="flex items-center gap-2">
            <FiUsers size={15} className="text-[#3a7c59]" />
            <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#3a7c59]">
              Body metrics
            </p>
          </div>
          <h2 className="mt-2 font-display text-lg font-bold text-[#1a2e1f]">
            Physical snapshot
          </h2>
          {loading ? (
            <div className="mt-4 space-y-2">
              {[1, 2, 3, 4].map((i) => (
                <div key={i} className="h-9 animate-pulse rounded-xl bg-[#f0f5f1]" />
              ))}
            </div>
          ) : member ? (
            <dl className="mt-4 space-y-2">
              {[
                ["Height", member.height ? `${member.height} cm` : "—"],
                ["Weight", member.weight ? `${member.weight} kg` : "—"],
                ["Age", member.age ? `${member.age} yrs` : "—"],
                ["Gender", member.gender ? titleCase(member.gender) : "—"],
              ].map(([key, val]) => (
                <div key={key} className="flex items-center justify-between rounded-xl bg-[#f7faf7] px-4 py-2.5">
                  <dt className="text-sm text-[#6b7f72]">{key}</dt>
                  <dd className="text-sm font-semibold text-[#1a2e1f]">{val}</dd>
                </div>
              ))}
            </dl>
          ) : (
            <p className="mt-4 text-sm text-[#8fa898]">Profile not found.</p>
          )}
        </div>

        {/* BMI & Goal */}
        <div className="rounded-2xl border border-[#e8ede9] bg-white p-6 shadow-sm">
          <div className="flex items-center gap-2">
            <FiTrendingUp size={15} className="text-[#3a7c59]" />
            <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#3a7c59]">
              Fitness profile
            </p>
          </div>
          <h2 className="mt-2 font-display text-lg font-bold text-[#1a2e1f]">
            Goals & assessment
          </h2>

          {loading ? (
            <div className="mt-4 space-y-2">
              {[1, 2, 3, 4].map((i) => (
                <div key={i} className="h-9 animate-pulse rounded-xl bg-[#f0f5f1]" />
              ))}
            </div>
          ) : (
            <dl className="mt-4 space-y-2">
              {[
                ["BMI", bmi ? `${bmi} – ${bmiCat.label}` : "—"],
                ["Fitness goal", member?.goal ? titleCase(member.goal) : "—"],
                ["Fitness level", member?.fitness_level ? titleCase(member.fitness_level) : "—"],
                ["Activity level", member?.activity_level ? titleCase(member.activity_level) : "—"],
              ].map(([key, val]) => (
                <div key={key} className="flex items-center justify-between rounded-xl bg-[#f7faf7] px-4 py-2.5">
                  <dt className="text-sm text-[#6b7f72]">{key}</dt>
                  <dd className="flex items-center gap-2 text-sm font-semibold text-[#1a2e1f]">
                    {val}
                    {key === "BMI" && bmi && (
                      <Badge variant={bmiCat.color}>{bmiCat.label}</Badge>
                    )}
                  </dd>
                </div>
              ))}
            </dl>
          )}

          {member?.diet_preference && (
            <div className="mt-4 flex flex-wrap gap-2">
              <span className="rounded-full bg-amber-50 px-3 py-1 text-[12px] font-semibold text-amber-700">
                {titleCase(member.diet_preference)}
              </span>
              {member.dietary_restrictions && (
                <span className="rounded-full bg-[#f7faf7] px-3 py-1 text-[12px] font-semibold text-[#4a5c4f]">
                  {member.dietary_restrictions}
                </span>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { FiSearch } from "react-icons/fi";
import PageHeader from "../../components/ui/PageHeader";
import Badge from "../../components/ui/Badge";
import Alert from "../../components/ui/Alert";
import Table from "../../components/Table";
import { fetchAll } from "../../services/lists";
import { titleCase } from "../../utils/response";

export default function TrainerMembers() {
  const [members, setMembers] = useState([]);
  const [plans, setPlans] = useState([]);
  const [search, setSearch] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    Promise.all([fetchAll("members/"), fetchAll("workouts/")])
      .then(([memberRows, workoutRows]) => {
        if (!active) return;
        setMembers(memberRows);
        setPlans(workoutRows);
      })
      .catch(() => active && setError("Members could not be loaded."))
      .finally(() => active && setLoading(false));
    return () => {
      active = false;
    };
  }, []);

  const coached = useMemo(() => new Set(plans.map((plan) => plan.member)), [plans]);
  const visible = members.filter((member) => {
    const haystack = `${member.username || ""} ${member.goal || ""} ${member.phone || ""}`.toLowerCase();
    return haystack.includes(search.trim().toLowerCase());
  });

  const columns = [
    {
      key: "username",
      label: "Member",
      render: (row) => (
        <div>
          <p className="font-semibold text-[#162623]">{row.username || `Member #${row.id}`}</p>
          <p className="text-[11px] text-[#7a8b87]">{row.email || "No email"}</p>
        </div>
      ),
    },
    { key: "goal", label: "Goal", render: (row) => <Badge variant="green">{titleCase(row.goal)}</Badge> },
    { key: "fitness_level", label: "Fitness", render: (row) => titleCase(row.fitness_level) },
    {
      key: "body",
      label: "Profile & Health",
      render: (row) => (
        <div>
          <p>{row.age || "—"} yrs · {row.weight || "—"} kg</p>
          {(row.injuries || row.medical_conditions) && (
            <p className="mt-0.5 text-[11px] font-semibold text-[#c8563a]">
              {[row.injuries, row.medical_conditions].filter(Boolean).join(" · ")}
            </p>
          )}
        </div>
      ),
    },
    {
      key: "coached",
      label: "Plans",
      render: (row) => (coached.has(row.id) ? <Badge variant="emerald">On my plan</Badge> : <Badge variant="slate">No plan yet</Badge>),
    },
    {
      key: "actions",
      label: "",
      render: (row) => (
        <div className="flex justify-end gap-3 text-[12px] font-semibold">
          <Link className="text-[#2a9d8f] hover:underline" to={`/trainer/workouts?member=${row.id}`}>Workout</Link>
          <Link className="text-[#2a9d8f] hover:underline" to={`/trainer/diets?member=${row.id}`}>Diet</Link>
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Coaching"
        title="My members"
        description="Every member profile in the gym. People already on one of your workout plans are marked."
        actions={
          <div className="flex items-center gap-2 rounded-xl border border-[#dce6e2] bg-white px-3">
            <FiSearch size={14} className="text-[#7a8b87]" />
            <input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search name or goal"
              className="w-44 border-0 bg-transparent py-2 text-sm text-[#162623] outline-none"
            />
          </div>
        }
      />
      <Alert>{error}</Alert>
      <div className="overflow-hidden rounded-3xl border border-[#e6ece8] bg-white shadow-sm">
        <Table columns={columns} rows={visible} loading={loading} empty="No members match this search." />
      </div>
    </div>
  );
}

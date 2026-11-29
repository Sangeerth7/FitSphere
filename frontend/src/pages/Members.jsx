import { useState } from "react";
import { FiSearch } from "react-icons/fi";
import ResourcePage from "./ResourcePage";
import Badge from "../components/ui/Badge";

function goalVariant(goal) {
  if (!goal) return "default";
  const g = goal.toLowerCase();
  if (g.includes("weight loss") || g.includes("lose")) return "amber";
  if (g.includes("muscle") || g.includes("build") || g.includes("bulk")) return "teal";
  if (g.includes("cardio") || g.includes("endurance")) return "blue";
  if (g.includes("flex") || g.includes("yoga")) return "rose";
  return "slate";
}

function genderBadge(gender) {
  if (!gender) return null;
  const g = gender.toLowerCase();
  return (
    <Badge variant={g === "male" ? "blue" : g === "female" ? "rose" : "default"}>
      {gender}
    </Badge>
  );
}

function Avatar({ name }) {
  const initials = String(name || "?")
    .split(" ")
    .map((w) => w[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
  return (
    <div className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-[#0f3a37] text-[12px] font-bold text-[#14b8a6]">
      {initials}
    </div>
  );
}

const columns = [
  {
    key: "user",
    label: "Member",
    render: (row) => (
      <div className="flex items-center gap-2.5">
        <Avatar name={row.user || `M${row.id}`} />
        <div>
          <p className="font-semibold text-[#c8d6e5]">{row.user || `Member #${row.id}`}</p>
          <p className="text-[11px] text-[#4d6075]">ID #{row.id}</p>
        </div>
      </div>
    ),
  },
  { key: "age",    label: "Age",    render: (row) => row.age ? `${row.age} yrs` : "—" },
  { key: "gender", label: "Gender", render: (row) => genderBadge(row.gender) },
  {
    key: "body",
    label: "Body",
    render: (row) => (
      <span className="text-xs text-[#4d6075]">
        {row.height ? `${row.height} cm` : "—"} · {row.weight ? `${row.weight} kg` : "—"}
      </span>
    ),
  },
  {
    key: "goal",
    label: "Goal",
    render: (row) =>
      row.goal ? <Badge variant={goalVariant(row.goal)}>{row.goal}</Badge> : <span className="text-[#4d6075]">—</span>,
  },
];

export default function Members() {
  const [search, setSearch] = useState("");

  const endpoint = `members/${search ? `?search=${encodeURIComponent(search)}` : ""}`;

  const searchInput = (
    <div className="flex items-center gap-2 rounded-xl border border-[#1e2a3a] bg-[#0d1520] px-3 transition-all focus-within:border-[#14b8a6]">
      <FiSearch size={14} className="shrink-0 text-[#2d4057]" />
      <input
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        placeholder="Search members…"
        className="w-full border-0 bg-transparent py-2.5 text-sm text-[#f0f4f8] placeholder-[#2d4057] outline-none sm:w-48"
      />
    </div>
  );

  return (
    <ResourcePage
      title="Members"
      eyebrow="People"
      description="Search member profiles and review the information used for personalized plans."
      endpoint={endpoint}
      action={searchInput}
      columns={columns}
    />
  );
}

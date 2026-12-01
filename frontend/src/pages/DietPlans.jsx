import { useEffect, useState } from "react";
import { FiAlertCircle, FiCheckCircle, FiHeart, FiZap } from "react-icons/fi";
import api from "../services/api";
import TemplatesPanel from "../components/TemplatesPanel";
import ResourcePage from "./ResourcePage";
import Badge from "../components/ui/Badge";
import { getRows } from "../utils/response";

function GenerateDiet({ onGenerated }) {
  const [members, setMembers] = useState([]);
  const [memberId, setMemberId] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [membersError, setMembersError] = useState("");

  useEffect(() => {
    api
      .get("members/")
      .then(({ data }) => setMembers(getRows(data)))
      .catch(() => setMembersError("Members could not be loaded."));
  }, []);

  const generate = async () => {
    if (!memberId) {
      setError("Select a member first.");
      return;
    }
    setLoading(true);
    setError("");
    setMessage("");
    try {
      const { data } = await api.post(`members/${memberId}/generate-diet/`);
      setMessage(`${data.plan_name} generated for ${data.member}.`);
      await onGenerated?.();
    } catch (err) {
      setError(err.response?.data?.error || "Diet generation failed. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="relative overflow-hidden rounded-2xl border border-[#1e2a3a] bg-[#0d1520] p-6">
      {/* Background accent — emerald tint */}
      <div className="pointer-events-none absolute -right-12 -top-12 h-40 w-40 rounded-full bg-emerald-500/5 blur-2xl" />
      <div
        className="pointer-events-none absolute inset-0 opacity-[0.02]"
        style={{
          backgroundImage: "radial-gradient(circle, #10b981 1px, transparent 1px)",
          backgroundSize: "20px 20px",
        }}
      />

      <div className="relative">
        {/* Header */}
        <div className="flex items-start gap-3">
          <div className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-emerald-500/15 text-emerald-400">
            <FiHeart size={18} />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="font-display text-base font-bold text-[#f0f4f8]">
                Generate personalized diet
              </h2>
              <span className="rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-emerald-400">
                AI
              </span>
            </div>
            <p className="mt-0.5 text-xs text-[#4d6075]">
              Uses goals, body metrics, diet preference, and dietary restrictions.
            </p>
          </div>
        </div>

        {/* Controls */}
        <div className="mt-5 flex flex-col gap-3 sm:flex-row">
          <select
            value={memberId}
            onChange={(e) => setMemberId(e.target.value)}
            className="flex-1 rounded-xl border border-[#1e2a3a] bg-[#0b0f14] px-3 py-2.5 text-sm text-[#f0f4f8] outline-none transition focus:border-emerald-500 sm:max-w-xs"
          >
            <option value="">Choose a member…</option>
            {members.map((m) => (
              <option key={m.id} value={m.id}>
                {m.user || `Member #${m.id}`}
                {m.goal ? ` · ${m.goal}` : ""}
              </option>
            ))}
          </select>

          <button
            onClick={generate}
            disabled={loading}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 px-5 py-2.5 text-sm font-bold text-white shadow-lg shadow-emerald-900/30 transition hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {loading ? (
              <>
                <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/30 border-t-white" />
                Generating…
              </>
            ) : (
              <>
                <FiZap size={15} /> Generate diet plan
              </>
            )}
          </button>
        </div>

        {/* Feedback */}
        {membersError && (
          <div className="mt-3 flex items-center gap-2 text-sm text-amber-400">
            <FiAlertCircle size={14} /> {membersError}
          </div>
        )}
        {error && (
          <div className="mt-3 flex items-center gap-2 text-sm text-red-400">
            <FiAlertCircle size={14} /> {error}
          </div>
        )}
        {message && (
          <div className="mt-3 flex items-center gap-2 rounded-xl border border-emerald-900/50 bg-emerald-950/40 px-4 py-3 text-sm text-emerald-400">
            <FiCheckCircle size={14} className="shrink-0" /> {message}
          </div>
        )}
      </div>
    </div>
  );
}

const columns = [
  { key: "id",              label: "#",        render: (row) => <span className="text-[#4d6075] text-xs">#{row.id}</span> },
  { key: "member",          label: "Member",   render: (row) => <span className="font-medium text-[#c8d6e5]">{row.member}</span> },
  { key: "name",            label: "Plan" },
  { key: "goal",            label: "Goal",     render: (row) => row.goal ? <Badge variant="emerald">{row.goal}</Badge> : "—" },
  {
    key: "calories_target",
    label: "Calories",
    render: (row) =>
      row.calories_target ? (
        <span className="font-display font-bold text-[#14b8a6]">
          {Number(row.calories_target).toLocaleString()} kcal
        </span>
      ) : "—",
  },
  {
    key: "meals",
    label: "Meals",
    render: (row) => {
      const count = row.meals?.length ?? 0;
      return (
        <Badge variant={count > 0 ? "teal" : "default"}>
          {count} {count === 1 ? "meal" : "meals"}
        </Badge>
      );
    },
  },
];

export default function DietPlans() {
  return (
    <ResourcePage
      title="Diet Plans"
      eyebrow="Fitness & AI"
      description="Review saved nutrition recommendations and generate personalized diet plans from member profiles."
      endpoint="diet-plans/"
      action={
        <div className="space-y-4">
          <GenerateDiet />
          <TemplatesPanel kind="diet" theme="dark" />
        </div>
      }
      columns={columns}
    />
  );
}

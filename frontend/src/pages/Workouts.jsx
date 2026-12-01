import { useEffect, useState } from "react";
import { FiActivity, FiAlertCircle, FiCheckCircle, FiZap } from "react-icons/fi";
import api from "../services/api";
import TemplatesPanel from "../components/TemplatesPanel";
import ResourcePage from "./ResourcePage";
import { getRows } from "../utils/response";

function GenerateWorkout({ onGenerated }) {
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
      const { data } = await api.post(`members/${memberId}/generate-workout/`);
      setMessage(`${data.plan_name} generated with ${data.exercise_count} exercises.`);
      await onGenerated?.();
    } catch (err) {
      setError(err.response?.data?.error || "Workout generation failed. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="relative overflow-hidden rounded-2xl border border-[#1e2a3a] bg-[#0d1520] p-6">
      {/* Background accent */}
      <div className="pointer-events-none absolute -right-12 -top-12 h-40 w-40 rounded-full bg-[#14b8a6]/5 blur-2xl" />
      <div
        className="pointer-events-none absolute inset-0 opacity-[0.02]"
        style={{
          backgroundImage: "radial-gradient(circle, #14b8a6 1px, transparent 1px)",
          backgroundSize: "20px 20px",
        }}
      />

      <div className="relative">
        {/* Header */}
        <div className="flex items-start gap-3">
          <div className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-[#14b8a6]/15 text-[#14b8a6]">
            <FiZap size={18} />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="font-display text-base font-bold text-[#f0f4f8]">
                Generate personalized workout
              </h2>
              <span className="rounded-full border border-[#14b8a6]/30 bg-[#14b8a6]/10 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[#14b8a6]">
                AI
              </span>
            </div>
            <p className="mt-0.5 text-xs text-[#4d6075]">
              Uses member profile, goal, activity level, and fitness data.
            </p>
          </div>
        </div>

        {/* Controls */}
        <div className="mt-5 flex flex-col gap-3 sm:flex-row">
          <select
            value={memberId}
            onChange={(e) => setMemberId(e.target.value)}
            className="flex-1 rounded-xl border border-[#1e2a3a] bg-[#0b0f14] px-3 py-2.5 text-sm text-[#f0f4f8] outline-none transition focus:border-[#14b8a6] sm:max-w-xs"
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
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#14b8a6] px-5 py-2.5 text-sm font-bold text-white shadow-lg shadow-teal-900/30 transition hover:bg-[#0d9488] disabled:cursor-not-allowed disabled:opacity-60"
          >
            {loading ? (
              <>
                <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/30 border-t-white" />
                Generating…
              </>
            ) : (
              <>
                <FiActivity size={15} /> Generate workout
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
          <div className="mt-3 flex items-center gap-2 rounded-xl border border-[#0f3a37] bg-[#0a2e2c] px-4 py-3 text-sm text-[#14b8a6]">
            <FiCheckCircle size={14} className="shrink-0" /> {message}
          </div>
        )}
      </div>
    </div>
  );
}

const columns = [
  { key: "id",          label: "#",       render: (row) => <span className="text-[#4d6075] text-xs">#{row.id}</span> },
  { key: "title",       label: "Plan",    render: (row) => <span className="font-medium text-[#c8d6e5]">{row.title || "—"}</span> },
  { key: "member",      label: "Member" },
  { key: "trainer",     label: "Trainer", render: (row) => row.trainer || <span className="text-[#4d6075]">—</span> },
  { key: "description", label: "Details", render: (row) => (
    <span className="block max-w-[240px] truncate text-xs text-[#4d6075]">{row.description || "—"}</span>
  )},
];

export default function Workouts() {
  return (
    <ResourcePage
      title="Workout Plans"
      eyebrow="Fitness & AI"
      description="Review generated and trainer-created workout plans, then generate a new weekly recommendation."
      endpoint="workouts/"
      action={
        <div className="space-y-4">
          <GenerateWorkout />
          <TemplatesPanel kind="workout" theme="dark" />
        </div>
      }
      columns={columns}
    />
  );
}

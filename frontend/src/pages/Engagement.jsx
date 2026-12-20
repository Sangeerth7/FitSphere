import { useCallback, useEffect, useState } from "react";
import { FiAward, FiPlus, FiStar, FiTarget } from "react-icons/fi";
import PageHeader from "../components/ui/PageHeader";
import Alert from "../components/ui/Alert";
import Badge from "../components/ui/Badge";
import Button from "../components/ui/Button";
import Modal from "../components/ui/Modal";
import { Field, SelectField } from "../components/ui/Field";
import api from "../services/api";
import { fetchAll } from "../services/lists";
import { getRole } from "../utils/auth";
import { errorText, formatDate, titleCase } from "../utils/response";

export default function Engagement() {
  const role = getRole();
  const canCreateChallenge = role === "admin" || role === "trainer";
  const isMember = role === "member";

  const [badges, setBadges] = useState([]);
  const [challenges, setChallenges] = useState([]);
  const [trainers, setTrainers] = useState([]);
  const [reviews, setReviews] = useState([]);
  const [tab, setTab] = useState(isMember ? "badges" : "challenges");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const [challengeOpen, setChallengeOpen] = useState(false);
  const [chForm, setChForm] = useState(() => ({
    title: "",
    description: "",
    metric: "attendance",
    target_value: "12",
    start_date: new Date().toISOString().slice(0, 10),
    end_date: new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10),
  }));

  const [revForm, setRevForm] = useState({
    trainer: "",
    rating: "5",
    communication_score: "5",
    punctuality_score: "5",
    knowledge_score: "5",
    feedback: "",
  });

  const refresh = useCallback(async () => {
    setError("");
    const [bRes, chRows, trRows, revRows] = await Promise.all([
      isMember ? api.get("badges/my/").then((r) => r.data?.results || []) : Promise.resolve([]),
      fetchAll("challenges/"),
      fetchAll("trainers/"),
      fetchAll("trainer-reviews/"),
    ]);
    setBadges(bRes);
    setChallenges(chRows);
    setTrainers(trRows);
    setReviews(revRows);
  }, [isMember]);

  useEffect(() => {
    let active = true;
    Promise.all([
      isMember ? api.get("badges/my/").then((r) => r.data?.results || []) : Promise.resolve([]),
      fetchAll("challenges/"),
      fetchAll("trainers/"),
      fetchAll("trainer-reviews/"),
    ])
      .then(([bRes, chRows, trRows, revRows]) => {
        if (!active) return;
        setBadges(bRes);
        setChallenges(chRows);
        setTrainers(trRows);
        if (trRows[0]) setRevForm((p) => (p.trainer ? p : { ...p, trainer: String(trRows[0].id) }));
        setReviews(revRows);
      })
      .catch((err) => active && setError(errorText(err, "Unable to load engagement data.")))
      .finally(() => active && setLoading(false));
    return () => { active = false; };
  }, [isMember]);

  const joinChallenge = async (c) => {
    setError("");
    setSuccess("");
    try {
      await api.post(`challenges/${c.id}/join/`);
      setSuccess(`Joined "${c.title}"!`);
      await refresh();
    } catch (err) {
      setError(errorText(err, "Could not join challenge."));
    }
  };

  const logChallengeProgress = async (c) => {
    setError("");
    setSuccess("");
    try {
      await api.post(`challenges/${c.id}/log-progress/`, { delta: 1 });
      setSuccess(`Logged +1 progress on "${c.title}".`);
      await refresh();
    } catch (err) {
      setError(errorText(err, "Could not update challenge progress."));
    }
  };

  const createChallenge = async (e) => {
    e.preventDefault();
    setError("");
    setSuccess("");
    try {
      await api.post("challenges/", {
        ...chForm,
        target_value: Number(chForm.target_value) || 10,
      });
      setChallengeOpen(false);
      setSuccess("Gym-wide challenge published!");
      await refresh();
    } catch (err) {
      setError(errorText(err, "Could not create challenge."));
    }
  };

  const submitReview = async (e) => {
    e.preventDefault();
    if (!revForm.trainer) {
      setError("Select a trainer first.");
      return;
    }
    setError("");
    setSuccess("");
    try {
      await api.post("trainer-reviews/", {
        trainer: Number(revForm.trainer),
        rating: Number(revForm.rating),
        communication_score: Number(revForm.communication_score),
        punctuality_score: Number(revForm.punctuality_score),
        knowledge_score: Number(revForm.knowledge_score),
        feedback: revForm.feedback,
      });
      setSuccess("Trainer rating & survey submitted. Thank you!");
      setRevForm((p) => ({ ...p, feedback: "" }));
      await refresh();
    } catch (err) {
      setError(errorText(err, "Could not submit review."));
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Community & Gamification"
        title="Badges, Challenges & Coach Reviews"
        description="Earn gym milestones, join club-wide challenges, and rate your coaching experience."
        actions={
          canCreateChallenge && (
            <Button onClick={() => setChallengeOpen(true)}>
              <FiPlus size={14} /> New Challenge
            </Button>
          )
        }
      />
      <Alert>{error}</Alert>
      <Alert variant="success">{success}</Alert>

      <div className="inline-flex rounded-full border border-[#e6ece8] bg-white p-1 shadow-sm">
        {[
          ...(isMember ? [{ key: "badges", label: `My Badges (${badges.filter((b) => b.earned).length}/${badges.length})` }] : []),
          { key: "challenges", label: `Challenges (${challenges.length})` },
          { key: "reviews", label: `Trainer Ratings (${reviews.length})` },
        ].map((t) => (
          <button
            key={t.key}
            type="button"
            onClick={() => setTab(t.key)}
            className={`rounded-full px-4 py-1.5 text-xs font-bold transition ${
              tab === t.key ? "bg-[#2a9d8f] text-white" : "text-[#5e716d] hover:text-[#162623]"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="h-56 animate-pulse rounded-3xl bg-[#efeae2]" />
      ) : tab === "badges" && isMember ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {badges.map((b) => (
            <div
              key={b.id}
              className={`rounded-3xl border p-5 shadow-sm transition ${
                b.earned
                  ? "border-[#2a9d8f] bg-gradient-to-br from-[#e3f4f1] to-[#fbf7f2]"
                  : "border-[#e6ece8] bg-white/75 opacity-75"
              }`}
            >
              <div className="flex items-center justify-between">
                <div className={`grid h-10 w-10 place-items-center rounded-2xl ${b.earned ? "bg-[#2a9d8f] text-white" : "bg-[#f2efe9] text-[#7a8b87]"}`}>
                  <FiAward size={18} />
                </div>
                <Badge variant={b.earned ? "green" : "slate"}>{b.earned ? "Unlocked" : "Locked"}</Badge>
              </div>
              <h3 className="mt-3 font-display text-base font-extrabold text-[#162623]">{b.title}</h3>
              <p className="mt-1 text-xs text-[#4c5e5a]">{b.description}</p>
              {b.earned_at && (
                <p className="mt-2 text-[11px] font-semibold text-[#1d6e64]">Earned {formatDate(b.earned_at)}</p>
              )}
            </div>
          ))}
        </div>
      ) : tab === "challenges" ? (
        <div className="grid gap-4 md:grid-cols-2">
          {challenges.length === 0 ? (
            <div className="rounded-3xl border border-[#e6ece8] bg-white p-8 text-sm text-[#5e716d]">
              No gym challenges active yet.
            </div>
          ) : challenges.map((c) => {
            const pct = c.target_value > 0 ? Math.min(100, Math.round((c.my_progress / c.target_value) * 100)) : 0;
            return (
              <div key={c.id} className="rounded-3xl border border-[#e6ece8] bg-white p-5 shadow-sm space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <FiTarget size={15} className="text-[#2a9d8f]" />
                      <h3 className="font-display text-base font-extrabold text-[#162623]">{c.title}</h3>
                    </div>
                    <p className="mt-1 text-xs text-[#5e716d]">
                      {formatDate(c.start_date)} – {formatDate(c.end_date)} · {c.participants_count} joined
                    </p>
                  </div>
                  <Badge variant={c.completed ? "green" : "teal"}>
                    {c.completed ? "Completed" : `${c.target_value} ${titleCase(c.metric)}`}
                  </Badge>
                </div>
                {c.description && <p className="text-sm text-[#4c5e5a]">{c.description}</p>}
                {isMember && c.joined && (
                  <div className="space-y-1">
                    <div className="flex justify-between text-xs font-bold text-[#162623]">
                      <span>Progress: {c.my_progress} / {c.target_value}</span>
                      <span>{pct}%</span>
                    </div>
                    <div className="h-2 overflow-hidden rounded-full bg-[#e6ece8]">
                      <div className="h-full rounded-full bg-[#2a9d8f]" style={{ width: `${pct}%` }} />
                    </div>
                  </div>
                )}
                {isMember && (
                  <div className="flex gap-2">
                    {!c.joined ? (
                      <Button type="button" onClick={() => joinChallenge(c)}>Join Challenge</Button>
                    ) : !c.completed ? (
                      <Button type="button" variant="secondary" onClick={() => logChallengeProgress(c)}>
                        +1 Log Progress
                      </Button>
                    ) : null}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      ) : (
        <div className="grid gap-5 lg:grid-cols-2">
          {isMember && (
            <form onSubmit={submitReview} className="space-y-4 rounded-3xl border border-[#e6ece8] bg-white p-6 shadow-sm">
              <div className="flex items-center gap-2">
                <FiStar size={16} className="text-[#f28466]" />
                <h2 className="font-display text-lg font-extrabold text-[#162623]">Rate Your Trainer</h2>
              </div>
              <SelectField
                label="Trainer"
                value={revForm.trainer}
                onChange={(e) => setRevForm((p) => ({ ...p, trainer: e.target.value }))}
                required
              >
                <option value="">Select trainer</option>
                {trainers.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.username} ({t.specialization || "Coach"})
                  </option>
                ))}
              </SelectField>
              <div className="grid gap-3 sm:grid-cols-2">
                {[
                  ["rating", "Overall Rating (1-5)"],
                  ["communication_score", "Communication (1-5)"],
                  ["punctuality_score", "Punctuality (1-5)"],
                  ["knowledge_score", "Knowledge (1-5)"],
                ].map(([key, label]) => (
                  <SelectField
                    key={key}
                    label={label}
                    value={revForm[key]}
                    onChange={(e) => setRevForm((p) => ({ ...p, [key]: e.target.value }))}
                  >
                    {[5, 4, 3, 2, 1].map((n) => (
                      <option key={n} value={n}>{n} ★</option>
                    ))}
                  </SelectField>
                ))}
              </div>
              <Field
                label="Survey Feedback"
                value={revForm.feedback}
                onChange={(e) => setRevForm((p) => ({ ...p, feedback: e.target.value }))}
                placeholder="Form cues, energy, diet support..."
              />
              <Button type="submit">Submit Rating &amp; Survey</Button>
            </form>
          )}

          <div className="space-y-3">
            <div className="rounded-3xl border border-[#e6ece8] bg-white p-5 shadow-sm">
              <h2 className="font-display text-base font-extrabold text-[#162623]">Coach Ratings Leaderboard</h2>
              <div className="mt-3 space-y-2">
                {trainers.map((t) => (
                  <div key={t.id} className="flex items-center justify-between rounded-xl bg-[#fbf9f6] px-4 py-2.5 text-sm">
                    <span className="font-bold text-[#162623]">{t.username}</span>
                    <Badge variant="amber">
                      {t.average_rating != null ? `${t.average_rating} ★ (${t.rating_count})` : "No ratings yet"}
                    </Badge>
                  </div>
                ))}
              </div>
            </div>

            {reviews.map((r) => (
              <div key={r.id} className="rounded-3xl border border-[#e6ece8] bg-white p-4 shadow-sm space-y-1">
                <div className="flex items-center justify-between">
                  <p className="font-display text-sm font-extrabold text-[#162623]">
                    {r.trainer_name} · <span className="text-[#5e716d]">from {r.member_name}</span>
                  </p>
                  <Badge variant="coral">{r.rating} / 5 ★</Badge>
                </div>
                <p className="text-xs text-[#5e716d]">
                  Comm {r.communication_score}/5 · Punctuality {r.punctuality_score}/5 · Knowledge {r.knowledge_score}/5
                </p>
                {r.feedback && <p className="text-sm text-[#162623]">{r.feedback}</p>}
              </div>
            ))}
          </div>
        </div>
      )}

      {challengeOpen && (
        <Modal title="New Gym Challenge" eyebrow="Engagement" onClose={() => setChallengeOpen(false)} size="sm">
          <form onSubmit={createChallenge} className="space-y-3">
            <Field label="Title *" value={chForm.title} onChange={(e) => setChForm((p) => ({ ...p, title: e.target.value }))} required placeholder="20-Visit Month Challenge" />
            <div className="grid gap-3 sm:grid-cols-2">
              <SelectField label="Metric" value={chForm.metric} onChange={(e) => setChForm((p) => ({ ...p, metric: e.target.value }))}>
                <option value="attendance">Check-In Visits</option>
                <option value="workouts">Workout Sessions</option>
                <option value="custom">Custom Goal</option>
              </SelectField>
              <Field label="Target *" type="number" min="1" value={chForm.target_value} onChange={(e) => setChForm((p) => ({ ...p, target_value: e.target.value }))} required />
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Start Date" type="date" value={chForm.start_date} onChange={(e) => setChForm((p) => ({ ...p, start_date: e.target.value }))} required />
              <Field label="End Date" type="date" value={chForm.end_date} onChange={(e) => setChForm((p) => ({ ...p, end_date: e.target.value }))} required />
            </div>
            <Field label="Description" value={chForm.description} onChange={(e) => setChForm((p) => ({ ...p, description: e.target.value }))} placeholder="Rules & rewards..." />
            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="secondary" onClick={() => setChallengeOpen(false)}>Cancel</Button>
              <Button type="submit">Publish Challenge</Button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
}

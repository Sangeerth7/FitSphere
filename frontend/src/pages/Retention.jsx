import { useEffect, useState } from "react";
import { FiAlertTriangle, FiBell, FiGift, FiUserX } from "react-icons/fi";
import PageHeader from "../components/ui/PageHeader";
import Alert from "../components/ui/Alert";
import Badge from "../components/ui/Badge";
import Button from "../components/ui/Button";
import StatCard from "../components/ui/StatCard";
import api from "../services/api";
import { errorText, formatDate, titleCase } from "../utils/response";

const TABS = [
  { key: "at_risk", label: "At-Risk Members" },
  { key: "inactive", label: "Inactive Members" },
  { key: "birthdays", label: "Birthdays" },
];

export default function Retention() {
  const [data, setData] = useState(null);
  const [tab, setTab] = useState("at_risk");
  const [loading, setLoading] = useState(true);
  const [sendingKey, setSendingKey] = useState("");
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  useEffect(() => {
    let active = true;
    api
      .get("retention/dashboard/")
      .then(({ data: res }) => {
        if (!active) return;
        setData(res);
        setError("");
      })
      .catch((err) => {
        if (!active) return;
        setError(errorText(err, "Could not load retention analytics."));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const sendReminder = async (memberId, reminderType) => {
    const key = `${reminderType}-${memberId}`;
    setSendingKey(key);
    setError("");
    setSuccess("");
    try {
      const { data: res } = await api.post("retention/send-reminder/", {
        member_id: memberId,
        reminder_type: reminderType,
      });
      setSuccess(
        res.sent
          ? `Notification sent to ${res.username}.`
          : `Already sent ${reminderType} reminder to ${res.username} today.`,
      );
    } catch (err) {
      setError(errorText(err, "Could not send reminder."));
    } finally {
      setSendingKey("");
    }
  };

  const summary = data?.summary || {};
  const atRisk = data?.at_risk || [];
  const inactive = data?.inactive_members || [];
  const birthdays = data?.upcoming_birthdays || [];

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Retention & Outreach"
        title="Churn risk & birthdays"
        description="Score members by attendance drop, days to expiry, and pending dues — with one-tap reminders."
      />
      <Alert>{error}</Alert>
      <Alert variant="success">{success}</Alert>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          icon={FiAlertTriangle}
          label="High Risk"
          value={loading ? undefined : summary.high_risk_count ?? 0}
          iconColor="bg-rose-50 text-rose-600"
        />
        <StatCard
          icon={FiBell}
          label="Medium Risk"
          value={loading ? undefined : summary.medium_risk_count ?? 0}
          iconColor="bg-amber-50 text-amber-700"
        />
        <StatCard
          icon={FiUserX}
          label="Inactive Members"
          value={loading ? undefined : summary.inactive_count ?? 0}
          iconColor="bg-slate-100 text-slate-700"
        />
        <StatCard
          icon={FiGift}
          label="Upcoming Birthdays"
          value={loading ? undefined : summary.birthdays_count ?? 0}
          iconColor="bg-[#fdece6] text-[#c8563a]"
        />
      </div>

      <div className="inline-flex rounded-full border border-[#e6ece8] bg-white p-1 shadow-sm">
        {TABS.map((t) => (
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
        <div className="h-64 animate-pulse rounded-3xl bg-[#efeae2]" />
      ) : tab === "at_risk" ? (
        <div className="space-y-3">
          {atRisk.length === 0 ? (
            <div className="rounded-3xl border border-[#e6ece8] bg-white p-8 text-sm text-[#5e716d]">
              No active members found.
            </div>
          ) : (
            atRisk.map((row) => (
              <div
                key={row.member_id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-3xl border border-[#e6ece8] bg-white p-5 shadow-sm"
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="font-display text-base font-extrabold text-[#162623]">{row.username}</p>
                    <Badge
                      variant={
                        row.risk_level === "high" ? "rose" : row.risk_level === "medium" ? "amber" : "green"
                      }
                    >
                      Risk {row.risk_score}/100 ({titleCase(row.risk_level)})
                    </Badge>
                  </div>
                  <p className="text-xs text-[#4c5e5a]">
                    14d Check-ins: {row.recent_14d} (usual {row.usual_14d}) · Expiry:{" "}
                    {row.days_to_expiry == null
                      ? "None"
                      : row.days_to_expiry <= 0
                        ? `Expired ${-row.days_to_expiry}d ago`
                        : `${row.days_to_expiry}d left`}{" "}
                    · Missed payments: {row.missed_payments}
                  </p>
                  {row.reasons?.length > 0 && (
                    <p className="text-xs font-medium text-[#c8563a]">{row.reasons.join(" · ")}</p>
                  )}
                </div>
                <Button
                  type="button"
                  variant="secondary"
                  loading={sendingKey === `churn-${row.member_id}`}
                  onClick={() => sendReminder(row.member_id, "churn")}
                >
                  <FiBell size={14} /> One-tap Reminder
                </Button>
              </div>
            ))
          )}
        </div>
      ) : tab === "inactive" ? (
        <div className="space-y-3">
          {inactive.length === 0 ? (
            <div className="rounded-3xl border border-[#e6ece8] bg-white p-8 text-sm text-[#5e716d]">
              No inactive members right now.
            </div>
          ) : (
            inactive.map((row) => (
              <div
                key={row.member_id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-3xl border border-[#e6ece8] bg-white p-5 shadow-sm"
              >
                <div>
                  <div className="flex items-center gap-2">
                    <p className="font-display text-base font-extrabold text-[#162623]">{row.username}</p>
                    <Badge variant={row.is_active ? "amber" : "rose"}>
                      {row.is_active ? `${row.days_since_visit}d absent` : "Deactivated"}
                    </Badge>
                  </div>
                  <p className="mt-1 text-xs text-[#5e716d]">
                    Last visit: {row.last_visit_date ? formatDate(row.last_visit_date) : "Never"} · Membership:{" "}
                    {titleCase(row.enrollment_status)}
                  </p>
                </div>
                <Button
                  type="button"
                  variant="secondary"
                  loading={sendingKey === `inactive-${row.member_id}`}
                  onClick={() => sendReminder(row.member_id, "inactive")}
                >
                  <FiBell size={14} /> Re-engage
                </Button>
              </div>
            ))
          )}
        </div>
      ) : (
        <div className="space-y-3">
          {birthdays.length === 0 ? (
            <div className="rounded-3xl border border-[#e6ece8] bg-white p-8 text-sm text-[#5e716d]">
              No upcoming birthdays in the next 14 days.
            </div>
          ) : (
            birthdays.map((row) => (
              <div
                key={row.member_id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-3xl border border-[#e6ece8] bg-white p-5 shadow-sm"
              >
                <div>
                  <div className="flex items-center gap-2">
                    <p className="font-display text-base font-extrabold text-[#162623]">{row.username}</p>
                    <Badge variant={row.is_today ? "coral" : "teal"}>
                      {row.is_today ? "Birthday Today!" : `In ${row.days_until} day(s)`}
                    </Badge>
                  </div>
                  <p className="mt-1 text-xs text-[#5e716d]">
                    DOB: {formatDate(row.date_of_birth)} · Turning {row.turning_age}
                  </p>
                </div>
                <Button
                  type="button"
                  loading={sendingKey === `birthday-${row.member_id}`}
                  onClick={() => sendReminder(row.member_id, "birthday")}
                >
                  <FiGift size={14} /> Send Wishes
                </Button>
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
}

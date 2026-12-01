import { useCallback, useEffect, useState } from "react";
import { FiBell, FiCheck, FiCheckCircle, FiClock, FiPlus, FiRefreshCw, FiTrash2 } from "react-icons/fi";
import PageHeader from "../components/ui/PageHeader";
import Alert from "../components/ui/Alert";
import Badge from "../components/ui/Badge";
import Button from "../components/ui/Button";
import Modal from "../components/ui/Modal";
import EmptyState from "../components/ui/EmptyState";
import api from "../services/api";
import { fetchAll } from "../services/lists";
import { getRole } from "../utils/auth";
import { errorText, formatDate, titleCase } from "../utils/response";

function categoryVariant(category) {
  switch (category) {
    case "payment":
    case "trainer":
      return "green";
    case "workout":
    case "diet":
      return "teal";
    case "expiry_reminder":
    case "announcement":
      return "amber";
    case "membership_expired":
      return "rose";
    default:
      return "slate";
  }
}

export default function Notifications() {
  const isAdmin = getRole() === "admin";
  const [tab, setTab] = useState("inbox");
  const [notifications, setNotifications] = useState([]);
  const [announcements, setAnnouncements] = useState([]);
  const [loading, setLoading] = useState(true);
  const [sweeping, setSweeping] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const [modalOpen, setModalOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [audience, setAudience] = useState("all");
  const [saving, setSaving] = useState(false);

  const loadAll = useCallback(async () => {
    try {
      const [notifRows, annRows] = await Promise.all([
        fetchAll("notifications/"),
        fetchAll("announcements/"),
      ]);
      setNotifications(notifRows || []);
      setAnnouncements(annRows || []);
      setError("");
    } catch (err) {
      setError(errorText(err, "Unable to load notifications."));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    Promise.all([fetchAll("notifications/"), fetchAll("announcements/")])
      .then(([notifRows, annRows]) => {
        if (!active) return;
        setNotifications(notifRows || []);
        setAnnouncements(annRows || []);
      })
      .catch((err) => {
        if (active) setError(errorText(err, "Unable to load notifications."));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const markRead = async (item) => {
    if (item.is_read) return;
    try {
      await api.post(`notifications/${item.id}/mark-read/`);
      setNotifications((prev) =>
        prev.map((n) => (n.id === item.id ? { ...n, is_read: true } : n))
      );
    } catch {
      // Ignore transient mark-read failure
    }
  };

  const markAllRead = async () => {
    setError("");
    try {
      await api.post("notifications/mark-all-read/");
      setNotifications((prev) => prev.map((n) => ({ ...n, is_read: true })));
      setMessage("All notifications marked as read.");
    } catch (err) {
      setError(errorText(err, "Could not mark notifications read."));
    }
  };

  const dismissNotification = async (item) => {
    try {
      await api.delete(`notifications/${item.id}/`);
      setNotifications((prev) => prev.filter((n) => n.id !== item.id));
    } catch (err) {
      setError(errorText(err, "Could not dismiss notification."));
    }
  };

  const runExpirySweep = async () => {
    setSweeping(true);
    setError("");
    setMessage("");
    try {
      const { data } = await api.post("announcements/run-expiry-reminders/");
      setMessage(
        `Synced ${data.expired_count ?? 0} expired plan(s) and sent ${data.reminders_sent ?? 0} expiry reminder(s).`
      );
      await loadAll();
    } catch (err) {
      setError(errorText(err, "Could not run expiry reminder check."));
    } finally {
      setSweeping(false);
    }
  };

  const publishAnnouncement = async (e) => {
    e.preventDefault();
    if (!title.trim() || !body.trim()) {
      setError("Title and message are required.");
      return;
    }
    setSaving(true);
    setError("");
    setMessage("");
    try {
      await api.post("announcements/", {
        title: title.trim(),
        message: body.trim(),
        audience,
      });
      setTitle("");
      setBody("");
      setAudience("all");
      setModalOpen(false);
      setMessage("Announcement published to target users.");
      await loadAll();
    } catch (err) {
      setError(errorText(err, "Could not publish announcement."));
    } finally {
      setSaving(false);
    }
  };

  const deleteAnnouncement = async (item) => {
    try {
      await api.delete(`announcements/${item.id}/`);
      setAnnouncements((prev) => prev.filter((a) => a.id !== item.id));
      setMessage("Announcement removed.");
    } catch (err) {
      setError(errorText(err, "Could not remove announcement."));
    }
  };

  const unreadCount = notifications.filter((n) => !n.is_read).length;

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="ALERTS & BROADCASTS"
        title="Notifications"
        description="Membership expiry alerts, approvals, coaching updates & gym announcements."
        actions={
          <div className="flex flex-wrap gap-2">
            {unreadCount > 0 && (
              <Button variant="secondary" onClick={markAllRead}>
                <FiCheckCircle size={15} /> Mark All Read ({unreadCount})
              </Button>
            )}
            {isAdmin && (
              <>
                <Button variant="secondary" onClick={runExpirySweep} disabled={sweeping}>
                  <FiClock size={15} /> {sweeping ? "Running..." : "Run Expiry Sweep"}
                </Button>
                <Button onClick={() => setModalOpen(true)}>
                  <FiPlus size={15} /> Post Announcement
                </Button>
              </>
            )}
            <Button variant="secondary" onClick={loadAll}>
              <FiRefreshCw size={14} /> Refresh
            </Button>
          </div>
        }
      />

      <Alert variant="success">{message}</Alert>
      <Alert>{error}</Alert>

      <div className="flex gap-2">
        <button
          type="button"
          onClick={() => setTab("inbox")}
          className={`rounded-xl px-4 py-2 text-sm font-semibold transition ${
            tab === "inbox"
              ? "bg-[#3a7c59] text-white"
              : "border border-[#d1ddd3] bg-white text-[#4a5c4f] hover:bg-[#f5f7f5]"
          }`}
        >
          Inbox {unreadCount > 0 ? `(${unreadCount})` : ""}
        </button>
        <button
          type="button"
          onClick={() => setTab("announcements")}
          className={`rounded-xl px-4 py-2 text-sm font-semibold transition ${
            tab === "announcements"
              ? "bg-[#3a7c59] text-white"
              : "border border-[#d1ddd3] bg-white text-[#4a5c4f] hover:bg-[#f5f7f5]"
          }`}
        >
          Announcements ({announcements.length})
        </button>
      </div>

      {loading ? (
        <div className="rounded-2xl border border-[#e8ede9] bg-white p-10 text-center text-sm text-[#6b7f72]">
          Loading notifications...
        </div>
      ) : tab === "inbox" ? (
        notifications.length === 0 ? (
          <div className="rounded-2xl border border-[#e8ede9] bg-white p-10">
            <EmptyState
              icon={FiBell}
              title="No Notifications Yet"
              description="Expiry reminders, plan approvals, trainer assignments & announcements appear here."
            />
          </div>
        ) : (
          <div className="space-y-3">
            {notifications.map((n) => (
              <div
                key={n.id}
                onClick={() => markRead(n)}
                className={`flex items-start justify-between gap-4 rounded-2xl border p-4 shadow-sm transition cursor-pointer ${
                  n.is_read
                    ? "border-[#e8ede9] bg-white"
                    : "border-[#bfe3ce] bg-[#f3faf6]"
                }`}
              >
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    {!n.is_read && (
                      <span className="h-2 w-2 rounded-full bg-[#3a7c59]" />
                    )}
                    <h4 className="text-sm font-bold text-[#1a2e1f]">{n.title}</h4>
                    <Badge variant={categoryVariant(n.category)}>
                      {titleCase(n.category)}
                    </Badge>
                    <span className="text-xs text-[#8fa898]">
                      {formatDate(n.created_at)}
                    </span>
                  </div>
                  <p className="text-sm text-[#4a5c4f]">{n.message}</p>
                </div>
                <div className="flex items-center gap-1">
                  {!n.is_read && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        markRead(n);
                      }}
                      title="Mark read"
                      className="rounded-lg p-2 text-[#3a7c59] hover:bg-[#e8f5ee]"
                    >
                      <FiCheck size={15} />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      dismissNotification(n);
                    }}
                    title="Dismiss"
                    className="rounded-lg p-2 text-[#8fa898] hover:bg-rose-50 hover:text-rose-500"
                  >
                    <FiTrash2 size={15} />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )
      ) : announcements.length === 0 ? (
        <div className="rounded-2xl border border-[#e8ede9] bg-white p-10">
          <EmptyState
            icon={FiBell}
            title="No Announcements Yet"
            description="Admins can post gym notices for members, trainers, or everyone."
          />
        </div>
      ) : (
        <div className="space-y-3">
          {announcements.map((a) => (
            <div
              key={a.id}
              className="flex items-start justify-between gap-4 rounded-2xl border border-[#e8ede9] bg-white p-5 shadow-sm"
            >
              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant="amber">{titleCase(a.audience || "all")}</Badge>
                  <span className="text-xs text-[#8fa898]">
                    {formatDate(a.created_at)}
                  </span>
                </div>
                <h4 className="text-base font-extrabold text-[#1a2e1f]">{a.title}</h4>
                <p className="text-sm text-[#4a5c4f]">{a.message}</p>
              </div>
              {isAdmin && (
                <button
                  type="button"
                  onClick={() => deleteAnnouncement(a)}
                  title="Delete announcement"
                  className="rounded-lg p-2 text-[#8fa898] hover:bg-rose-50 hover:text-rose-500"
                >
                  <FiTrash2 size={15} />
                </button>
              )}
            </div>
          ))}
        </div>
      )}

      {modalOpen && (
        <Modal
          title="Post gym announcement"
          eyebrow="Broadcast"
          onClose={() => setModalOpen(false)}
        >
          <form onSubmit={publishAnnouncement} className="space-y-4">
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#4a5c4f]">
                Title
              </label>
              <input
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                required
                className="w-full rounded-xl border border-[#d1ddd3] bg-[#f8faf9] px-3 py-2 text-sm outline-none focus:border-[#3a7c59]"
                placeholder="e.g. Sunday Yoga & Mobility Workshop"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#4a5c4f]">
                Audience
              </label>
              <select
                value={audience}
                onChange={(e) => setAudience(e.target.value)}
                className="w-full rounded-xl border border-[#d1ddd3] bg-[#f8faf9] px-3 py-2 text-sm outline-none focus:border-[#3a7c59]"
              >
                <option value="all">Everyone (Members & Trainers)</option>
                <option value="members">Members Only</option>
                <option value="trainers">Trainers Only</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#4a5c4f]">
                Message
              </label>
              <textarea
                value={body}
                onChange={(e) => setBody(e.target.value)}
                rows={4}
                required
                className="w-full rounded-xl border border-[#d1ddd3] bg-[#f8faf9] px-3 py-2 text-sm outline-none focus:border-[#3a7c59]"
                placeholder="Write the announcement details..."
              />
            </div>
            <div className="flex justify-end gap-2">
              <Button variant="secondary" type="button" onClick={() => setModalOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={saving}>
                {saving ? "Publishing..." : "Broadcast"}
              </Button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
}

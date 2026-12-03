import { useCallback, useEffect, useState } from "react";
import { FiMessageSquare, FiRefreshCw, FiSend } from "react-icons/fi";
import PageHeader from "../components/ui/PageHeader";
import Alert from "../components/ui/Alert";
import Badge from "../components/ui/Badge";
import Button from "../components/ui/Button";
import EmptyState from "../components/ui/EmptyState";
import api from "../services/api";
import { fetchAll } from "../services/lists";
import { getRole } from "../utils/auth";
import { errorText, formatDate } from "../utils/response";

export default function CoachChat() {
  const role = getRole();
  const isTrainer = role === "trainer";

  const [threads, setThreads] = useState([]);
  const [selectedThread, setSelectedThread] = useState(null);
  const [messages, setMessages] = useState([]);
  const [draft, setDraft] = useState("");
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");

  const loadThreads = useCallback(async () => {
    try {
      const { data } = await api.get("coach-messages/threads/");
      const rows = Array.isArray(data) ? data : [];
      setThreads(rows);
      setSelectedThread((prev) => {
        if (prev && rows.some((r) => r.member_id === prev.member_id)) {
          return rows.find((r) => r.member_id === prev.member_id);
        }
        return rows[0] || null;
      });
      setError("");
    } catch (err) {
      setError(errorText(err, "Unable to load coaching threads."));
    } finally {
      setLoading(false);
    }
  }, []);

  const loadMessages = useCallback(async (thread) => {
    if (!thread) return;
    try {
      const url = role === "member"
        ? "coach-messages/"
        : `coach-messages/?member=${thread.member_id}`;
      const rows = await fetchAll(url);
      setMessages(rows || []);
      if (role === "member" || isTrainer) {
        await api.post(
          "coach-messages/mark-thread-read/",
          isTrainer ? { member: thread.member_id } : {}
        );
      }
    } catch (err) {
      setError(errorText(err, "Unable to load messages."));
    }
  }, [role, isTrainer]);

  useEffect(() => {
    let active = true;
    api
      .get("coach-messages/threads/")
      .then(({ data }) => {
        if (!active) return;
        const rows = Array.isArray(data) ? data : [];
        setThreads(rows);
        if (rows.length > 0) setSelectedThread(rows[0]);
      })
      .catch((err) => active && setError(errorText(err, "Unable to load coaching threads.")))
      .finally(() => active && setLoading(false));
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (!selectedThread) return;
    let active = true;
    const url = role === "member"
      ? "coach-messages/"
      : `coach-messages/?member=${selectedThread.member_id}`;

    const fetchMsgs = () => {
      fetchAll(url)
        .then((rows) => {
          if (active) setMessages(rows || []);
        })
        .catch(() => {});
    };

    fetchMsgs();
    const timer = setInterval(fetchMsgs, 6000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [selectedThread, role]);

  const sendMessage = async (e) => {
    e.preventDefault();
    if (!draft.trim() || !selectedThread) return;
    setSending(true);
    setError("");
    try {
      const payload = { body: draft.trim() };
      if (isTrainer) payload.member = selectedThread.member_id;
      await api.post("coach-messages/", payload);
      setDraft("");
      await loadMessages(selectedThread);
      await loadThreads();
    } catch (err) {
      setError(errorText(err, "Could not send message."));
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="DIRECT COACHING"
        title="Coach Chat"
        description="Direct 1-on-1 messaging between members and their assigned trainer."
        actions={
          <Button variant="secondary" onClick={loadThreads}>
            <FiRefreshCw size={14} /> Refresh
          </Button>
        }
      />

      <Alert>{error}</Alert>

      {loading ? (
        <div className="rounded-3xl border border-[#e6ece8] bg-white p-10 text-center text-sm text-[#5e716d]">
          Loading coaching conversations...
        </div>
      ) : threads.length === 0 ? (
        <div className="rounded-3xl border border-[#e6ece8] bg-white p-10">
          <EmptyState
            icon={FiMessageSquare}
            title="No Coaching Thread Available"
            description="Members need an assigned trainer before coaching chat opens."
          />
        </div>
      ) : (
        <div className="grid gap-4 lg:grid-cols-3">
          <div className="rounded-3xl border border-[#e6ece8] bg-white p-3 space-y-2 shadow-sm">
            {threads.map((t) => {
              const active = selectedThread?.member_id === t.member_id;
              return (
                <button
                  key={t.member_id}
                  type="button"
                  onClick={() => setSelectedThread(t)}
                  className={`w-full rounded-xl p-3 text-left transition ${
                    active ? "bg-[#e3f4f1] text-[#162623]" : "hover:bg-[#fbf7f2]"
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-sm">
                      {role === "member" ? `Coach ${t.trainer_name}` : t.member_name}
                    </span>
                    {t.unread_count > 0 && <Badge variant="green">{t.unread_count} new</Badge>}
                  </div>
                  <p className="text-xs text-[#64748b] truncate mt-1">
                    {t.last_message || "Start a conversation"}
                  </p>
                </button>
              );
            })}
          </div>

          <div className="lg:col-span-2 rounded-3xl border border-[#e6ece8] bg-white flex flex-col h-[500px] shadow-sm">
            <div className="border-b border-[#e6ece8] px-5 py-3 flex items-center justify-between">
              <div>
                <h4 className="font-extrabold text-sm text-[#162623]">
                  {role === "member"
                    ? `Coach ${selectedThread?.trainer_name}`
                    : selectedThread?.member_name}
                </h4>
                <p className="text-xs text-[#64748b]">
                  {selectedThread?.trainer_specialization || "Coaching Thread"}
                </p>
              </div>
              {selectedThread && (
                <Button variant="secondary" onClick={() => loadMessages(selectedThread)}>
                  Sync
                </Button>
              )}
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-3 bg-[#f8faf9]">
              {messages.length === 0 ? (
                <p className="text-center text-sm text-[#7a8b87] pt-16">
                  No messages yet. Say hello!
                </p>
              ) : (
                messages.map((m) => {
                  const mine =
                    (role === "member" && m.sender_role === "member") ||
                    (role === "trainer" && m.sender_role === "trainer");
                  return (
                    <div
                      key={m.id}
                      className={`flex ${mine ? "justify-end" : "justify-start"}`}
                    >
                      <div
                        className={`max-w-[78%] rounded-2xl px-4 py-2.5 text-sm ${
                          mine
                            ? "bg-[#2a9d8f] text-white"
                            : "bg-white border border-[#e2e8f0] text-[#162623]"
                        }`}
                      >
                        <p>{m.body}</p>
                        <p
                          className={`mt-1 text-[10px] ${
                            mine ? "text-white/75" : "text-[#7a8b87]"
                          }`}
                        >
                          {m.sender_name} · {formatDate(m.created_at)}
                        </p>
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            {role !== "admin" && (
              <form
                onSubmit={sendMessage}
                className="border-t border-[#e6ece8] p-3 flex gap-2"
              >
                <input
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  placeholder="Write a message..."
                  className="flex-1 rounded-xl border border-[#dce6e2] px-3.5 py-2 text-sm outline-none focus:border-[#2a9d8f]"
                />
                <Button type="submit" disabled={sending || !draft.trim()}>
                  <FiSend size={14} /> Send
                </Button>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

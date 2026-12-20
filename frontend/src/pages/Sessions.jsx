import { useCallback, useEffect, useState } from "react";
import { FiCalendar, FiCheck, FiPlus, FiRefreshCw, FiX } from "react-icons/fi";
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

export default function Sessions() {
  const role = getRole();
  const canManage = role === "admin" || role === "trainer";

  const [tab, setTab] = useState("schedule");
  const [filterType, setFilterType] = useState("all");
  const [sessions, setSessions] = useState([]);
  const [bookings, setBookings] = useState([]);
  const [trainers, setTrainers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const [modalOpen, setModalOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState(() => ({
    title: "",
    session_type: "group_class",
    category: "hiit",
    trainer: "",
    date: new Date(Date.now() + 86400000).toISOString().slice(0, 10),
    start_time: "07:00",
    end_time: "08:00",
    capacity: "12",
    location: "Main Gym Floor",
    description: "",
  }));

  const loadAll = useCallback(async () => {
    try {
      const reqs = [fetchAll("sessions/"), fetchAll("bookings/")];
      if (role === "admin") reqs.push(fetchAll("trainers/"));
      const res = await Promise.all(reqs);
      setSessions(res[0] || []);
      setBookings(res[1] || []);
      if (role === "admin" && res[2]) setTrainers(res[2] || []);
      setError("");
    } catch (err) {
      setError(errorText(err, "Unable to load sessions."));
    } finally {
      setLoading(false);
    }
  }, [role]);

  useEffect(() => {
    let active = true;
    const reqs = [fetchAll("sessions/"), fetchAll("bookings/")];
    if (role === "admin") reqs.push(fetchAll("trainers/"));
    Promise.all(reqs)
      .then((res) => {
        if (!active) return;
        setSessions(res[0] || []);
        setBookings(res[1] || []);
        if (role === "admin" && res[2]) setTrainers(res[2] || []);
      })
      .catch((err) => active && setError(errorText(err, "Unable to load sessions.")))
      .finally(() => active && setLoading(false));
    return () => { active = false; };
  }, [role]);

  const bookSession = async (session) => {
    setError("");
    setMessage("");
    try {
      await api.post(`sessions/${session.id}/book/`);
      setMessage(`Booked "${session.title}".`);
      await loadAll();
    } catch (err) {
      setError(errorText(err, "Could not book session."));
    }
  };

  const cancelSessionBooking = async (session) => {
    setError("");
    setMessage("");
    try {
      await api.post(`sessions/${session.id}/cancel-booking/`);
      setMessage(`Cancelled booking for "${session.title}".`);
      await loadAll();
    } catch (err) {
      setError(errorText(err, "Could not cancel booking."));
    }
  };

  const joinWaitlist = async (session) => {
    setError("");
    setMessage("");
    try {
      const { data } = await api.post(`sessions/${session.id}/join-waitlist/`);
      setMessage(
        data.status === "booked"
          ? `Spot opened! Booked "${session.title}".`
          : `Added to waitlist for "${session.title}".`,
      );
      await loadAll();
    } catch (err) {
      setError(errorText(err, "Could not join waitlist."));
    }
  };

  const leaveWaitlist = async (session) => {
    setError("");
    setMessage("");
    try {
      await api.post(`sessions/${session.id}/leave-waitlist/`);
      setMessage(`Removed from waitlist for "${session.title}".`);
      await loadAll();
    } catch (err) {
      setError(errorText(err, "Could not leave waitlist."));
    }
  };

  const cancelBookingById = async (booking) => {
    setError("");
    try {
      await api.post(`bookings/${booking.id}/cancel/`);
      setMessage("Booking cancelled.");
      await loadAll();
    } catch (err) {
      setError(errorText(err, "Could not cancel booking."));
    }
  };

  const markBookingStatus = async (booking, status) => {
    try {
      await api.post(`bookings/${booking.id}/mark-status/`, { status });
      setMessage(`Marked ${booking.member_name} as ${titleCase(status)}.`);
      await loadAll();
    } catch (err) {
      setError(errorText(err, "Could not update booking status."));
    }
  };

  const cancelSession = async (session) => {
    try {
      await api.patch(`sessions/${session.id}/`, { status: "cancelled" });
      setMessage(`Cancelled session "${session.title}".`);
      await loadAll();
    } catch (err) {
      setError(errorText(err, "Could not cancel session."));
    }
  };

  const createSession = async (e) => {
    e.preventDefault();
    setSaving(true);
    setError("");
    try {
      const payload = {
        ...form,
        capacity: Number(form.capacity) || 12,
      };
      if (role !== "admin" || !form.trainer) delete payload.trainer;
      else payload.trainer = Number(form.trainer);
      await api.post("sessions/", payload);
      setModalOpen(false);
      setMessage("Session scheduled!");
      await loadAll();
    } catch (err) {
      setError(errorText(err, "Could not create session."));
    } finally {
      setSaving(false);
    }
  };

  const visibleSessions =
    filterType === "all" ? sessions : sessions.filter((s) => s.session_type === filterType);

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="CLASSES & COACHING SLOTS"
        title="Session Booking"
        description="Reserve group fitness classes and 1-on-1 Personal Training sessions."
        actions={
          <div className="flex flex-wrap gap-2">
            {canManage && (
              <Button onClick={() => setModalOpen(true)}>
                <FiPlus size={15} /> Schedule Session
              </Button>
            )}
            <Button variant="secondary" onClick={loadAll}>
              <FiRefreshCw size={14} /> Refresh
            </Button>
          </div>
        }
      />

      <Alert variant="success">{message}</Alert>
      <Alert>{error}</Alert>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => setTab("schedule")}
            className={`rounded-xl px-4 py-2 text-sm font-semibold transition ${
              tab === "schedule"
                ? "bg-[#2a9d8f] text-white"
                : "border border-[#dce6e2] bg-white text-[#3f524e]"
            }`}
          >
            Schedule ({visibleSessions.length})
          </button>
          <button
            type="button"
            onClick={() => setTab("bookings")}
            className={`rounded-xl px-4 py-2 text-sm font-semibold transition ${
              tab === "bookings"
                ? "bg-[#2a9d8f] text-white"
                : "border border-[#dce6e2] bg-white text-[#3f524e]"
            }`}
          >
            Bookings ({bookings.length})
          </button>
        </div>

        {tab === "schedule" && (
          <div className="flex gap-2">
            {[
              ["all", "All"],
              ["group_class", "Group Classes"],
              ["personal_training", "1-on-1 PT"],
            ].map(([val, lbl]) => (
              <button
                key={val}
                type="button"
                onClick={() => setFilterType(val)}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                  filterType === val
                    ? "bg-[#e3f4f1] text-[#1d6e64]"
                    : "border border-[#dce6e2] bg-white text-[#64748b]"
                }`}
              >
                {lbl}
              </button>
            ))}
          </div>
        )}
      </div>

      {loading ? (
        <div className="rounded-3xl border border-[#e6ece8] bg-white p-10 text-center text-sm text-[#5e716d]">
          Loading sessions...
        </div>
      ) : tab === "schedule" ? (
        visibleSessions.length === 0 ? (
          <div className="rounded-3xl border border-[#e6ece8] bg-white p-10">
            <EmptyState
              icon={FiCalendar}
              title="No Sessions Scheduled"
              description="Group fitness classes and trainer 1-on-1 slots appear here."
            />
          </div>
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {visibleSessions.map((s) => {
              const booked = Boolean(s.my_booking_id);
              const isScheduled = s.status === "scheduled";
              return (
                <div
                  key={s.id}
                  className="rounded-3xl border border-[#e6ece8] bg-white p-5 shadow-sm flex flex-col justify-between gap-4"
                >
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex gap-2">
                        <Badge variant={s.session_type === "personal_training" ? "teal" : "amber"}>
                          {s.session_type === "personal_training" ? "1-on-1 PT" : "Group Class"}
                        </Badge>
                        <Badge variant={isScheduled ? "green" : "rose"}>
                          {titleCase(s.status)}
                        </Badge>
                      </div>
                      <span className="text-xs font-bold text-[#2a9d8f]">
                        {s.seats_left} / {s.capacity} left
                        {Number(s.waitlist_count || 0) > 0 ? ` · ${s.waitlist_count} waitlisted` : ""}
                      </span>
                    </div>
                    <h3 className="text-base font-extrabold text-[#162623]">{s.title}</h3>
                    <p className="text-xs text-[#64748b]">
                      {formatDate(s.date)} · {String(s.start_time).slice(0, 5)} – {String(s.end_time).slice(0, 5)} · {s.location}
                    </p>
                    {s.trainer_name && (
                      <p className="text-xs font-semibold text-[#2a9d8f]">
                        Coach: {s.trainer_name}
                      </p>
                    )}
                    {s.description && <p className="text-sm text-[#3f524e]">{s.description}</p>}
                  </div>

                  <div className="flex flex-wrap gap-2">
                    {role === "member" && isScheduled && (
                      s.my_booking_status === "waitlisted" ? (
                        <Button variant="secondary" onClick={() => leaveWaitlist(s)}>
                          <FiX size={15} /> Waitlist #{s.my_waitlist_position || 1} (Leave)
                        </Button>
                      ) : booked ? (
                        <Button variant="secondary" onClick={() => cancelSessionBooking(s)}>
                          <FiX size={15} /> Cancel Booking
                        </Button>
                      ) : s.seats_left <= 0 ? (
                        <Button variant="secondary" onClick={() => joinWaitlist(s)}>
                          <FiPlus size={15} /> Join Waitlist
                        </Button>
                      ) : (
                        <Button onClick={() => bookSession(s)}>
                          <FiCheck size={15} /> Book Slot
                        </Button>
                      )
                    )}
                    {canManage && isScheduled && (
                      <Button variant="secondary" onClick={() => cancelSession(s)}>
                        Cancel Session
                      </Button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )
      ) : bookings.length === 0 ? (
        <div className="rounded-3xl border border-[#e6ece8] bg-white p-10">
          <EmptyState
            icon={FiCalendar}
            title="No Bookings Yet"
            description="Reserved classes and PT sessions appear here."
          />
        </div>
      ) : (
        <div className="space-y-3">
          {bookings.map((b) => (
            <div
              key={b.id}
              className="flex flex-wrap items-center justify-between gap-4 rounded-3xl border border-[#e6ece8] bg-white p-4 shadow-sm"
            >
              <div>
                <div className="flex items-center gap-2">
                  <h4 className="font-bold text-sm text-[#162623]">{b.session_title}</h4>
                  <Badge variant={b.status === "booked" || b.status === "attended" ? "green" : "rose"}>
                    {titleCase(b.status)}
                  </Badge>
                </div>
                <p className="text-xs text-[#64748b] mt-1">
                  {canManage ? `${b.member_name} · ` : ""}
                  {formatDate(b.session_date)} · {String(b.session_start_time).slice(0, 5)}
                </p>
              </div>
              {b.status === "booked" && (
                <div className="flex gap-2">
                  {canManage && (
                    <Button onClick={() => markBookingStatus(b, "attended")}>
                      Mark Attended
                    </Button>
                  )}
                  <Button variant="secondary" onClick={() => cancelBookingById(b)}>
                    Cancel
                  </Button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {modalOpen && (
        <Modal title="Schedule class or PT session" eyebrow="Sessions" onClose={() => setModalOpen(false)}>
          <form onSubmit={createSession} className="space-y-3">
            <input
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
              required
              placeholder="Session Title *"
              className="w-full rounded-xl border border-[#dce6e2] px-3 py-2 text-sm"
            />
            <div className="grid grid-cols-2 gap-3">
              <select
                value={form.session_type}
                onChange={(e) =>
                  setForm({
                    ...form,
                    session_type: e.target.value,
                    capacity: e.target.value === "personal_training" ? "1" : "12",
                  })
                }
                className="rounded-xl border border-[#dce6e2] px-3 py-2 text-sm"
              >
                <option value="group_class">Group Class</option>
                <option value="personal_training">1-on-1 PT</option>
              </select>
              <select
                value={form.category}
                onChange={(e) => setForm({ ...form, category: e.target.value })}
                className="rounded-xl border border-[#dce6e2] px-3 py-2 text-sm"
              >
                <option value="hiit">HIIT</option>
                <option value="strength">Strength</option>
                <option value="yoga">Yoga</option>
                <option value="cardio">Cardio &amp; Spin</option>
                <option value="mobility">Mobility</option>
                <option value="pt">Personal Training</option>
              </select>
            </div>
            {role === "admin" && trainers.length > 0 && (
              <select
                value={form.trainer}
                onChange={(e) => setForm({ ...form, trainer: e.target.value })}
                className="w-full rounded-xl border border-[#dce6e2] px-3 py-2 text-sm"
              >
                <option value="">Optional Coach / Trainer</option>
                {trainers.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.username}
                  </option>
                ))}
              </select>
            )}
            <div className="grid grid-cols-3 gap-2">
              <input
                type="date"
                value={form.date}
                onChange={(e) => setForm({ ...form, date: e.target.value })}
                required
                className="rounded-xl border border-[#dce6e2] px-3 py-2 text-sm"
              />
              <input
                type="time"
                value={form.start_time}
                onChange={(e) => setForm({ ...form, start_time: e.target.value })}
                required
                className="rounded-xl border border-[#dce6e2] px-3 py-2 text-sm"
              />
              <input
                type="time"
                value={form.end_time}
                onChange={(e) => setForm({ ...form, end_time: e.target.value })}
                required
                className="rounded-xl border border-[#dce6e2] px-3 py-2 text-sm"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <input
                type="number"
                min="1"
                value={form.capacity}
                onChange={(e) => setForm({ ...form, capacity: e.target.value })}
                placeholder="Capacity"
                className="rounded-xl border border-[#dce6e2] px-3 py-2 text-sm"
              />
              <input
                value={form.location}
                onChange={(e) => setForm({ ...form, location: e.target.value })}
                placeholder="Location"
                className="rounded-xl border border-[#dce6e2] px-3 py-2 text-sm"
              />
            </div>
            <textarea
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              rows={2}
              placeholder="Description..."
              className="w-full rounded-xl border border-[#dce6e2] px-3 py-2 text-sm"
            />
            <div className="flex justify-end gap-2">
              <Button variant="secondary" type="button" onClick={() => setModalOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={saving}>
                {saving ? "Saving..." : "Publish Session"}
              </Button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
}

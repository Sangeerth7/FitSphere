import { useCallback, useEffect, useState } from "react";
import { FiCalendar, FiEdit2, FiEye, FiPlus, FiRefreshCw, FiSave, FiTrash2 } from "react-icons/fi";
import api from "../services/api";
import Loading from "../components/Loading";
import Table from "../components/Table";
import Badge from "../components/ui/Badge";
import Button from "../components/ui/Button";
import PageHeader from "../components/ui/PageHeader";
import Alert from "../components/ui/Alert";
import Modal from "../components/ui/Modal";
import { Field, SelectField } from "../components/ui/Field";
import QrScannerPanel from "../components/QrScannerPanel";
import { getRows } from "../utils/response";

const blankRecord = { member: "", check_in: "", check_out: "", status: "present" };
const messageFrom = (err, fallback) =>
  err.response?.data?.detail ||
  Object.values(err.response?.data || {}).flat().join(" ") ||
  fallback;

function statusVariant(status) {
  switch (status?.toLowerCase()) {
    case "present": return "teal";
    case "absent":  return "red";
    default:        return "default";
  }
}

export default function Attendance() {
  const [records, setRecords] = useState([]);
  const [members, setMembers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [form, setForm] = useState(blankRecord);
  const [editingId, setEditingId] = useState(null);
  const [selected, setSelected] = useState(null);
  const [formOpen, setFormOpen] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [ar, mr] = await Promise.all([api.get("attendance/"), api.get("members/")]);
      setRecords(getRows(ar.data));
      setMembers(getRows(mr.data));
    } catch (err) {
      setError(messageFrom(err, "Unable to load attendance records."));
    } finally {
      setLoading(false);
    }
  }, []);

  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { load(); }, [load]);

  const memberName = (id) =>
    members.find((m) => m.id === id)?.user || `Member #${id}`;

  const change = (e) => {
    const { name, value } = e.target;
    setForm((prev) => ({ ...prev, [name]: value }));
  };

  const openCreate = () => {
    setEditingId(null);
    setForm(blankRecord);
    setError("");
    setSuccess("");
    setFormOpen(true);
  };

  const openEdit = (record) => {
    setEditingId(record.id);
    setForm({
      member:    record.member,
      check_in:  record.check_in || "",
      check_out: record.check_out || "",
      status:    record.status,
    });
    setError("");
    setSuccess("");
    setFormOpen(true);
  };

  const save = async (e) => {
    e.preventDefault();
    setSaving(true);
    setError("");
    setSuccess("");
    try {
      const payload = {
        member:    Number(form.member),
        check_in:  form.check_in,
        check_out: form.check_out || null,
        status:    form.status,
      };
      if (editingId) {
        await api.patch(`attendance/${editingId}/`, payload);
        setSuccess("Attendance updated successfully.");
      } else {
        await api.post("attendance/", payload);
        setSuccess("Attendance marked successfully.");
      }
      setFormOpen(false);
      await load();
    } catch (err) {
      setError(messageFrom(err, "Unable to save attendance."));
    } finally {
      setSaving(false);
    }
  };

  const remove = async (record) => {
    if (!window.confirm(`Delete attendance record #${record.id}?`)) return;
    setError("");
    setSuccess("");
    try {
      await api.delete(`attendance/${record.id}/`);
      setSuccess("Attendance record deleted successfully.");
      await load();
    } catch (err) {
      setError(messageFrom(err, "Unable to delete attendance."));
    }
  };

  const columns = [
    { key: "id",       label: "#",        render: (row) => <span className="text-[#7a8b87] text-xs">#{row.id}</span> },
    { key: "member",   label: "Member",   render: (row) => <span className="font-semibold text-[#162623]">{memberName(row.member)}</span> },
    { key: "date",     label: "Date" },
    {
      key: "check_in",
      label: "Check in",
      render: (row) => (
        <span className="rounded-full bg-[#e3f4f1] px-2.5 py-0.5 text-[12px] font-semibold text-[#1d6e64]">
          {row.check_in || "—"}
        </span>
      ),
    },
    {
      key: "check_out",
      label: "Check out",
      render: (row) =>
        row.check_out ? (
          <span className="rounded-full bg-[#f2efe9] px-2.5 py-0.5 text-[12px] font-semibold text-[#4c5e5a]">
            {row.check_out}
          </span>
        ) : (
          <span className="text-xs font-medium text-[#f28466]">Still in</span>
        ),
    },
    { key: "status", label: "Status", render: (row) => <Badge variant={statusVariant(row.status)}>{row.status}</Badge> },
    {
      key: "actions",
      label: "Actions",
      render: (row) => (
        <div className="flex gap-1">
          <button onClick={() => setSelected(row)} title="View record" className="rounded-lg p-2 text-[#7a8b87] hover:bg-[#f2efe9] hover:text-[#162623] transition">
            <FiEye size={14} />
          </button>
          <button onClick={() => openEdit(row)} title="Edit attendance" className="rounded-lg p-2 text-[#7a8b87] hover:bg-[#e3f4f1] hover:text-[#1d6e64] transition">
            <FiEdit2 size={14} />
          </button>
          <button onClick={() => remove(row)} title="Delete attendance" className="rounded-lg p-2 text-[#7a8b87] hover:bg-rose-50 hover:text-rose-600 transition">
            <FiTrash2 size={14} />
          </button>
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Daily Operations"
        title="Attendance"
        description="Mark check-ins, record check-outs, and monitor member attendance."
        actions={
          <>
            <Button onClick={openCreate}>
              <FiPlus size={15} /> Mark attendance
            </Button>
            <Button variant="secondary" onClick={load}>
              <FiRefreshCw size={14} /> Refresh
            </Button>
          </>
        }
      />

      <Alert variant="error">{error}</Alert>
      <Alert variant="success">{success}</Alert>

      <QrScannerPanel onScanned={() => load()} />

      <div className="overflow-hidden rounded-3xl border border-[#e6ece8] bg-white/95 shadow-[0_10px_28px_-14px_rgba(22,38,35,0.10)]">
        {loading ? <div className="px-5"><Loading label="Loading attendance…" /></div> : (
          <Table rows={records} columns={columns} empty="No attendance records found" />
        )}
      </div>

      {/* Create / Edit modal */}
      {formOpen && (
        <Modal
          title={editingId ? "Edit attendance" : "Mark attendance"}
          eyebrow="Daily Operations"
          onClose={() => setFormOpen(false)}
          size="sm"
        >
          <form onSubmit={save} className="space-y-4">
            <Alert variant="error">{error}</Alert>

            <SelectField label="Member" name="member" value={form.member} onChange={change} required>
              <option value="">Select member</option>
              {members.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.user || `Member #${m.id}`}
                </option>
              ))}
            </SelectField>

            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Check in" name="check_in" type="time" value={form.check_in} onChange={change} required />
              <Field label="Check out" name="check_out" type="time" value={form.check_out} onChange={change} />
            </div>

            <SelectField label="Status" name="status" value={form.status} onChange={change}>
              <option value="present">Present</option>
              <option value="absent">Absent</option>
            </SelectField>

            <div className="flex items-start gap-2 rounded-2xl border border-[#dce6e2] bg-[#fbf7f2] px-3 py-2.5 text-xs text-[#4c5e5a]">
              <FiCalendar size={13} className="mt-0.5 shrink-0 text-[#2a9d8f]" />
              The API assigns today&apos;s date and prevents duplicate attendance for the same member on the same day.
            </div>

            <div className="flex justify-end gap-3 border-t border-[#eff4f1] pt-4">
              <Button type="button" variant="secondary" onClick={() => setFormOpen(false)}>Cancel</Button>
              <Button type="submit" loading={saving}>
                <FiSave size={14} /> {saving ? "Saving…" : "Save attendance"}
              </Button>
            </div>
          </form>
        </Modal>
      )}

      {/* View details modal */}
      {selected && (
        <Modal
          title={`Record #${selected.id}`}
          eyebrow="Attendance details"
          onClose={() => setSelected(null)}
          size="sm"
        >
          <dl className="divide-y divide-[#eff4f1] text-sm">
            {[
              ["Member",    memberName(selected.member)],
              ["Date",      selected.date],
              ["Check in",  selected.check_in],
              ["Check out", selected.check_out || "Still checked in"],
            ].map(([label, value]) => (
              <div key={label} className="flex justify-between gap-4 py-3">
                <dt className="text-[#7a8b87]">{label}</dt>
                <dd className="text-right font-semibold text-[#162623]">{value || "—"}</dd>
              </div>
            ))}
            <div className="flex justify-between gap-4 py-3">
              <dt className="text-[#7a8b87]">Status</dt>
              <dd><Badge variant={statusVariant(selected.status)}>{selected.status}</Badge></dd>
            </div>
          </dl>
          <div className="mt-4 flex justify-end border-t border-[#eff4f1] pt-4">
            <Button size="sm" onClick={() => setSelected(null)}>Close</Button>
          </div>
        </Modal>
      )}
    </div>
  );
}

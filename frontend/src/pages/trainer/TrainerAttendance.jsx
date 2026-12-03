import { useEffect, useState } from "react";
import PageHeader from "../../components/ui/PageHeader";
import Button from "../../components/ui/Button";
import Alert from "../../components/ui/Alert";
import Badge from "../../components/ui/Badge";
import Modal from "../../components/ui/Modal";
import { SelectField, Field } from "../../components/ui/Field";
import Table from "../../components/Table";
import QrScannerPanel from "../../components/QrScannerPanel";
import api from "../../services/api";
import { fetchAll } from "../../services/lists";
import { errorText, formatDate, titleCase } from "../../utils/response";

const emptyForm = { member: "", check_in: "09:00", check_out: "", status: "present" };

export default function TrainerAttendance() {
  const [records, setRecords] = useState([]);
  const [members, setMembers] = useState([]);
  const [form, setForm] = useState(emptyForm);
  const [open, setOpen] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const load = async () => {
    setLoading(true);
    try {
      const [attendance, people] = await Promise.all([fetchAll("attendance/"), fetchAll("members/")]);
      setRecords(attendance);
      setMembers(people);
      setError("");
    } catch (err) {
      setError(errorText(err, "Attendance could not be loaded."));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    let active = true;
    Promise.all([fetchAll("attendance/"), fetchAll("members/")])
      .then(([attendance, people]) => {
        if (!active) return;
        setRecords(attendance);
        setMembers(people);
      })
      .catch((err) => active && setError(errorText(err, "Attendance could not be loaded.")))
      .finally(() => active && setLoading(false));
    return () => {
      active = false;
    };
  }, []);

  const save = async (event) => {
    event.preventDefault();
    setSaving(true);
    setError("");
    setMessage("");
    const payload = {
      member: Number(form.member),
      check_in: form.check_in,
      check_out: form.check_out || null,
      status: form.status,
    };
    try {
      if (editingId) await api.patch(`attendance/${editingId}/`, payload);
      else await api.post("attendance/", payload);
      setMessage(editingId ? "Attendance updated." : "Attendance marked for today.");
      setOpen(false);
      await load();
    } catch (err) {
      setError(errorText(err, "Could not save attendance. A member can only have one record per day."));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Floor"
        title="Attendance"
        description="Mark who is in the gym today. The date is set by the server, and each member can appear once per day."
        actions={<Button onClick={() => { setEditingId(null); setForm(emptyForm); setOpen(true); }}>Mark attendance</Button>}
      />
      <Alert variant="success">{message}</Alert>
      <Alert>{error}</Alert>
      <QrScannerPanel onScanned={() => load()} />
      <div className="overflow-hidden rounded-3xl border border-[#e6ece8] bg-white shadow-sm">
        <Table
          loading={loading}
          rows={records}
          empty="No attendance records yet."
          columns={[
            { key: "member_name", label: "Member", render: (row) => row.member_name || `Member #${row.member}` },
            { key: "date", label: "Date", render: (row) => formatDate(row.date) },
            { key: "check_in", label: "Check in", render: (row) => String(row.check_in).slice(0, 5) },
            { key: "check_out", label: "Check out", render: (row) => row.check_out ? String(row.check_out).slice(0, 5) : "—" },
            { key: "status", label: "Status", render: (row) => <Badge variant={row.status === "present" ? "green" : "rose"}>{titleCase(row.status)}</Badge> },
            {
              key: "edit",
              label: "",
              render: (row) => (
                <button
                  className="text-[12px] font-semibold text-[#2a9d8f]"
                  onClick={() => {
                    setEditingId(row.id);
                    setForm({
                      member: String(row.member),
                      check_in: String(row.check_in).slice(0, 5),
                      check_out: row.check_out ? String(row.check_out).slice(0, 5) : "",
                      status: row.status,
                    });
                    setOpen(true);
                  }}
                >
                  Edit
                </button>
              ),
            },
          ]}
        />
      </div>
      {open && (
        <Modal title={editingId ? "Update attendance" : "Mark attendance"} eyebrow="Today" onClose={() => setOpen(false)}>
          <form className="space-y-4" onSubmit={save}>
            <SelectField label="Member" required value={form.member} onChange={(event) => setForm({ ...form, member: event.target.value })}>
              <option value="">Choose a member…</option>
              {members.map((member) => (
                <option key={member.id} value={member.id}>{member.username || `Member #${member.id}`}</option>
              ))}
            </SelectField>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Check in" type="time" required value={form.check_in} onChange={(event) => setForm({ ...form, check_in: event.target.value })} />
              <Field label="Check out" type="time" value={form.check_out} onChange={(event) => setForm({ ...form, check_out: event.target.value })} />
            </div>
            <SelectField label="Status" value={form.status} onChange={(event) => setForm({ ...form, status: event.target.value })}>
              <option value="present">Present</option>
              <option value="absent">Absent</option>
            </SelectField>
            <div className="flex justify-end gap-2">
              <Button variant="secondary" onClick={() => setOpen(false)}>Cancel</Button>
              <Button type="submit" loading={saving}>Save</Button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
}

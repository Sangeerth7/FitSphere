import { useCallback, useEffect, useMemo, useState } from "react";
import { FiEdit2, FiHeart, FiPlus, FiRefreshCw, FiSave, FiTrash2 } from "react-icons/fi";
import api from "../services/api";
import Loading from "../components/Loading";
import Table from "../components/Table";
import Badge from "../components/ui/Badge";
import Button from "../components/ui/Button";
import PageHeader from "../components/ui/PageHeader";
import Alert from "../components/ui/Alert";
import Modal from "../components/ui/Modal";
import { SelectField, Field } from "../components/ui/Field";
import { getRows } from "../utils/response";

const blankEnrollment = { member: "", plan: "", start_date: "", status: "active" };
const messageFrom = (err, fallback) =>
  err.response?.data?.detail ||
  Object.values(err.response?.data || {}).flat().join(" ") ||
  fallback;

function statusVariant(status) {
  switch (status?.toLowerCase()) {
    case "active":    return "teal";
    case "expired":   return "slate";
    case "cancelled": return "red";
    default:          return "default";
  }
}

export default function Enrollments() {
  const [enrollments, setEnrollments] = useState([]);
  const [members, setMembers] = useState([]);
  const [plans, setPlans] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [form, setForm] = useState(blankEnrollment);
  const [editingId, setEditingId] = useState(null);
  const [formOpen, setFormOpen] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [er, mr, pr] = await Promise.all([
        api.get("enrollments/"),
        api.get("members/"),
        api.get("plans/"),
      ]);
      setEnrollments(getRows(er.data));
      setMembers(getRows(mr.data));
      setPlans(getRows(pr.data));
    } catch (err) {
      setError(messageFrom(err, "Unable to load enrollment data."));
    } finally {
      setLoading(false);
    }
  }, []);

  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { load(); }, [load]);

  const selectedPlan = useMemo(
    () => plans.find((p) => String(p.id) === String(form.plan)),
    [plans, form.plan]
  );

  const estimatedEndDate = useMemo(() => {
    if (!form.start_date || !selectedPlan) return "";
    const d = new Date(`${form.start_date}T00:00:00`);
    d.setMonth(d.getMonth() + Number(selectedPlan.duration_months));
    return d.toISOString().slice(0, 10);
  }, [form.start_date, selectedPlan]);

  const change = (e) => {
    const { name, value } = e.target;
    setForm((prev) => ({ ...prev, [name]: value }));
  };

  const memberName = (id) =>
    members.find((m) => m.id === id)?.user || `Member #${id}`;

  const planName = (id) =>
    plans.find((p) => p.id === id)?.name || `Plan #${id}`;

  const openCreate = () => {
    setEditingId(null);
    setForm(blankEnrollment);
    setError("");
    setSuccess("");
    setFormOpen(true);
  };

  const openEdit = (enrollment) => {
    setEditingId(enrollment.id);
    setForm({
      member:     enrollment.member,
      plan:       enrollment.plan,
      start_date: enrollment.start_date,
      status:     enrollment.status,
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
        member:     Number(form.member),
        plan:       Number(form.plan),
        start_date: form.start_date,
        status:     form.status,
      };
      if (editingId) {
        await api.patch(`enrollments/${editingId}/`, payload);
        setSuccess("Enrollment updated successfully.");
      } else {
        await api.post("enrollments/", payload);
        setSuccess("Enrollment created successfully.");
      }
      setFormOpen(false);
      await load();
    } catch (err) {
      setError(messageFrom(err, "Unable to save enrollment."));
    } finally {
      setSaving(false);
    }
  };

  const remove = async (enrollment) => {
    if (!window.confirm(`Delete enrollment #${enrollment.id}?`)) return;
    setError("");
    setSuccess("");
    try {
      await api.delete(`enrollments/${enrollment.id}/`);
      setSuccess("Enrollment deleted successfully.");
      await load();
    } catch (err) {
      setError(messageFrom(err, "Unable to delete enrollment."));
    }
  };

  const columns = [
    { key: "id",     label: "#",      render: (row) => <span className="text-[#4d6075] text-xs">#{row.id}</span> },
    { key: "member", label: "Member", render: (row) => <span className="font-medium text-[#c8d6e5]">{memberName(row.member)}</span> },
    { key: "plan",   label: "Plan",   render: (row) => planName(row.plan) },
    { key: "start_date", label: "Starts" },
    { key: "end_date",   label: "Ends",   render: (row) => row.end_date || "—" },
    { key: "status", label: "Status", render: (row) => <Badge variant={statusVariant(row.status)}>{row.status}</Badge> },
    {
      key: "actions",
      label: "Actions",
      render: (row) => (
        <div className="flex gap-1">
          <button onClick={() => openEdit(row)} title="Edit enrollment" className="rounded-lg p-2 text-[#4d6075] hover:bg-[#0f3a37] hover:text-[#14b8a6] transition">
            <FiEdit2 size={14} />
          </button>
          <button onClick={() => remove(row)} title="Delete enrollment" className="rounded-lg p-2 text-[#4d6075] hover:bg-red-950/50 hover:text-red-400 transition">
            <FiTrash2 size={14} />
          </button>
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Membership"
        title="Enrollments"
        description="Assign members to plans and track their calculated expiry dates."
        actions={
          <>
            <Button onClick={openCreate}>
              <FiPlus size={15} /> Add enrollment
            </Button>
            <Button variant="secondary" onClick={load}>
              <FiRefreshCw size={14} /> Refresh
            </Button>
          </>
        }
      />

      <Alert variant="error">{error}</Alert>
      <Alert variant="success">{success}</Alert>

      <div className="overflow-hidden rounded-2xl border border-[#1e2a3a] bg-[#141c26]">
        {loading ? <div className="px-5"><Loading label="Loading enrollments…" /></div> : (
          <Table rows={enrollments} columns={columns} empty="No enrollments found" />
        )}
      </div>

      {formOpen && (
        <Modal
          title={editingId ? "Edit enrollment" : "Add enrollment"}
          eyebrow="Membership"
          onClose={() => setFormOpen(false)}
          size="md"
        >
          <form onSubmit={save} className="space-y-4">
            <Alert variant="error">{error}</Alert>
            <div className="grid gap-4 sm:grid-cols-2">
              <SelectField label="Member" name="member" value={form.member} onChange={change} required>
                <option value="">Select member</option>
                {members.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.user || `Member #${m.id}`}
                  </option>
                ))}
              </SelectField>

              <SelectField label="Plan" name="plan" value={form.plan} onChange={change} required>
                <option value="">Select plan</option>
                {plans.filter((p) => p.active).map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} · {p.duration_months} months
                  </option>
                ))}
              </SelectField>

              <Field label="Start date" name="start_date" type="date" value={form.start_date} onChange={change} required />

              <SelectField label="Status" name="status" value={form.status} onChange={change}>
                <option value="active">Active</option>
                <option value="expired">Expired</option>
                <option value="cancelled">Cancelled</option>
              </SelectField>
            </div>

            {estimatedEndDate && (
              <div className="flex items-start gap-2.5 rounded-xl border border-[#0f3a37] bg-[#0a2e2c] px-4 py-3 text-sm text-[#14b8a6]">
                <FiHeart size={14} className="mt-0.5 shrink-0" />
                <div>
                  <span className="font-semibold">Estimated end date: </span>
                  <span>{estimatedEndDate}</span>
                  <span className="ml-1 text-xs text-[#0d9488]">
                    (API calculates the authoritative date)
                  </span>
                </div>
              </div>
            )}

            <div className="flex justify-end gap-3 border-t border-[#1e2a3a] pt-4">
              <Button type="button" variant="secondary" onClick={() => setFormOpen(false)}>Cancel</Button>
              <Button type="submit" loading={saving}>
                <FiSave size={14} /> {saving ? "Saving…" : "Save enrollment"}
              </Button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
}

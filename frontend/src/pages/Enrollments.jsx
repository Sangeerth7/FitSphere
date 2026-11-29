import { useCallback, useEffect, useMemo, useState } from "react";
import { FiEdit2, FiHeart, FiPlus, FiRefreshCw, FiRotateCw, FiSave, FiTrash2 } from "react-icons/fi";
import api from "../services/api";
import { fetchAll } from "../services/lists";
import Loading from "../components/Loading";
import Table from "../components/Table";
import Badge from "../components/ui/Badge";
import Button from "../components/ui/Button";
import PageHeader from "../components/ui/PageHeader";
import Alert from "../components/ui/Alert";
import Modal from "../components/ui/Modal";
import { SelectField, Field } from "../components/ui/Field";
import { titleCase } from "../utils/response";

const blankEnrollment = {
  member: "",
  plan: "",
  start_date: "",
  discount_amount: "0",
  gst_rate: "18",
  status: "pending_payment",
};

const messageFrom = (err, fallback) =>
  err.response?.data?.detail ||
  Object.values(err.response?.data || {}).flat().join(" ") ||
  fallback;

function statusVariant(status) {
  switch (status?.toLowerCase()) {
    case "active":          return "teal";
    case "pending_payment": return "amber";
    case "expired":         return "slate";
    case "cancelled":       return "red";
    default:                return "default";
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
        fetchAll("enrollments/"),
        fetchAll("members/"),
        fetchAll("plans/"),
      ]);
      setEnrollments(er);
      setMembers(mr);
      setPlans(pr);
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

  const billingPreview = useMemo(() => {
    if (!selectedPlan) return null;
    const subtotal = Number(selectedPlan.price || 0);
    const discount = Math.max(0, Number(form.discount_amount || 0));
    const taxable = Math.max(0, subtotal - discount);
    const gstRate = Math.max(0, Number(form.gst_rate ?? 18));
    const gst = +(taxable * (gstRate / 100)).toFixed(2);
    const total = +(taxable + gst).toFixed(2);
    return { subtotal, discount, gstRate, gst, total };
  }, [selectedPlan, form.discount_amount, form.gst_rate]);

  const change = (e) => {
    const { name, value } = e.target;
    setForm((prev) => ({ ...prev, [name]: value }));
  };

  const memberName = (row) =>
    row.member_name ||
    members.find((m) => m.id === row.member)?.username ||
    `Member #${row.member}`;

  const planName = (row) =>
    row.plan_name ||
    plans.find((p) => p.id === row.plan)?.name ||
    `Plan #${row.plan}`;

  const openCreate = () => {
    setEditingId(null);
    setForm({
      ...blankEnrollment,
      start_date: new Date().toISOString().slice(0, 10),
    });
    setError("");
    setSuccess("");
    setFormOpen(true);
  };

  const openEdit = (enrollment) => {
    setEditingId(enrollment.id);
    setForm({
      member:          enrollment.member,
      plan:            enrollment.plan,
      start_date:      enrollment.start_date,
      discount_amount: String(enrollment.discount_amount ?? "0"),
      gst_rate:        String(enrollment.gst_rate ?? "18"),
      status:          enrollment.status,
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
        member:          Number(form.member),
        plan:            Number(form.plan),
        start_date:      form.start_date,
        discount_amount: Number(form.discount_amount || 0).toFixed(2),
        gst_rate:        Number(form.gst_rate ?? 18).toFixed(2),
        status:          form.status,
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

  const renew = async (enrollment) => {
    setError("");
    setSuccess("");
    try {
      const { data: renewed } = await api.post(`enrollments/${enrollment.id}/renew/`);
      setSuccess(
        `Renewed ${memberName(enrollment)} (${renewed.plan_name}) starting ${renewed.start_date}.`
      );
      await load();
    } catch (err) {
      setError(messageFrom(err, "Unable to renew enrollment."));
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
    { key: "member", label: "Member", render: (row) => <span className="font-medium text-[#c8d6e5]">{memberName(row)}</span> },
    { key: "plan",   label: "Plan",   render: (row) => planName(row) },
    { key: "start_date", label: "Dates", render: (row) => `${row.start_date} → ${row.end_date || "—"}` },
    {
      key: "total_amount",
      label: "Billing",
      render: (row) => (
        <div className="text-xs leading-tight">
          <div className="font-bold text-[#1a2e1f]">
            ₹{Number(row.total_amount ?? row.plan_price ?? 0).toLocaleString()}
          </div>
          {Number(row.due_amount || 0) > 0 ? (
            <span className="font-semibold text-amber-600">
              Due ₹{Number(row.due_amount).toLocaleString()}
            </span>
          ) : (
            <span className="text-[#3a7c59]">Settled</span>
          )}
        </div>
      ),
    },
    { key: "status", label: "Status", render: (row) => <Badge variant={statusVariant(row.status)}>{titleCase(row.status)}</Badge> },
    {
      key: "actions",
      label: "Actions",
      render: (row) => (
        <div className="flex gap-1">
          <button onClick={() => renew(row)} title="Renew enrollment" className="rounded-lg p-2 text-[#4d6075] hover:bg-[#e8f5ee] hover:text-[#2d6347] transition">
            <FiRotateCw size={14} />
          </button>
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
        description="Assign plans with GST/discount billing, approve renewals, and track due balances."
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
                    {m.username || `Member #${m.id}`}
                  </option>
                ))}
              </SelectField>

              <SelectField label="Plan" name="plan" value={form.plan} onChange={change} required>
                <option value="">Select plan</option>
                {plans.filter((p) => p.active).map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} · ₹{p.price} · {p.duration_months} mo
                  </option>
                ))}
              </SelectField>

              <Field label="Start date" name="start_date" type="date" value={form.start_date} onChange={change} required />

              <SelectField label="Status" name="status" value={form.status} onChange={change}>
                <option value="pending_payment">Pending Payment</option>
                <option value="active">Active</option>
                <option value="expired">Expired</option>
                <option value="cancelled">Cancelled</option>
              </SelectField>

              <Field
                label="Discount (₹)"
                name="discount_amount"
                type="number"
                min="0"
                step="0.01"
                value={form.discount_amount}
                onChange={change}
              />

              <Field
                label="GST (%)"
                name="gst_rate"
                type="number"
                min="0"
                step="0.01"
                value={form.gst_rate}
                onChange={change}
              />
            </div>

            {billingPreview && (
              <div className="rounded-xl border border-[#d1ddd3] bg-[#f5f7f5] p-3 text-xs text-[#4a5c4f] space-y-1">
                <div className="flex justify-between">
                  <span>Plan subtotal</span>
                  <span>₹{billingPreview.subtotal.toLocaleString()}</span>
                </div>
                <div className="flex justify-between">
                  <span>Discount</span>
                  <span>−₹{billingPreview.discount.toLocaleString()}</span>
                </div>
                <div className="flex justify-between">
                  <span>GST ({billingPreview.gstRate}%)</span>
                  <span>+₹{billingPreview.gst.toLocaleString()}</span>
                </div>
                <div className="flex justify-between border-t border-[#d1ddd3] pt-1 text-sm font-bold text-[#1a2e1f]">
                  <span>Total payable</span>
                  <span>₹{billingPreview.total.toLocaleString()}</span>
                </div>
              </div>
            )}

            {estimatedEndDate && (
              <div className="flex items-start gap-2.5 rounded-xl border border-[#0f3a37] bg-[#0a2e2c] px-4 py-3 text-sm text-[#14b8a6]">
                <FiHeart size={14} className="mt-0.5 shrink-0" />
                <div>
                  <span className="font-semibold">Estimated end date: </span>
                  <span>{estimatedEndDate}</span>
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

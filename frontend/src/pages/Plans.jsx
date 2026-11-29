import { useCallback, useEffect, useState } from "react";
import { FiBarChart2, FiEdit2, FiEye, FiPlus, FiRefreshCw, FiSave, FiTrash2 } from "react-icons/fi";
import api from "../services/api";
import Loading from "../components/Loading";
import Badge from "../components/ui/Badge";
import Button from "../components/ui/Button";
import PageHeader from "../components/ui/PageHeader";
import Alert from "../components/ui/Alert";
import Modal from "../components/ui/Modal";
import { Field, CheckField } from "../components/ui/Field";
import { getRows } from "../utils/response";

const blankPlan = { name: "", price: "", duration_months: "", description: "", active: true };
const messageFrom = (err, fallback) =>
  err.response?.data?.detail ||
  Object.values(err.response?.data || {}).flat().join(" ") ||
  fallback;

function PlanCard({ plan, onView, onEdit, onDelete }) {
  return (
    <div className="group relative flex flex-col overflow-hidden rounded-2xl border border-[#1e2a3a] bg-[#141c26] p-5 transition hover:border-[#253347] hover:bg-[#1a2233]">
      {/* Status badge */}
      <div className="flex items-start justify-between">
        <Badge variant={plan.active ? "teal" : "slate"}>
          {plan.active ? "Active" : "Inactive"}
        </Badge>
        <div className="flex gap-1 opacity-0 transition group-hover:opacity-100">
          <button onClick={() => onView(plan)} className="rounded-lg p-1.5 text-[#4d6075] hover:bg-[#1e2a3a] hover:text-[#f0f4f8]" title="View plan">
            <FiEye size={13} />
          </button>
          <button onClick={() => onEdit(plan)} className="rounded-lg p-1.5 text-[#4d6075] hover:bg-[#0f3a37] hover:text-[#14b8a6]" title="Edit plan">
            <FiEdit2 size={13} />
          </button>
          <button onClick={() => onDelete(plan)} className="rounded-lg p-1.5 text-[#4d6075] hover:bg-red-950/50 hover:text-red-400" title="Delete plan">
            <FiTrash2 size={13} />
          </button>
        </div>
      </div>

      {/* Plan name */}
      <h3 className="mt-4 font-display text-lg font-bold text-[#f0f4f8]">{plan.name}</h3>

      {/* Price */}
      <div className="mt-2 flex items-baseline gap-1">
        <span className="font-display text-2xl font-bold text-[#14b8a6]">
          ₹{Number(plan.price).toLocaleString()}
        </span>
        <span className="text-xs text-[#4d6075]">
          / {plan.duration_months} {plan.duration_months === 1 ? "month" : "months"}
        </span>
      </div>

      {/* Description */}
      {plan.description && (
        <p className="mt-3 text-[13px] leading-5 text-[#4d6075] line-clamp-3">
          {plan.description}
        </p>
      )}

      {/* Footer */}
      <div className="mt-4 border-t border-[#1e2a3a] pt-4 flex items-center justify-between text-xs text-[#4d6075]">
        <span>Duration</span>
        <span className="font-semibold text-[#8fa3b8]">
          {plan.duration_months} {plan.duration_months === 1 ? "month" : "months"}
        </span>
      </div>
    </div>
  );
}

export default function Plans() {
  const [plans, setPlans] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [form, setForm] = useState(blankPlan);
  const [editingId, setEditingId] = useState(null);
  const [selected, setSelected] = useState(null);
  const [formOpen, setFormOpen] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const { data } = await api.get("plans/");
      setPlans(getRows(data));
    } catch (err) {
      setError(messageFrom(err, "Unable to load membership plans."));
    } finally {
      setLoading(false);
    }
  }, []);

  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { load(); }, [load]);

  const change = (e) => {
    const { name, value, type, checked } = e.target;
    setForm((prev) => ({ ...prev, [name]: type === "checkbox" ? checked : value }));
  };

  const openCreate = () => {
    setEditingId(null);
    setForm(blankPlan);
    setError("");
    setSuccess("");
    setFormOpen(true);
  };

  const openEdit = (plan) => {
    setEditingId(plan.id);
    setForm({
      name:             plan.name || "",
      price:            plan.price || "",
      duration_months:  plan.duration_months || "",
      description:      plan.description || "",
      active:           plan.active,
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
      const payload = { ...form, price: form.price, duration_months: Number(form.duration_months) };
      if (editingId) {
        await api.patch(`plans/${editingId}/`, payload);
        setSuccess("Membership plan updated successfully.");
      } else {
        await api.post("plans/", payload);
        setSuccess("Membership plan created successfully.");
      }
      setFormOpen(false);
      await load();
    } catch (err) {
      setError(messageFrom(err, "Unable to save membership plan."));
    } finally {
      setSaving(false);
    }
  };

  const remove = async (plan) => {
    if (!window.confirm(`Delete "${plan.name}"?`)) return;
    setError("");
    setSuccess("");
    try {
      await api.delete(`plans/${plan.id}/`);
      setSuccess("Membership plan deleted successfully.");
      await load();
    } catch (err) {
      setError(messageFrom(err, "Unable to delete membership plan."));
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Membership"
        title="Membership Plans"
        description="Create and maintain the plans offered by the gym."
        actions={
          <>
            <Button onClick={openCreate}>
              <FiPlus size={15} /> Add plan
            </Button>
            <Button variant="secondary" onClick={load}>
              <FiRefreshCw size={14} /> Refresh
            </Button>
          </>
        }
      />

      <Alert variant="error">{error}</Alert>
      <Alert variant="success">{success}</Alert>

      {loading ? (
        <div className="rounded-2xl border border-[#1e2a3a] bg-[#141c26] px-5">
          <Loading label="Loading membership plans…" />
        </div>
      ) : plans.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-[#1e2a3a] bg-[#141c26] py-16 text-center">
          <div className="mb-4 grid h-14 w-14 place-items-center rounded-2xl border border-[#1e2a3a] bg-[#0d1520] text-[#4d6075]">
            <FiBarChart2 size={24} />
          </div>
          <p className="font-display text-base font-semibold text-[#8fa3b8]">No plans found</p>
          <p className="mt-1 text-sm text-[#4d6075]">Create your first membership plan to get started.</p>
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {plans.map((plan) => (
            <PlanCard
              key={plan.id}
              plan={plan}
              onView={setSelected}
              onEdit={openEdit}
              onDelete={remove}
            />
          ))}
        </div>
      )}

      {/* Create / Edit modal */}
      {formOpen && (
        <Modal
          title={editingId ? "Edit plan" : "Add plan"}
          eyebrow="Membership"
          onClose={() => setFormOpen(false)}
          size="md"
        >
          <form onSubmit={save} className="space-y-5">
            <Alert variant="error">{error}</Alert>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Plan name" name="name" value={form.name} onChange={change} required />
              <Field label="Price (₹)" name="price" type="number" min="1" step="0.01" value={form.price} onChange={change} required />
              <Field label="Duration (months)" name="duration_months" type="number" min="1" value={form.duration_months} onChange={change} required />
              <CheckField label="Active plan" name="active" checked={form.active} onChange={change} />
              <Field
                as="textarea"
                label="Description"
                name="description"
                value={form.description}
                onChange={change}
                className="sm:col-span-2"
              />
            </div>
            <div className="flex justify-end gap-3 border-t border-[#1e2a3a] pt-4">
              <Button type="button" variant="secondary" onClick={() => setFormOpen(false)}>Cancel</Button>
              <Button type="submit" loading={saving}>
                <FiSave size={14} /> {saving ? "Saving…" : "Save plan"}
              </Button>
            </div>
          </form>
        </Modal>
      )}

      {/* View details modal */}
      {selected && (
        <Modal
          title={selected.name}
          eyebrow="Plan details"
          onClose={() => setSelected(null)}
          size="sm"
        >
          <dl className="divide-y divide-[#1e2a3a] text-sm">
            {[
              ["Price",       `₹${Number(selected.price).toLocaleString()}`],
              ["Duration",    `${selected.duration_months} months`],
              ["Description", selected.description],
            ].map(([label, value]) => (
              <div key={label} className="flex justify-between gap-4 py-3">
                <dt className="text-[#4d6075]">{label}</dt>
                <dd className="text-right font-medium text-[#c8d6e5]">{value || "—"}</dd>
              </div>
            ))}
            <div className="flex justify-between gap-4 py-3">
              <dt className="text-[#4d6075]">Status</dt>
              <dd><Badge variant={selected.active ? "teal" : "slate"}>{selected.active ? "Active" : "Inactive"}</Badge></dd>
            </div>
          </dl>
          <div className="mt-4 flex justify-end gap-3 border-t border-[#1e2a3a] pt-4">
            <Button size="sm" onClick={() => setSelected(null)}>Close</Button>
          </div>
        </Modal>
      )}
    </div>
  );
}

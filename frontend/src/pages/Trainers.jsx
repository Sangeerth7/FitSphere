import { useCallback, useEffect, useState } from "react";
import { FiEdit2, FiEye, FiPlus, FiRefreshCw, FiSave, FiTrash2 } from "react-icons/fi";
import api from "../services/api";
import Loading from "../components/Loading";
import Table from "../components/Table";
import Badge from "../components/ui/Badge";
import Button from "../components/ui/Button";
import PageHeader from "../components/ui/PageHeader";
import Alert from "../components/ui/Alert";
import Modal from "../components/ui/Modal";
import { Field, CheckField } from "../components/ui/Field";
import { getRole } from "../utils/auth";
import { getRows } from "../utils/response";

const emptyForm = {
  user: "",
  specialization: "",
  experience: "",
  qualification: "",
  salary: "",
  availability: true,
};

function getErrorMessage(err, fallback) {
  const data = err.response?.data;
  if (typeof data === "string") return data;
  if (data?.detail) return data.detail;
  if (data && typeof data === "object") return Object.values(data).flat().join(" ");
  return fallback;
}

function AvailabilityBadge({ available }) {
  return (
    <Badge variant={available ? "teal" : "amber"}>
      {available ? "Available" : "Unavailable"}
    </Badge>
  );
}

function TrainerAvatar({ id }) {
  const letters = `T${id}`;
  return (
    <div className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-[#1a2800] text-[12px] font-bold text-amber-400">
      {letters}
    </div>
  );
}

export default function Trainers() {
  const [trainers, setTrainers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [form, setForm] = useState(emptyForm);
  const [editingId, setEditingId] = useState(null);
  const [selectedTrainer, setSelectedTrainer] = useState(null);
  const [formOpen, setFormOpen] = useState(false);
  const canManage = getRole() === "admin";

  const loadTrainers = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await api.get("trainers/");
      setTrainers(getRows(res.data));
    } catch (err) {
      setError(getErrorMessage(err, "Unable to load trainers."));
    } finally {
      setLoading(false);
    }
  }, []);

  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { loadTrainers(); }, [loadTrainers]);

  const openCreate = () => {
    setEditingId(null);
    setForm(emptyForm);
    setError("");
    setSuccess("");
    setFormOpen(true);
  };

  const openEdit = (trainer) => {
    setEditingId(trainer.id);
    setForm({
      user:           trainer.user ?? "",
      specialization: trainer.specialization ?? "",
      experience:     trainer.experience ?? "",
      qualification:  trainer.qualification ?? "",
      salary:         trainer.salary ?? "",
      availability:   trainer.availability ?? true,
    });
    setError("");
    setSuccess("");
    setFormOpen(true);
  };

  const handleChange = (e) => {
    const { name, value, type, checked } = e.target;
    setForm((prev) => ({ ...prev, [name]: type === "checkbox" ? checked : value }));
  };

  const saveTrainer = async (e) => {
    e.preventDefault();
    setSaving(true);
    setError("");
    setSuccess("");
    const payload = {
      ...form,
      user:       Number(form.user),
      experience: Number(form.experience),
      salary:     form.salary,
    };
    try {
      if (editingId) {
        await api.patch(`trainers/${editingId}/`, payload);
        setSuccess("Trainer updated successfully.");
      } else {
        await api.post("trainers/", payload);
        setSuccess("Trainer created successfully.");
      }
      setFormOpen(false);
      setForm(emptyForm);
      await loadTrainers();
    } catch (err) {
      setError(getErrorMessage(err, "Unable to save trainer."));
    } finally {
      setSaving(false);
    }
  };

  const deleteTrainer = async (trainer) => {
    if (!window.confirm(`Delete trainer #${trainer.id}?`)) return;
    setError("");
    setSuccess("");
    try {
      await api.delete(`trainers/${trainer.id}/`);
      setSuccess("Trainer deleted successfully.");
      await loadTrainers();
    } catch (err) {
      setError(getErrorMessage(err, "Unable to delete trainer."));
    }
  };

  const columns = [
    {
      key: "user",
      label: "Trainer",
      render: (row) => (
        <div className="flex items-center gap-2.5">
          <TrainerAvatar id={row.id} />
          <div>
            <p className="font-semibold text-[#c8d6e5]">{row.user || `Trainer #${row.id}`}</p>
            <p className="text-[11px] text-[#4d6075]">{row.specialization || "—"}</p>
          </div>
        </div>
      ),
    },
    { key: "experience",   label: "Experience",    render: (row) => row.experience ? `${row.experience} yrs` : "—" },
    { key: "qualification",label: "Qualification", render: (row) => <span className="text-xs">{row.qualification || "—"}</span> },
    { key: "salary",       label: "Salary",        render: (row) => row.salary ? `₹${Number(row.salary).toLocaleString()}` : "—" },
    { key: "availability", label: "Status",        render: (row) => <AvailabilityBadge available={row.availability} /> },
    {
      key: "actions",
      label: "Actions",
      render: (row) => (
        <div className="flex items-center gap-1">
          <button
            onClick={() => setSelectedTrainer(row)}
            className="rounded-lg p-2 text-[#4d6075] transition hover:bg-[#1e2a3a] hover:text-[#f0f4f8]"
            title="View trainer"
          >
            <FiEye size={14} />
          </button>
          {canManage && (
            <>
              <button
                onClick={() => openEdit(row)}
                className="rounded-lg p-2 text-[#4d6075] transition hover:bg-[#0f3a37] hover:text-[#14b8a6]"
                title="Edit trainer"
              >
                <FiEdit2 size={14} />
              </button>
              <button
                onClick={() => deleteTrainer(row)}
                className="rounded-lg p-2 text-[#4d6075] transition hover:bg-red-950/50 hover:text-red-400"
                title="Delete trainer"
              >
                <FiTrash2 size={14} />
              </button>
            </>
          )}
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="People"
        title="Trainers"
        description="Manage the coaching team connected to member workout plans."
        actions={
          <>
            {canManage && (
              <Button onClick={openCreate}>
                <FiPlus size={15} /> Add trainer
              </Button>
            )}
            <Button variant="secondary" onClick={loadTrainers}>
              <FiRefreshCw size={14} /> Refresh
            </Button>
          </>
        }
      />

      <Alert variant="error">{error}</Alert>
      <Alert variant="success">{success}</Alert>

      <div className="overflow-hidden rounded-2xl border border-[#1e2a3a] bg-[#141c26]">
        {loading ? <div className="px-5"><Loading label="Loading trainers…" /></div> : (
          <Table rows={trainers} columns={columns} empty="No trainers found" />
        )}
      </div>

      {/* Create / Edit modal */}
      {formOpen && (
        <Modal
          title={editingId ? "Edit trainer" : "Add trainer"}
          eyebrow="Trainer management"
          onClose={() => setFormOpen(false)}
          size="md"
        >
          <form onSubmit={saveTrainer} className="space-y-5">
            <Alert variant="error">{error}</Alert>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="User ID" name="user" type="number" value={form.user} onChange={handleChange} required />
              <Field label="Specialization" name="specialization" value={form.specialization} onChange={handleChange} required />
              <Field label="Experience (years)" name="experience" type="number" min="0" value={form.experience} onChange={handleChange} required />
              <Field label="Salary" name="salary" type="number" min="0" step="0.01" value={form.salary} onChange={handleChange} required />
              <Field label="Qualification" name="qualification" value={form.qualification} onChange={handleChange} required />
              <CheckField label="Available for sessions" name="availability" checked={form.availability} onChange={handleChange} />
            </div>
            <div className="flex justify-end gap-3 border-t border-[#1e2a3a] pt-4">
              <Button type="button" variant="secondary" onClick={() => setFormOpen(false)}>Cancel</Button>
              <Button type="submit" loading={saving}>
                <FiSave size={14} /> {saving ? "Saving…" : "Save trainer"}
              </Button>
            </div>
          </form>
        </Modal>
      )}

      {/* View details modal */}
      {selectedTrainer && (
        <Modal
          title={`Trainer #${selectedTrainer.id}`}
          eyebrow="Trainer details"
          onClose={() => setSelectedTrainer(null)}
          size="sm"
        >
          <dl className="divide-y divide-[#1e2a3a] text-sm">
            {[
              ["User ID",        selectedTrainer.user],
              ["Specialization", selectedTrainer.specialization],
              ["Experience",     selectedTrainer.experience ? `${selectedTrainer.experience} years` : "—"],
              ["Qualification",  selectedTrainer.qualification],
              ["Salary",         selectedTrainer.salary ? `₹${Number(selectedTrainer.salary).toLocaleString()}` : "—"],
            ].map(([label, value]) => (
              <div key={label} className="flex justify-between gap-4 py-3">
                <dt className="text-[#4d6075]">{label}</dt>
                <dd className="text-right font-medium text-[#c8d6e5]">{value || "—"}</dd>
              </div>
            ))}
            <div className="flex justify-between gap-4 py-3">
              <dt className="text-[#4d6075]">Status</dt>
              <dd><AvailabilityBadge available={selectedTrainer.availability} /></dd>
            </div>
          </dl>
          <div className="mt-4 flex justify-end gap-3 border-t border-[#1e2a3a] pt-4">
            {canManage && (
              <Button
                variant="secondary"
                size="sm"
                onClick={() => { setSelectedTrainer(null); openEdit(selectedTrainer); }}
              >
                <FiEdit2 size={13} /> Edit
              </Button>
            )}
            <Button size="sm" onClick={() => setSelectedTrainer(null)}>Close</Button>
          </div>
        </Modal>
      )}
    </div>
  );
}

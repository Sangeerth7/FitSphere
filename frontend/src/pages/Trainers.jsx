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
  username: "",
  password: "",
  email: "",
  phone: "",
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
    <div className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-[#eeecfd] text-[12px] font-bold text-[#5e4cd6]">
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
      username:       trainer.username ?? "",
      password:       "",
      email:          trainer.email ?? "",
      phone:          trainer.phone ?? "",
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
      specialization: form.specialization,
      experience: Number(form.experience),
      qualification: form.qualification,
      salary: form.salary,
      availability: form.availability,
      email: form.email.trim(),
      phone: form.phone.trim(),
    };
    if (!editingId) {
      payload.username = form.username.trim();
      payload.password = form.password;
    }
    try {
      if (editingId) {
        await api.patch(`trainers/${editingId}/`, payload);
        setSuccess("Trainer updated successfully.");
      } else {
        await api.post("trainers/", payload);
        setSuccess(`Trainer "${payload.username}" created! They can now sign in on the Login page.`);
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
            <p className="font-semibold text-[#162623]">{row.username || row.user || `Trainer #${row.id}`}</p>
            <p className="text-[11px] text-[#7a8b87]">{row.specialization || "—"}</p>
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
            className="rounded-lg p-2 text-[#7a8b87] transition hover:bg-[#f2efe9] hover:text-[#162623]"
            title="View trainer"
          >
            <FiEye size={14} />
          </button>
          {canManage && (
            <>
              <button
                onClick={() => openEdit(row)}
                className="rounded-lg p-2 text-[#7a8b87] transition hover:bg-[#e3f4f1] hover:text-[#1d6e64]"
                title="Edit trainer"
              >
                <FiEdit2 size={14} />
              </button>
              <button
                onClick={() => deleteTrainer(row)}
                className="rounded-lg p-2 text-[#7a8b87] transition hover:bg-rose-50 hover:text-rose-600"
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

      <div className="overflow-hidden rounded-3xl border border-[#e6ece8] bg-white/95 shadow-[0_10px_28px_-14px_rgba(22,38,35,0.10)]">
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
          <form onSubmit={saveTrainer} className="space-y-4">
            <Alert variant="error">{error}</Alert>
            {!editingId && (
              <div className="rounded-2xl border border-[#bde2dc] bg-[#f4fbf9] p-4 space-y-3">
                <p className="text-[11px] font-bold uppercase tracking-wider text-[#1d6e64]">
                  Trainer Login Credentials (required to sign in)
                </p>
                <div className="grid gap-3 sm:grid-cols-2">
                  <Field label="Login Username" name="username" value={form.username} onChange={handleChange} placeholder="e.g. coach_rahul" required />
                  <Field label="Login Password (min 6)" name="password" type="password" minLength={6} value={form.password} onChange={handleChange} placeholder="min 6 characters" required />
                </div>
              </div>
            )}
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Email" name="email" type="email" value={form.email} onChange={handleChange} placeholder="coach@gym.com" />
              <Field label="Phone" name="phone" value={form.phone} onChange={handleChange} placeholder="optional" />
              <Field label="Specialization" name="specialization" value={form.specialization} onChange={handleChange} required />
              <Field label="Experience (years)" name="experience" type="number" min="0" value={form.experience} onChange={handleChange} required />
              <Field label="Qualification" name="qualification" value={form.qualification} onChange={handleChange} required />
              <Field label="Salary (₹)" name="salary" type="number" min="0" step="0.01" value={form.salary} onChange={handleChange} required />
              <div className="sm:col-span-2">
                <CheckField label="Available for sessions" name="availability" checked={form.availability} onChange={handleChange} />
              </div>
            </div>
            <div className="flex justify-end gap-3 border-t border-[#eff4f1] pt-4">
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
          title={selectedTrainer.username || `Trainer #${selectedTrainer.id}`}
          eyebrow="Trainer details"
          onClose={() => setSelectedTrainer(null)}
          size="sm"
        >
          <dl className="divide-y divide-[#eff4f1] text-sm">
            {[
              ["Login Username", selectedTrainer.username || selectedTrainer.user],
              ["Email",          selectedTrainer.email],
              ["Phone",          selectedTrainer.phone],
              ["Specialization", selectedTrainer.specialization],
              ["Experience",     selectedTrainer.experience ? `${selectedTrainer.experience} years` : "—"],
              ["Qualification",  selectedTrainer.qualification],
              ["Salary",         selectedTrainer.salary ? `₹${Number(selectedTrainer.salary).toLocaleString()}` : "—"],
            ].map(([label, value]) => (
              <div key={label} className="flex justify-between gap-4 py-3">
                <dt className="text-[#7a8b87]">{label}</dt>
                <dd className="text-right font-semibold text-[#162623]">{value || "—"}</dd>
              </div>
            ))}
            <div className="flex justify-between gap-4 py-3">
              <dt className="text-[#7a8b87]">Status</dt>
              <dd><AvailabilityBadge available={selectedTrainer.availability} /></dd>
            </div>
          </dl>
          <div className="mt-4 flex justify-end gap-3 border-t border-[#eff4f1] pt-4">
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

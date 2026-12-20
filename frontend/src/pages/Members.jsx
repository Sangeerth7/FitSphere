import { useCallback, useEffect, useState } from "react";
import { FiEdit2, FiPlus, FiRefreshCw, FiSearch, FiTrash2, FiUserCheck } from "react-icons/fi";
import api from "../services/api";
import { fetchAll } from "../services/lists";
import Table from "../components/Table";
import PageHeader from "../components/ui/PageHeader";
import Alert from "../components/ui/Alert";
import Badge from "../components/ui/Badge";
import Button from "../components/ui/Button";
import Modal from "../components/ui/Modal";
import { Field, SelectField } from "../components/ui/Field";
import { titleCase } from "../utils/response";

const blankMember = {
  username: "",
  email: "",
  password: "",
  phone: "",
  age: "",
  date_of_birth: "",
  gender: "male",
  height: "",
  weight: "",
  goal: "general_fitness",
  fitness_level: "beginner",
  activity_level: "moderate",
  diet_preference: "non_vegetarian",
  assigned_trainer: "",
};

function goalVariant(goal) {
  if (!goal) return "default";
  const g = goal.toLowerCase();
  if (g.includes("weight_loss") || g.includes("lose")) return "amber";
  if (g.includes("muscle") || g.includes("build") || g.includes("bulk")) return "teal";
  return "slate";
}

function Avatar({ name }) {
  const initials = String(name || "?")
    .split(" ")
    .map((w) => w[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
  return (
    <div className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-[#e3f4f1] text-[12px] font-bold text-[#1d6e64]">
      {initials}
    </div>
  );
}

export default function Members() {
  const [members, setMembers] = useState([]);
  const [trainers, setTrainers] = useState([]);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState(blankMember);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async (showSpinner = false) => {
    if (showSpinner) setLoading(true);
    setError("");
    try {
      const endpoint = `members/${search ? `?search=${encodeURIComponent(search)}` : ""}`;
      const [memberRows, trainerRows] = await Promise.all([
        fetchAll(endpoint),
        fetchAll("trainers/"),
      ]);
      setMembers(memberRows);
      setTrainers(trainerRows);
    } catch (err) {
      setError(err.response?.data?.detail || "Unable to load members.");
    } finally {
      setLoading(false);
    }
  }, [search]);

  useEffect(() => {
    void Promise.resolve().then(() => load(false));
  }, [load]);

  const assignTrainer = async (member, trainerId) => {
    setError("");
    setSuccess("");
    try {
      const { data: updated } = await api.post(`members/${member.id}/assign-trainer/`, {
        trainer_id: trainerId ? Number(trainerId) : null,
      });
      setMembers((prev) => prev.map((m) => (m.id === member.id ? updated : m)));
      setSuccess(
        trainerId
          ? `Assigned ${updated.assigned_trainer_name || "trainer"} to ${updated.username}.`
          : `Unassigned trainer for ${updated.username}.`
      );
    } catch (err) {
      setError(err.response?.data?.detail || "Could not assign trainer.");
    }
  };

  const openCreate = () => {
    setEditingId(null);
    setForm(blankMember);
    setError("");
    setFormOpen(true);
  };

  const openEdit = (m) => {
    setEditingId(m.id);
    setForm({
      username: m.username || "",
      email: m.email || "",
      password: "",
      phone: m.phone || "",
      age: m.age ?? "",
      date_of_birth: m.date_of_birth || "",
      gender: m.gender || "male",
      height: m.height ?? "",
      weight: m.weight ?? "",
      goal: m.goal || "general_fitness",
      fitness_level: m.fitness_level || "beginner",
      activity_level: m.activity_level || "moderate",
      diet_preference: m.diet_preference || "non_vegetarian",
      assigned_trainer: m.assigned_trainer ? String(m.assigned_trainer) : "",
    });
    setError("");
    setFormOpen(true);
  };

  const saveMember = async (e) => {
    e.preventDefault();
    setSaving(true);
    setError("");
    setSuccess("");
    try {
      const payload = {
        email: form.email,
        phone: form.phone || null,
        age: form.age ? Number(form.age) : null,
        date_of_birth: form.date_of_birth || null,
        gender: form.gender || null,
        height: form.height ? Number(form.height) : null,
        weight: form.weight ? Number(form.weight) : null,
        goal: form.goal,
        fitness_level: form.fitness_level,
        activity_level: form.activity_level,
        diet_preference: form.diet_preference,
        assigned_trainer: form.assigned_trainer ? Number(form.assigned_trainer) : null,
      };
      if (!editingId) {
        payload.username = form.username.trim();
        payload.password = form.password;
        await api.post("members/", payload);
        setSuccess("Member created successfully.");
      } else {
        await api.patch(`members/${editingId}/`, payload);
        setSuccess("Member updated successfully.");
      }
      setFormOpen(false);
      await load(false);
    } catch (err) {
      setError(
        err.response?.data?.detail ||
          Object.values(err.response?.data || {}).flat().join(" ") ||
          "Could not save member."
      );
    } finally {
      setSaving(false);
    }
  };

  const deactivateMember = async (member) => {
    if (!window.confirm(`Deactivate member "${member.username}"? Payments & enrollments stay archived.`)) {
      return;
    }
    setError("");
    setSuccess("");
    try {
      await api.delete(`members/${member.id}/`);
      setSuccess(`Deactivated member "${member.username}".`);
      await load(false);
    } catch (err) {
      setError(err.response?.data?.detail || "Unable to deactivate member.");
    }
  };

  const columns = [
    {
      key: "username",
      label: "Member",
      render: (row) => (
        <div className="flex items-center gap-2.5">
          <Avatar name={row.username || `M${row.id}`} />
          <div>
            <p className="font-semibold text-[#162623]">{row.username || `Member #${row.id}`}</p>
            <p className="text-[11px] text-[#5e716d]">{row.email || `ID #${row.id}`}</p>
          </div>
        </div>
      ),
    },
    {
      key: "body",
      label: "Body",
      render: (row) => (
        <span className="text-xs text-[#5e716d]">
          {row.age ? `${row.age}y · ` : ""}
          {row.height ? `${row.height}cm` : "—"} · {row.weight ? `${row.weight}kg` : "—"}
        </span>
      ),
    },
    {
      key: "goal",
      label: "Goal",
      render: (row) =>
        row.goal ? <Badge variant={goalVariant(row.goal)}>{titleCase(row.goal)}</Badge> : "—",
    },
    {
      key: "assigned_trainer",
      label: "Assigned Trainer",
      render: (row) => (
        <div className="flex items-center gap-1.5">
          <FiUserCheck size={13} className="text-[#2a9d8f]" />
          <select
            value={row.assigned_trainer ? String(row.assigned_trainer) : ""}
            onChange={(e) => assignTrainer(row, e.target.value)}
            aria-label={`Assign trainer for ${row.username}`}
            className="rounded-lg border border-[#dce6e2] bg-white px-2.5 py-1 text-xs font-medium text-[#162623] outline-none focus:border-[#2a9d8f]"
          >
            <option value="">Unassigned</option>
            {trainers.map((t) => (
              <option key={t.id} value={t.id}>
                {t.username} ({t.specialization})
              </option>
            ))}
          </select>
        </div>
      ),
    },
    {
      key: "actions",
      label: "Actions",
      render: (row) => (
        <div className="flex gap-1">
          <button
            onClick={() => openEdit(row)}
            title="Edit member"
            className="rounded-lg p-2 text-[#5e716d] hover:bg-[#e3f4f1] hover:text-[#1d6e64]"
          >
            <FiEdit2 size={14} />
          </button>
          <button
            onClick={() => deactivateMember(row)}
            title="Deactivate member"
            className="rounded-lg p-2 text-[#5e716d] hover:bg-rose-50 hover:text-rose-600"
          >
            <FiTrash2 size={14} />
          </button>
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="People"
        title="Members"
        description="Manage member profiles, assign personal trainers, and track fitness goals."
        actions={
          <>
            <Button onClick={openCreate}>
              <FiPlus size={15} /> Add member
            </Button>
            <Button variant="secondary" onClick={() => load(true)}>
              <FiRefreshCw size={14} /> Refresh
            </Button>
          </>
        }
      />

      <Alert variant="error">{error}</Alert>
      <Alert variant="success">{success}</Alert>

      <div className="flex items-center gap-2 rounded-xl border border-[#dce6e2] bg-white px-3 py-1 max-w-sm">
        <FiSearch size={14} className="text-[#5e716d]" />
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search members by name, phone, goal…"
          className="w-full border-0 bg-transparent py-2 text-sm text-[#162623] placeholder-[#94a89a] outline-none"
        />
      </div>

      <div className="overflow-hidden rounded-3xl border border-[#e6ece8] bg-white shadow-sm">
        <Table rows={members} columns={columns} loading={loading} empty="No active members found." />
      </div>

      {formOpen && (
        <Modal
          title={editingId ? `Edit ${form.username}` : "Add Member"}
          eyebrow="Member Onboarding"
          onClose={() => setFormOpen(false)}
          size="md"
        >
          <form onSubmit={saveMember} className="space-y-4">
            <Alert variant="error">{error}</Alert>
            <div className="grid gap-3 sm:grid-cols-2">
              {!editingId && (
                <>
                  <Field
                    label="Username *"
                    value={form.username}
                    onChange={(e) => setForm((p) => ({ ...p, username: e.target.value }))}
                    required
                  />
                  <Field
                    label="Password *"
                    type="password"
                    value={form.password}
                    onChange={(e) => setForm((p) => ({ ...p, password: e.target.value }))}
                    minLength={6}
                    required
                  />
                </>
              )}
              <Field
                label="Email"
                type="email"
                value={form.email}
                onChange={(e) => setForm((p) => ({ ...p, email: e.target.value }))}
              />
              <Field
                label="Phone"
                value={form.phone}
                onChange={(e) => setForm((p) => ({ ...p, phone: e.target.value }))}
              />
              <Field
                label="Age"
                type="number"
                value={form.age}
                onChange={(e) => setForm((p) => ({ ...p, age: e.target.value }))}
              />
              <Field
                label="Date of birth"
                type="date"
                value={form.date_of_birth}
                onChange={(e) => setForm((p) => ({ ...p, date_of_birth: e.target.value }))}
              />
              <SelectField
                label="Gender"
                value={form.gender}
                onChange={(e) => setForm((p) => ({ ...p, gender: e.target.value }))}
              >
                <option value="male">Male</option>
                <option value="female">Female</option>
                <option value="other">Other</option>
              </SelectField>
              <Field
                label="Height (cm)"
                type="number"
                value={form.height}
                onChange={(e) => setForm((p) => ({ ...p, height: e.target.value }))}
              />
              <Field
                label="Weight (kg)"
                type="number"
                value={form.weight}
                onChange={(e) => setForm((p) => ({ ...p, weight: e.target.value }))}
              />
              <SelectField
                label="Goal"
                value={form.goal}
                onChange={(e) => setForm((p) => ({ ...p, goal: e.target.value }))}
              >
                <option value="general_fitness">General Fitness</option>
                <option value="weight_loss">Weight Loss</option>
                <option value="muscle_gain">Muscle Gain</option>
                <option value="maintenance">Maintenance</option>
              </SelectField>
              <SelectField
                label="Assigned Trainer"
                value={form.assigned_trainer}
                onChange={(e) => setForm((p) => ({ ...p, assigned_trainer: e.target.value }))}
              >
                <option value="">Unassigned</option>
                {trainers.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.username} · {t.specialization}
                  </option>
                ))}
              </SelectField>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="secondary" onClick={() => setFormOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" loading={saving}>
                Save member
              </Button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
}

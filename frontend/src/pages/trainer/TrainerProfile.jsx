import { useEffect, useState } from "react";
import PageHeader from "../../components/ui/PageHeader";
import Button from "../../components/ui/Button";
import Alert from "../../components/ui/Alert";
import Card, { CardBody } from "../../components/ui/Card";
import { CheckField, Field } from "../../components/ui/Field";
import ChangePasswordCard from "../../components/ChangePasswordCard";
import api from "../../services/api";
import { errorText } from "../../utils/response";

export default function TrainerProfile() {
  const [form, setForm] = useState(null);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let active = true;
    api.get("me/")
      .then(({ data }) => {
        if (!active) return;
        const trainer = data.trainer || {};
        setForm({
          email: data.email || "",
          phone: data.phone || trainer.phone || "",
          specialization: trainer.specialization || "",
          qualification: trainer.qualification || "",
          experience: trainer.experience ?? "",
          availability: Boolean(trainer.availability),
          hasProfile: Boolean(data.trainer),
        });
      })
      .catch((err) => active && setError(errorText(err, "Profile could not be loaded.")));
    return () => {
      active = false;
    };
  }, []);

  const save = async (event) => {
    event.preventDefault();
    setSaving(true);
    setError("");
    setMessage("");
    try {
      await api.patch("me/", {
        email: form.email,
        phone: form.phone,
        specialization: form.specialization,
        qualification: form.qualification,
        experience: Number(form.experience),
        availability: form.availability,
      });
      setMessage("Profile saved.");
    } catch (err) {
      setError(errorText(err, "Profile could not be saved."));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader eyebrow="Account" title="Trainer profile" description="Your specialization is shown to the gym admin. Salary stays with the admin office." />
      <Alert variant="success">{message}</Alert>
      <Alert>{error}</Alert>
      {!form ? null : !form.hasProfile ? (
        <Alert variant="warning">This login has the trainer role, but an admin still needs to create the trainer profile.</Alert>
      ) : (
        <Card>
          <CardBody>
            <form className="grid gap-4 sm:grid-cols-2" onSubmit={save}>
              <Field label="Email" type="email" value={form.email} onChange={(event) => setForm({ ...form, email: event.target.value })} />
              <Field label="Phone" value={form.phone} onChange={(event) => setForm({ ...form, phone: event.target.value })} />
              <Field label="Specialization" required value={form.specialization} onChange={(event) => setForm({ ...form, specialization: event.target.value })} />
              <Field label="Qualification" required value={form.qualification} onChange={(event) => setForm({ ...form, qualification: event.target.value })} />
              <Field label="Years of experience" type="number" min="0" required value={form.experience} onChange={(event) => setForm({ ...form, experience: event.target.value })} />
              <div className="sm:col-span-2">
                <CheckField label="Available for new members" checked={form.availability} onChange={(event) => setForm({ ...form, availability: event.target.checked })} />
              </div>
              <div className="sm:col-span-2">
                <Button type="submit" loading={saving}>Save profile</Button>
              </div>
            </form>
          </CardBody>
        </Card>
      )}

      <ChangePasswordCard />
    </div>
  );
}

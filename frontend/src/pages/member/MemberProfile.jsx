import { useEffect, useState } from "react";
import PageHeader from "../../components/ui/PageHeader";
import Button from "../../components/ui/Button";
import Alert from "../../components/ui/Alert";
import Card, { CardBody } from "../../components/ui/Card";
import { Field, SelectField } from "../../components/ui/Field";
import ChangePasswordCard from "../../components/ChangePasswordCard";
import api from "../../services/api";
import { errorText } from "../../utils/response";

const GOALS = [
  { value: "weight_loss",     label: "Weight loss"     },
  { value: "muscle_gain",     label: "Muscle gain"     },
  { value: "maintenance",     label: "Maintenance"     },
  { value: "general_fitness", label: "General fitness" },
];

const ACTIVITY = [
  { value: "sedentary", label: "Sedentary" },
  { value: "light",     label: "Light"     },
  { value: "moderate",  label: "Moderate"  },
  { value: "high",      label: "High"      },
  { value: "very_high", label: "Very high" },
];

const FITNESS = [
  { value: "beginner",     label: "Beginner"     },
  { value: "intermediate", label: "Intermediate" },
  { value: "advanced",     label: "Advanced"     },
];

const DIET_PREFS = [
  { value: "non_vegetarian", label: "Non-Vegetarian" },
  { value: "vegetarian",     label: "Vegetarian"     },
  { value: "vegan",          label: "Vegan"          },
  { value: "eggetarian",     label: "Eggetarian"     },
];

const GENDERS = [
  { value: "male",   label: "Male"   },
  { value: "female", label: "Female" },
  { value: "other",  label: "Other"  },
];


export default function MemberProfile() {
  const [form, setForm] = useState(null);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let active = true;
    api.get("me/")
      .then(({ data }) => {
        if (!active) return;
        const m = data.member || {};
        setForm({
          email:               data.email           || "",
          phone:               data.phone           || m.phone || "",
          age:                 m.age                ?? "",
          date_of_birth:       m.date_of_birth      || "",
          gender:              m.gender             || "",
          height:              m.height             ?? "",
          weight:              m.weight             ?? "",
          goal:                m.goal               || "",
          activity_level:      m.activity_level     || "",
          fitness_level:       m.fitness_level      || "",
          diet_preference:          m.diet_preference          || "",
          dietary_restrictions:     m.dietary_restrictions     || "",
          injuries:                 m.injuries                 || "",
          medical_conditions:       m.medical_conditions       || "",
          medications:              m.medications              || "",
          health_screening_updated_at: m.health_screening_updated_at || null,
          hasProfile: Boolean(data.member),
        });
      })
      .catch((err) => active && setError(errorText(err, "Profile could not be loaded.")));
    return () => { active = false; };
  }, []);

  const set = (field) => (e) => setForm((prev) => ({ ...prev, [field]: e.target.value }));

  const save = async (e) => {
    e.preventDefault();
    setSaving(true);
    setError("");
    setMessage("");
    try {
      await api.patch("me/", {
        email:               form.email,
        phone:               form.phone,
        age:                 form.age      ? Number(form.age)    : null,
        date_of_birth:       form.date_of_birth || null,
        gender:              form.gender   || null,
        height:              form.height   ? Number(form.height) : null,
        weight:              form.weight   ? Number(form.weight) : null,
        goal:                form.goal     || null,
        activity_level:      form.activity_level     || null,
        fitness_level:       form.fitness_level      || null,
        diet_preference:      form.diet_preference      || null,
        dietary_restrictions: form.dietary_restrictions || null,
        injuries:             form.injuries             || "",
        medical_conditions:   form.medical_conditions   || "",
        medications:          form.medications          || "",
      });
      setMessage("Profile saved successfully.");
    } catch (err) {
      setError(errorText(err, "Profile could not be saved. Please check your inputs."));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Account"
        title="My profile"
        description="Keep your personal details and fitness metrics up-to-date so your trainer can generate accurate plans."
      />
      <Alert variant="success">{message}</Alert>
      <Alert>{error}</Alert>

      {!form ? (
        <div className="h-64 animate-pulse rounded-2xl bg-[#eff4f1]" />
      ) : !form.hasProfile ? (
        <Alert variant="warning">
          Your login exists but no member profile has been created yet. Ask the gym admin to set up your member record.
        </Alert>
      ) : (
        <form onSubmit={save} className="space-y-5">
          {/* Personal details */}
          <Card>
            <CardBody>
              <p className="mb-4 text-[11px] font-bold uppercase tracking-[0.16em] text-[#2a9d8f]">
                Personal details
              </p>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field
                  label="Email"
                  type="email"
                  value={form.email}
                  onChange={set("email")}
                />
                <Field
                  label="Phone"
                  type="tel"
                  value={form.phone}
                  onChange={set("phone")}
                />
                <Field
                  label="Age"
                  type="number"
                  min="10"
                  max="100"
                  value={form.age}
                  onChange={set("age")}
                />
                <Field
                  label="Date of birth"
                  type="date"
                  value={form.date_of_birth}
                  onChange={set("date_of_birth")}
                />
                <SelectField label="Gender" value={form.gender} onChange={set("gender")}>
                  <option value="">Select…</option>
                  {GENDERS.map(({ value, label }) => (
                    <option key={value} value={value}>{label}</option>
                  ))}
                </SelectField>
              </div>
            </CardBody>
          </Card>

          {/* Body metrics */}
          <Card>
            <CardBody>
              <p className="mb-4 text-[11px] font-bold uppercase tracking-[0.16em] text-[#2a9d8f]">
                Body metrics
              </p>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field
                  label="Height (cm)"
                  type="number"
                  min="100"
                  max="250"
                  step="0.1"
                  value={form.height}
                  onChange={set("height")}
                />
                <Field
                  label="Weight (kg)"
                  type="number"
                  min="30"
                  max="300"
                  step="0.1"
                  value={form.weight}
                  onChange={set("weight")}
                />
              </div>
            </CardBody>
          </Card>

          {/* Fitness profile */}
          <Card>
            <CardBody>
              <p className="mb-4 text-[11px] font-bold uppercase tracking-[0.16em] text-[#2a9d8f]">
                Fitness profile
              </p>
              <div className="grid gap-4 sm:grid-cols-2">
                <SelectField label="Fitness goal" value={form.goal} onChange={set("goal")}>
                  <option value="">Select…</option>
                  {GOALS.map(({ value, label }) => (
                    <option key={value} value={value}>{label}</option>
                  ))}
                </SelectField>
                <SelectField label="Activity level" value={form.activity_level} onChange={set("activity_level")}>
                  <option value="">Select…</option>
                  {ACTIVITY.map(({ value, label }) => (
                    <option key={value} value={value}>{label}</option>
                  ))}
                </SelectField>
                <SelectField label="Fitness level" value={form.fitness_level} onChange={set("fitness_level")}>
                  <option value="">Select…</option>
                  {FITNESS.map(({ value, label }) => (
                    <option key={value} value={value}>{label}</option>
                  ))}
                </SelectField>
                <SelectField label="Diet preference" value={form.diet_preference} onChange={set("diet_preference")}>
                  <option value="">Select…</option>
                  {DIET_PREFS.map(({ value, label }) => (
                    <option key={value} value={value}>{label}</option>
                  ))}
                </SelectField>
                <div className="sm:col-span-2">
                  <Field
                    label="Dietary restrictions / allergies"
                    value={form.dietary_restrictions}
                    onChange={set("dietary_restrictions")}
                    placeholder="e.g. nut allergy, lactose intolerant…"
                  />
                </div>
              </div>
            </CardBody>
          </Card>

          {/* Health screening for AI Coach safety */}
          <Card>
            <CardBody>
              <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#c8563a]">
                  Health screening (AI &amp; Coach Safety)
                </p>
                {form.health_screening_updated_at && (
                  <span className="rounded-full bg-[#e3f4f1] px-2.5 py-0.5 text-[11px] font-semibold text-[#1d6e64]">
                    Screening on file
                  </span>
                )}
              </div>
              <div className="grid gap-4">
                <Field
                  label="Injuries or joint pain"
                  value={form.injuries}
                  onChange={set("injuries")}
                  placeholder="e.g. Left knee ACL recovery, lower back stiffness, rotator cuff"
                />
                <Field
                  label="Medical conditions"
                  value={form.medical_conditions}
                  onChange={set("medical_conditions")}
                  placeholder="e.g. Type 2 diabetes, hypertension, asthma, hypothyroid"
                />
                <Field
                  label="Current medications"
                  value={form.medications}
                  onChange={set("medications")}
                  placeholder="e.g. Metformin, levothyroxine, blood pressure medication"
                />
              </div>
            </CardBody>
          </Card>

          <div>
            <Button type="submit" loading={saving}>
              Save profile
            </Button>
          </div>
        </form>
      )}

      <ChangePasswordCard />
    </div>
  );
}

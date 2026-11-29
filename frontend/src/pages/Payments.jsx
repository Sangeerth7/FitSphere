import { useCallback, useEffect, useMemo, useState } from "react";
import { FiEye, FiPlus, FiRefreshCw, FiSave } from "react-icons/fi";
import api from "../services/api";
import Loading from "../components/Loading";
import Table from "../components/Table";
import Badge from "../components/ui/Badge";
import Button from "../components/ui/Button";
import PageHeader from "../components/ui/PageHeader";
import Alert from "../components/ui/Alert";
import Modal from "../components/ui/Modal";
import { SelectField } from "../components/ui/Field";
import { getRows } from "../utils/response";

const blankPayment = { enrollment: "", payment_method: "upi", status: "paid" };
const messageFrom = (err, fallback) =>
  err.response?.data?.detail ||
  Object.values(err.response?.data || {}).flat().join(" ") ||
  fallback;

function paymentStatusVariant(status) {
  switch (status?.toLowerCase()) {
    case "paid":    return "emerald";
    case "pending": return "amber";
    case "failed":  return "red";
    default:        return "default";
  }
}

function methodBadge(method) {
  const map = { upi: "blue", cash: "teal", card: "slate" };
  return (
    <Badge variant={map[method?.toLowerCase()] || "default"}>
      {method?.toUpperCase() || "—"}
    </Badge>
  );
}

export default function Payments() {
  const [payments, setPayments] = useState([]);
  const [enrollments, setEnrollments] = useState([]);
  const [plans, setPlans] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [form, setForm] = useState(blankPayment);
  const [selected, setSelected] = useState(null);
  const [formOpen, setFormOpen] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [pr, er, planr] = await Promise.all([
        api.get("payments/"),
        api.get("enrollments/"),
        api.get("plans/"),
      ]);
      setPayments(getRows(pr.data));
      setEnrollments(getRows(er.data));
      setPlans(getRows(planr.data));
    } catch (err) {
      setError(messageFrom(err, "Unable to load payment data."));
    } finally {
      setLoading(false);
    }
  }, []);

  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { load(); }, [load]);

  const selectedEnrollment = useMemo(
    () => enrollments.find((e) => String(e.id) === String(form.enrollment)),
    [enrollments, form.enrollment]
  );
  const selectedPlan = useMemo(
    () => plans.find((p) => p.id === selectedEnrollment?.plan),
    [plans, selectedEnrollment]
  );

  const planName = (id) => plans.find((p) => p.id === id)?.name || `Plan #${id}`;
  const enrollmentLabel = (id) => {
    const e = enrollments.find((en) => en.id === id);
    return e ? `#${id} · ${planName(e.plan)}` : `Enrollment #${id}`;
  };

  const change = (e) => {
    const { name, value } = e.target;
    setForm((prev) => ({ ...prev, [name]: value }));
  };

  const openForm = () => {
    setForm(blankPayment);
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
      await api.post("payments/", {
        enrollment:     Number(form.enrollment),
        payment_method: form.payment_method,
        status:         form.status,
      });
      setForm(blankPayment);
      setFormOpen(false);
      setSuccess("Payment recorded successfully. Amount was calculated by the server.");
      await load();
    } catch (err) {
      setError(messageFrom(err, "Unable to record payment."));
    } finally {
      setSaving(false);
    }
  };

  const columns = [
    { key: "id",         label: "#",          render: (row) => <span className="text-[#4d6075] text-xs">#{row.id}</span> },
    { key: "enrollment", label: "Enrollment", render: (row) => <span className="text-[#c8d6e5] font-medium">{enrollmentLabel(row.enrollment)}</span> },
    { key: "amount",     label: "Amount",     render: (row) => <span className="font-bold text-[#f0f4f8]">₹{Number(row.amount).toLocaleString()}</span> },
    { key: "payment_method", label: "Method", render: (row) => methodBadge(row.payment_method) },
    { key: "status",     label: "Status",     render: (row) => <Badge variant={paymentStatusVariant(row.status)}>{row.status}</Badge> },
    { key: "payment_date", label: "Date" },
    {
      key: "actions",
      label: "Actions",
      render: (row) => (
        <button
          onClick={() => setSelected(row)}
          title="View payment"
          className="rounded-lg p-2 text-[#4d6075] hover:bg-[#1e2a3a] hover:text-[#f0f4f8] transition"
        >
          <FiEye size={14} />
        </button>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Finance"
        title="Payments"
        description="Record enrollment payments — amount validation is handled by the server."
        actions={
          <>
            <Button onClick={openForm}>
              <FiPlus size={15} /> Record payment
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
        {loading ? <div className="px-5"><Loading label="Loading payments…" /></div> : (
          <Table rows={payments} columns={columns} empty="No payments found" />
        )}
      </div>

      {/* Record payment modal */}
      {formOpen && (
        <Modal
          title="Record payment"
          eyebrow="Finance"
          onClose={() => setFormOpen(false)}
          size="sm"
        >
          <form onSubmit={save} className="space-y-4">
            <Alert variant="error">{error}</Alert>

            <SelectField label="Enrollment" name="enrollment" value={form.enrollment} onChange={change} required>
              <option value="">Select enrollment</option>
              {enrollments.map((e) => (
                <option key={e.id} value={e.id}>
                  #{e.id} · {planName(e.plan)}
                </option>
              ))}
            </SelectField>

            {selectedPlan && (
              <div className="flex items-center justify-between rounded-xl border border-[#0f3a37] bg-[#0a2e2c] px-4 py-3 text-sm">
                <span className="text-[#4d6075]">Calculated amount</span>
                <span className="font-display text-lg font-bold text-[#14b8a6]">
                  ₹{Number(selectedPlan.price).toLocaleString()}
                </span>
              </div>
            )}

            <div className="grid gap-4 sm:grid-cols-2">
              <SelectField label="Payment method" name="payment_method" value={form.payment_method} onChange={change}>
                <option value="cash">Cash</option>
                <option value="upi">UPI</option>
                <option value="card">Card</option>
              </SelectField>
              <SelectField label="Status" name="status" value={form.status} onChange={change}>
                <option value="pending">Pending</option>
                <option value="paid">Paid</option>
                <option value="failed">Failed</option>
              </SelectField>
            </div>

            <div className="flex justify-end gap-3 border-t border-[#1e2a3a] pt-4">
              <Button type="button" variant="secondary" onClick={() => setFormOpen(false)}>Cancel</Button>
              <Button type="submit" loading={saving}>
                <FiSave size={14} /> {saving ? "Saving…" : "Save payment"}
              </Button>
            </div>
          </form>
        </Modal>
      )}

      {/* View payment modal */}
      {selected && (
        <Modal
          title={`Payment #${selected.id}`}
          eyebrow="Payment details"
          onClose={() => setSelected(null)}
          size="sm"
        >
          <dl className="divide-y divide-[#1e2a3a] text-sm">
            <div className="flex justify-between gap-4 py-3">
              <dt className="text-[#4d6075]">Enrollment</dt>
              <dd className="text-right font-medium text-[#c8d6e5]">{enrollmentLabel(selected.enrollment)}</dd>
            </div>
            <div className="flex justify-between gap-4 py-3">
              <dt className="text-[#4d6075]">Amount</dt>
              <dd className="font-display text-lg font-bold text-[#14b8a6]">₹{Number(selected.amount).toLocaleString()}</dd>
            </div>
            <div className="flex justify-between gap-4 py-3">
              <dt className="text-[#4d6075]">Method</dt>
              <dd>{methodBadge(selected.payment_method)}</dd>
            </div>
            <div className="flex justify-between gap-4 py-3">
              <dt className="text-[#4d6075]">Status</dt>
              <dd><Badge variant={paymentStatusVariant(selected.status)}>{selected.status}</Badge></dd>
            </div>
            <div className="flex justify-between gap-4 py-3">
              <dt className="text-[#4d6075]">Date</dt>
              <dd className="font-medium text-[#c8d6e5]">{selected.payment_date || "—"}</dd>
            </div>
          </dl>
          <div className="mt-4 flex justify-end border-t border-[#1e2a3a] pt-4">
            <Button size="sm" onClick={() => setSelected(null)}>Close</Button>
          </div>
        </Modal>
      )}
    </div>
  );
}

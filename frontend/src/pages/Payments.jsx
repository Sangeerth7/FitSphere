import { useCallback, useEffect, useMemo, useState } from "react";
import { FiCheckCircle, FiFileText, FiPlus, FiRefreshCw, FiSave } from "react-icons/fi";
import api from "../services/api";
import { fetchAll } from "../services/lists";
import Loading from "../components/Loading";
import Table from "../components/Table";
import Badge from "../components/ui/Badge";
import Button from "../components/ui/Button";
import PageHeader from "../components/ui/PageHeader";
import Alert from "../components/ui/Alert";
import Modal from "../components/ui/Modal";
import { Field, SelectField } from "../components/ui/Field";

const blankPayment = { enrollment: "", amount: "", payment_method: "upi", status: "paid", notes: "" };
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
  const map = { upi: "blue", cash: "teal", card: "slate", razorpay: "coral" };
  return (
    <Badge variant={map[method?.toLowerCase()] || "default"}>
      {method?.toUpperCase() || "—"}
    </Badge>
  );
}

export default function Payments() {
  const [payments, setPayments] = useState([]);
  const [enrollments, setEnrollments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [form, setForm] = useState(blankPayment);
  const [receipt, setReceipt] = useState(null);
  const [formOpen, setFormOpen] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [pr, er] = await Promise.all([
        fetchAll("payments/"),
        fetchAll("enrollments/"),
      ]);
      setPayments(pr);
      setEnrollments(er);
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

  const enrollmentLabel = (row) => {
    const e = enrollments.find((en) => en.id === row.enrollment);
    const member = row.member_name || e?.member_name || "";
    const plan = row.plan_name || e?.plan_name || `Enrollment #${row.enrollment}`;
    return member ? `#${row.enrollment} · ${member} (${plan})` : `#${row.enrollment} · ${plan}`;
  };

  const change = (e) => {
    const { name, value } = e.target;
    if (name === "enrollment") {
      const target = enrollments.find((en) => String(en.id) === String(value));
      setForm((prev) => ({
        ...prev,
        enrollment: value,
        amount: target?.due_amount ? String(target.due_amount) : "",
      }));
      return;
    }
    setForm((prev) => ({ ...prev, [name]: value }));
  };

  const openForm = () => {
    const withDue = enrollments.find((e) => Number(e.due_amount || 0) > 0) || enrollments[0];
    setForm({
      ...blankPayment,
      enrollment: withDue ? String(withDue.id) : "",
      amount: withDue?.due_amount ? String(withDue.due_amount) : "",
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
        enrollment:     Number(form.enrollment),
        payment_method: form.payment_method,
        status:         form.status,
        notes:          form.notes,
      };
      if (form.amount !== "" && Number(form.amount) > 0) {
        payload.amount = Number(form.amount).toFixed(2);
      }
      await api.post("payments/", payload);
      setForm(blankPayment);
      setFormOpen(false);
      setSuccess("Payment recorded successfully.");
      await load();
    } catch (err) {
      setError(messageFrom(err, "Unable to record payment."));
    } finally {
      setSaving(false);
    }
  };

  const approvePayment = async (row) => {
    setError("");
    setSuccess("");
    try {
      const { data } = await api.post(`payments/${row.id}/mark-paid/`);
      setSuccess(`Approved payment #${row.id} (${data.receipt_number || "Receipt issued"}).`);
      await load();
    } catch (err) {
      setError(messageFrom(err, "Unable to approve payment."));
    }
  };

  const openReceipt = async (row) => {
    setError("");
    try {
      const { data } = await api.get(`payments/${row.id}/receipt/`);
      setReceipt(data);
    } catch (err) {
      setError(messageFrom(err, "Unable to load receipt."));
    }
  };

  const columns = [
    {
      key: "id",
      label: "Receipt",
      render: (row) => (
        <div className="text-xs">
          <div className="font-semibold text-[#162623]">{row.receipt_number || `#${row.id}`}</div>
          <div className="text-[11px] text-[#5e716d]">{row.transaction_id || ""}</div>
        </div>
      ),
    },
    { key: "enrollment", label: "Enrollment", render: (row) => <span className="font-medium text-[#162623]">{enrollmentLabel(row)}</span> },
    {
      key: "amount",
      label: "Amount",
      render: (row) => (
        <div>
          <div className="font-bold text-[#162623]">₹{Number(row.amount).toLocaleString()}</div>
          {Number(row.enrollment_due || 0) > 0 && (
            <div className="text-[11px] text-amber-600">Due ₹{Number(row.enrollment_due).toLocaleString()}</div>
          )}
        </div>
      ),
    },
    { key: "payment_method", label: "Method", render: (row) => methodBadge(row.payment_method) },
    { key: "status", label: "Status", render: (row) => <Badge variant={paymentStatusVariant(row.status)}>{row.status}</Badge> },
    { key: "payment_date", label: "Date" },
    {
      key: "actions",
      label: "Actions",
      render: (row) => (
        <div className="flex items-center gap-1">
          {row.status === "pending" && (
            <button
              onClick={() => approvePayment(row)}
              title="Approve & Mark Paid"
              className="rounded-lg p-2 text-amber-600 hover:bg-[#e3f4f1] hover:text-[#1d6e64] transition"
            >
              <FiCheckCircle size={15} />
            </button>
          )}
          <button
            onClick={() => openReceipt(row)}
            title="View itemized receipt"
            className="rounded-lg p-2 text-[#7a8b87] hover:bg-[#e3f4f1] hover:text-[#1d6e64] transition"
          >
            <FiFileText size={15} />
          </button>
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Finance"
        title="Payments"
        description="Record full or partial payments, approve pending member submissions, and inspect GST receipts."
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

      <div className="overflow-hidden rounded-3xl border border-[#e6ece8] bg-white/95 shadow-[0_10px_28px_-14px_rgba(22,38,35,0.10)]">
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
                  #{e.id} · {e.member_name} ({e.plan_name}) — Due ₹{Number(e.due_amount ?? e.plan_price ?? 0).toLocaleString()}
                </option>
              ))}
            </SelectField>

            {selectedEnrollment && (
              <div className="rounded-xl border border-[#bde2dc] bg-[#fbf7f2] px-4 py-3 text-xs space-y-1 text-[#3f524e]">
                <div className="flex justify-between">
                  <span>Total (incl. GST &amp; discount)</span>
                  <span className="font-semibold text-[#162623]">₹{Number(selectedEnrollment.total_amount ?? 0).toLocaleString()}</span>
                </div>
                <div className="flex justify-between">
                  <span>Paid so far</span>
                  <span>₹{Number(selectedEnrollment.paid_amount ?? 0).toLocaleString()}</span>
                </div>
                <div className="flex justify-between border-t border-[#dce6e2] pt-1 text-sm font-bold text-[#1d6e64]">
                  <span>Remaining due</span>
                  <span>₹{Number(selectedEnrollment.due_amount ?? 0).toLocaleString()}</span>
                </div>
              </div>
            )}

            <Field
              label="Amount (₹ — leave full due or enter partial)"
              name="amount"
              type="number"
              min="1"
              step="0.01"
              value={form.amount}
              onChange={change}
              placeholder="e.g. 500"
            />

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

            <Field
              label="Notes (optional)"
              name="notes"
              value={form.notes}
              onChange={change}
              placeholder="Installment #1 / UPI ref"
            />

            <div className="flex justify-end gap-3 border-t border-[#eff4f1] pt-4">
              <Button type="button" variant="secondary" onClick={() => setFormOpen(false)}>Cancel</Button>
              <Button type="submit" loading={saving}>
                <FiSave size={14} /> {saving ? "Saving…" : "Save payment"}
              </Button>
            </div>
          </form>
        </Modal>
      )}

      {/* Itemized receipt modal */}
      {receipt && (
        <Modal
          title={receipt.receipt_number || "Payment Receipt"}
          eyebrow={receipt.transaction_id || "Receipt"}
          onClose={() => setReceipt(null)}
          size="sm"
        >
          <dl className="divide-y divide-[#e6ece8] text-sm">
            <div className="flex justify-between gap-4 py-2.5">
              <dt className="text-[#5e716d]">Member</dt>
              <dd className="font-semibold text-[#162623]">{receipt.member}</dd>
            </div>
            <div className="flex justify-between gap-4 py-2.5">
              <dt className="text-[#5e716d]">Plan</dt>
              <dd className="font-medium text-[#162623]">{receipt.plan} ({receipt.plan_tier})</dd>
            </div>
            <div className="flex justify-between gap-4 py-2.5">
              <dt className="text-[#5e716d]">Subtotal</dt>
              <dd>₹{Number(receipt.subtotal_amount).toLocaleString()}</dd>
            </div>
            <div className="flex justify-between gap-4 py-2.5">
              <dt className="text-[#5e716d]">Discount</dt>
              <dd>−₹{Number(receipt.discount_amount).toLocaleString()}</dd>
            </div>
            <div className="flex justify-between gap-4 py-2.5">
              <dt className="text-[#5e716d]">GST ({receipt.gst_rate}%)</dt>
              <dd>+₹{Number(receipt.gst_amount).toLocaleString()}</dd>
            </div>
            <div className="flex justify-between gap-4 py-2.5">
              <dt className="text-[#5e716d]">Invoice total</dt>
              <dd className="font-semibold">₹{Number(receipt.total_amount).toLocaleString()}</dd>
            </div>
            <div className="flex justify-between gap-4 py-2.5">
              <dt className="text-[#5e716d]">Amount paid</dt>
              <dd className="font-bold text-[#1d6e64]">₹{Number(receipt.amount_paid).toLocaleString()}</dd>
            </div>
            <div className="flex justify-between gap-4 py-2.5">
              <dt className="text-[#5e716d]">Due remaining</dt>
              <dd className="font-semibold text-amber-600">₹{Number(receipt.due_remaining).toLocaleString()}</dd>
            </div>
            <div className="flex justify-between gap-4 py-2.5">
              <dt className="text-[#5e716d]">Method &amp; Status</dt>
              <dd className="flex items-center gap-2">
                {methodBadge(receipt.payment_method)}
                <Badge variant={paymentStatusVariant(receipt.status)}>{receipt.status}</Badge>
              </dd>
            </div>
          </dl>
          <div className="mt-4 flex justify-end border-t border-[#e6ece8] pt-4">
            <Button size="sm" onClick={() => setReceipt(null)}>Close</Button>
          </div>
        </Modal>
      )}
    </div>
  );
}

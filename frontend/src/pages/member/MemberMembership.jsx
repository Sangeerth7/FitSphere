import { useCallback, useEffect, useMemo, useState } from "react";
import { FiCreditCard, FiFileText, FiRotateCw } from "react-icons/fi";
import PageHeader from "../../components/ui/PageHeader";
import Alert from "../../components/ui/Alert";
import Badge from "../../components/ui/Badge";
import Button from "../../components/ui/Button";
import Modal from "../../components/ui/Modal";
import { Field, SelectField } from "../../components/ui/Field";
import Table from "../../components/Table";
import api from "../../services/api";
import { fetchAll } from "../../services/lists";
import { errorText, formatDate, titleCase } from "../../utils/response";

const statusVariant = {
  active: "green",
  pending_payment: "amber",
  expired: "slate",
  cancelled: "rose",
  paid: "green",
  pending: "amber",
  failed: "red",
};

export default function MemberMembership() {
  const [enrollments, setEnrollments] = useState([]);
  const [payments, setPayments] = useState([]);
  const [plans, setPlans] = useState([]);
  const [memberId, setMemberId] = useState(null);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [loading, setLoading] = useState(true);
  const [payOpen, setPayOpen] = useState(false);
  const [payEnrollment, setPayEnrollment] = useState(null);
  const [payAmount, setPayAmount] = useState("");
  const [payMethod, setPayMethod] = useState("upi");
  const [gatewayConfig, setGatewayConfig] = useState({ enabled: false, key_id: "" });
  const [submitting, setSubmitting] = useState(false);
  const [receipt, setReceipt] = useState(null);

  const loadRazorpayScript = () =>
    new Promise((resolve) => {
      if (typeof window !== "undefined" && window.Razorpay) {
        resolve(true);
        return;
      }
      const script = document.createElement("script");
      script.src = "https://checkout.razorpay.com/v1/checkout.js";
      script.onload = () => resolve(true);
      script.onerror = () => resolve(false);
      document.body.appendChild(script);
    });

  const loadData = useCallback(async (showSpinner = false) => {
    if (showSpinner) setLoading(true);
    setError("");
    try {
      const [enrollmentRows, paymentRows, planRows, meRes, gwRes] = await Promise.all([
        fetchAll("enrollments/"),
        fetchAll("payments/"),
        fetchAll("plans/"),
        api.get("me/"),
        api.get("payments/gateway-config/").catch(() => ({ data: { enabled: false, key_id: "" } })),
      ]);
      setEnrollments(enrollmentRows);
      setPayments(paymentRows);
      setPlans((planRows || []).filter((p) => p.active !== false));
      setMemberId(meRes.data?.member?.id || null);
      setGatewayConfig(gwRes.data || { enabled: false, key_id: "" });
    } catch (err) {
      setError(errorText(err, "Membership details could not be loaded."));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void Promise.resolve().then(() => loadData(false));
  }, [loadData]);

  const current = useMemo(
    () =>
      enrollments.find((item) => item.status === "active") ||
      enrollments.find((item) => item.status === "pending_payment") ||
      enrollments[0],
    [enrollments]
  );

  const openPayModal = (enrollment) => {
    setPayEnrollment(enrollment);
    setPayAmount(String(enrollment.due_amount ?? enrollment.total_amount ?? enrollment.plan_price ?? ""));
    setPayMethod("upi");
    setPayOpen(true);
  };

  const handleSubmitPayment = async (e) => {
    e.preventDefault();
    if (!payEnrollment) return;
    setSubmitting(true);
    setError("");
    setSuccess("");
    try {
      await api.post("payments/", {
        enrollment: payEnrollment.id,
        amount: payAmount ? Number(payAmount).toFixed(2) : undefined,
        payment_method: payMethod,
      });
      setPayOpen(false);
      setSuccess("Payment submitted as Pending for admin verification.");
      await loadData();
    } catch (err) {
      setError(errorText(err, "Unable to submit payment."));
    } finally {
      setSubmitting(false);
    }
  };

  const handleRazorpayCheckout = async () => {
    if (!payEnrollment) return;
    setSubmitting(true);
    setError("");
    setSuccess("");
    try {
      const sdkLoaded = await loadRazorpayScript();
      if (!sdkLoaded || !window.Razorpay) {
        setError("Could not load Razorpay Checkout script. Check internet access.");
        setSubmitting(false);
        return;
      }
      const { data: order } = await api.post("payments/create-order/", {
        enrollment: payEnrollment.id,
        amount: payAmount ? Number(payAmount).toFixed(2) : undefined,
      });
      setPayOpen(false);
      const rzp = new window.Razorpay({
        key: order.key_id,
        order_id: order.order_id,
        amount: order.amount,
        currency: order.currency || "INR",
        name: "FitSphere Gym",
        description: order.plan_name || "Membership Payment",
        prefill: order.prefill || {},
        handler: async (response) => {
          try {
            await api.post("payments/verify-order/", {
              razorpay_order_id: response.razorpay_order_id,
              razorpay_payment_id: response.razorpay_payment_id,
              razorpay_signature: response.razorpay_signature,
            });
            setSuccess("Online payment verified! Membership is now active.");
            await loadData();
          } catch (err) {
            setError(errorText(err, "Payment verification failed."));
          }
        },
        modal: {
          ondismiss: () => setError("Online checkout was cancelled."),
        },
      });
      rzp.open();
    } catch (err) {
      setError(errorText(err, "Could not start Razorpay checkout."));
    } finally {
      setSubmitting(false);
    }
  };

  const handleRenew = async (enrollment) => {
    setError("");
    setSuccess("");
    try {
      const { data } = await api.post(`enrollments/${enrollment.id}/renew/`);
      setSuccess(`Renewal queued (${data.start_date} – ${data.end_date}). Submit payment to activate.`);
      await loadData();
    } catch (err) {
      setError(errorText(err, "Could not renew enrollment."));
    }
  };

  const handleEnrollPlan = async (plan) => {
    if (!memberId) {
      setError("Your member profile is not linked yet.");
      return;
    }
    setError("");
    setSuccess("");
    try {
      const today = new Date().toISOString().slice(0, 10);
      const { data: created } = await api.post("enrollments/", {
        member: memberId,
        plan: plan.id,
        start_date: today,
      });
      setSuccess(`Created enrollment for ${plan.name}. Submit payment below so an admin can activate it.`);
      await loadData();
      openPayModal(created);
    } catch (err) {
      setError(errorText(err, "Could not create enrollment."));
    }
  };

  const viewReceipt = async (row) => {
    setError("");
    try {
      const { data } = await api.get(`payments/${row.id}/receipt/`);
      setReceipt(data);
    } catch (err) {
      setError(errorText(err, "Unable to fetch receipt."));
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Billing"
        title="My membership"
        description="Track your plan validity, GST & discount breakdown, pending dues, renewals, and itemized receipts."
      />
      <Alert>{error}</Alert>
      <Alert variant="success">{success}</Alert>

      <div className="rounded-3xl border border-[#e6ece8] bg-white p-6 shadow-sm">
        {current ? (
          <div className="space-y-4">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#2a9d8f]">Current subscription</p>
                <div className="mt-1 flex items-center gap-2">
                  <h2 className="font-display text-2xl font-bold text-[#162623]">{current.plan_name}</h2>
                  {current.plan_tier && <Badge variant="slate">{titleCase(current.plan_tier)}</Badge>}
                </div>
                <p className="mt-2 text-sm text-[#5e716d]">
                  {formatDate(current.start_date)} – {formatDate(current.end_date)} · {current.duration_months} months
                </p>
              </div>
              <div className="flex items-center gap-2">
                <Badge variant={statusVariant[current.status] || "slate"}>{titleCase(current.status)}</Badge>
                {Number(current.due_amount || 0) > 0 && (
                  <Button size="sm" onClick={() => openPayModal(current)}>
                    <FiCreditCard size={14} /> Pay ₹{Number(current.due_amount).toLocaleString()}
                  </Button>
                )}
                <Button size="sm" variant="secondary" onClick={() => handleRenew(current)}>
                  <FiRotateCw size={14} /> Renew
                </Button>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 rounded-xl border border-[#e6ece8] bg-[#fbf7f2] p-4 text-sm sm:grid-cols-5">
              <div>
                <p className="text-[11px] font-semibold uppercase text-[#5e716d]">Subtotal</p>
                <p className="font-bold text-[#162623]">₹{Number(current.subtotal_amount ?? current.plan_price ?? 0).toLocaleString()}</p>
              </div>
              <div>
                <p className="text-[11px] font-semibold uppercase text-[#5e716d]">Discount</p>
                <p className="font-bold text-[#162623]">−₹{Number(current.discount_amount ?? 0).toLocaleString()}</p>
              </div>
              <div>
                <p className="text-[11px] font-semibold uppercase text-[#5e716d]">GST ({current.gst_rate ?? 18}%)</p>
                <p className="font-bold text-[#162623]">₹{Number(current.gst_amount ?? 0).toLocaleString()}</p>
              </div>
              <div>
                <p className="text-[11px] font-semibold uppercase text-[#5e716d]">Paid</p>
                <p className="font-bold text-[#1d6e64]">₹{Number(current.paid_amount ?? 0).toLocaleString()}</p>
              </div>
              <div>
                <p className="text-[11px] font-semibold uppercase text-[#5e716d]">Due</p>
                <p className="font-bold text-amber-600">₹{Number(current.due_amount ?? 0).toLocaleString()}</p>
              </div>
            </div>
          </div>
        ) : (
          <p className="text-sm text-[#5e716d]">{loading ? "Loading your membership…" : "You do not have an enrollment yet."}</p>
        )}
      </div>

      {!current && plans.length > 0 && (
        <div className="grid gap-4 sm:grid-cols-3">
          {plans.map((plan) => (
            <div key={plan.id} className="rounded-3xl border border-[#e6ece8] bg-white p-5 shadow-sm flex flex-col justify-between gap-4">
              <div>
                <Badge variant="green">{titleCase(plan.tier || "silver")}</Badge>
                <h3 className="mt-2 font-display text-lg font-bold text-[#162623]">{plan.name}</h3>
                <p className="text-2xl font-bold text-[#1d6e64] mt-1">₹{Number(plan.price).toLocaleString()}</p>
                <p className="text-xs text-[#5e716d]">{plan.duration_months} months · +18% GST</p>
              </div>
              <Button size="sm" onClick={() => handleEnrollPlan(plan)}>Enroll</Button>
            </div>
          ))}
        </div>
      )}

      <div className="overflow-hidden rounded-3xl border border-[#e6ece8] bg-white shadow-sm">
        <Table
          loading={loading}
          rows={payments}
          empty="No payments recorded for your enrollments."
          columns={[
            { key: "receipt_number", label: "Receipt", render: (row) => row.receipt_number || row.transaction_id || `#${row.id}` },
            { key: "plan_name", label: "Plan" },
            { key: "amount", label: "Amount", render: (row) => `₹${Number(row.amount).toLocaleString()}` },
            { key: "payment_method", label: "Method", render: (row) => titleCase(row.payment_method) },
            { key: "payment_date", label: "Date", render: (row) => formatDate(row.payment_date) },
            { key: "status", label: "Status", render: (row) => <Badge variant={statusVariant[row.status] || "slate"}>{titleCase(row.status)}</Badge> },
            {
              key: "actions",
              label: "Receipt",
              render: (row) => (
                <button
                  onClick={() => viewReceipt(row)}
                  className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-semibold text-[#1d6e64] hover:bg-[#e3f4f1]"
                >
                  <FiFileText size={13} /> View
                </button>
              ),
            },
          ]}
        />
      </div>

      {payOpen && payEnrollment && (
        <Modal title="Submit payment" eyebrow={payEnrollment.plan_name} onClose={() => setPayOpen(false)} size="sm">
          <form onSubmit={handleSubmitPayment} className="space-y-4">
            <p className="text-xs text-[#5e716d]">
              Remaining due: <strong>₹{Number(payEnrollment.due_amount || 0).toLocaleString()}</strong>. Payments remain Pending until confirmed by an admin.
            </p>
            <Field
              label="Amount (₹)"
              type="number"
              min="1"
              step="0.01"
              max={payEnrollment.due_amount || undefined}
              value={payAmount}
              onChange={(e) => setPayAmount(e.target.value)}
              required
            />
            <SelectField label="Method" value={payMethod} onChange={(e) => setPayMethod(e.target.value)}>
              <option value="upi">UPI</option>
              <option value="card">Card</option>
              <option value="cash">Cash</option>
            </SelectField>
            <div className="flex flex-wrap justify-end gap-2 pt-2">
              <Button type="button" variant="secondary" onClick={() => setPayOpen(false)}>Cancel</Button>
              {gatewayConfig?.enabled && (
                <Button type="button" onClick={handleRazorpayCheckout} loading={submitting}>
                  Pay Online (Razorpay)
                </Button>
              )}
              <Button type="submit" variant={gatewayConfig?.enabled ? "secondary" : "primary"} loading={submitting}>
                Submit Counter Payment
              </Button>
            </div>
          </form>
        </Modal>
      )}

      {receipt && (
        <Modal title={receipt.receipt_number || "Receipt"} eyebrow={receipt.transaction_id} onClose={() => setReceipt(null)} size="sm">
          <dl className="divide-y divide-[#e6ece8] text-sm">
            <div className="flex justify-between py-2"><dt className="text-[#5e716d]">Plan</dt><dd className="font-semibold">{receipt.plan} ({receipt.plan_tier})</dd></div>
            <div className="flex justify-between py-2"><dt className="text-[#5e716d]">Subtotal</dt><dd>₹{Number(receipt.subtotal_amount).toLocaleString()}</dd></div>
            <div className="flex justify-between py-2"><dt className="text-[#5e716d]">Discount</dt><dd>−₹{Number(receipt.discount_amount).toLocaleString()}</dd></div>
            <div className="flex justify-between py-2"><dt className="text-[#5e716d]">GST ({receipt.gst_rate}%)</dt><dd>+₹{Number(receipt.gst_amount).toLocaleString()}</dd></div>
            <div className="flex justify-between py-2"><dt className="text-[#5e716d]">Paid</dt><dd className="font-bold text-[#1d6e64]">₹{Number(receipt.amount_paid).toLocaleString()}</dd></div>
            <div className="flex justify-between py-2"><dt className="text-[#5e716d]">Remaining due</dt><dd className="font-semibold text-amber-600">₹{Number(receipt.due_remaining).toLocaleString()}</dd></div>
            <div className="flex justify-between py-2"><dt className="text-[#5e716d]">Status</dt><dd><Badge variant={statusVariant[receipt.status] || "slate"}>{titleCase(receipt.status)}</Badge></dd></div>
          </dl>
        </Modal>
      )}
    </div>
  );
}

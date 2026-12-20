import { useCallback, useEffect, useMemo, useState } from "react";
import { FiBarChart2, FiCheckCircle, FiFileText, FiPlus, FiRefreshCw, FiSave, FiTrash2 } from "react-icons/fi";
import api from "../services/api";
import { fetchAll } from "../services/lists";
import Loading from "../components/Loading";
import Table from "../components/Table";
import Badge from "../components/ui/Badge";
import Button from "../components/ui/Button";
import PageHeader from "../components/ui/PageHeader";
import Alert from "../components/ui/Alert";
import Modal from "../components/ui/Modal";
import StatCard from "../components/ui/StatCard";
import { Field, SelectField } from "../components/ui/Field";
import { titleCase } from "../utils/response";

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
  const [dues, setDues] = useState([]);
  const [expenses, setExpenses] = useState([]);
  const [cashflow, setCashflow] = useState(null);
  const [activeTab, setActiveTab] = useState("payments");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [form, setForm] = useState(blankPayment);
  const [receipt, setReceipt] = useState(null);
  const [formOpen, setFormOpen] = useState(false);
  const [expenseOpen, setExpenseOpen] = useState(false);
  const [expenseForm, setExpenseForm] = useState({
    title: "",
    category: "rent",
    amount: "",
    expense_date: new Date().toISOString().slice(0, 10),
    notes: "",
  });

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [pr, er, duesRes, expRows, flowRes] = await Promise.all([
        fetchAll("payments/"),
        fetchAll("enrollments/"),
        api.get("payments/pending-dues/"),
        fetchAll("expenses/"),
        api.get("expenses/income-vs-expense/?months=6"),
      ]);
      setPayments(pr);
      setEnrollments(er);
      setDues(duesRes.data?.results || []);
      setExpenses(expRows);
      setCashflow(flowRes.data);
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

  const openPartialForDue = (dueRow) => {
    setForm({
      ...blankPayment,
      enrollment: String(dueRow.enrollment_id),
      amount: String(dueRow.due_amount),
      notes: "Partial / balance installment",
    });
    setError("");
    setSuccess("");
    setFormOpen(true);
  };

  const saveExpense = async (e) => {
    e.preventDefault();
    setSaving(true);
    setError("");
    setSuccess("");
    try {
      await api.post("expenses/", {
        ...expenseForm,
        amount: Number(expenseForm.amount).toFixed(2),
      });
      setExpenseOpen(false);
      setExpenseForm({
        title: "",
        category: "rent",
        amount: "",
        expense_date: new Date().toISOString().slice(0, 10),
        notes: "",
      });
      setSuccess("Gym expense logged.");
      await load();
    } catch (err) {
      setError(messageFrom(err, "Could not save expense."));
    } finally {
      setSaving(false);
    }
  };

  const deleteExpense = async (id) => {
    setError("");
    try {
      await api.delete(`expenses/${id}/`);
      setSuccess("Expense deleted.");
      await load();
    } catch (err) {
      setError(messageFrom(err, "Could not delete expense."));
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
            <Button variant="secondary" onClick={() => setExpenseOpen(true)}>
              <FiPlus size={15} /> Log expense
            </Button>
            <Button variant="secondary" onClick={load}>
              <FiRefreshCw size={14} /> Refresh
            </Button>
          </>
        }
      />

      <Alert variant="error">{error}</Alert>
      <Alert variant="success">{success}</Alert>

      {cashflow && (
        <div className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard icon={FiCheckCircle} label="6M Income" value={`₹${Number(cashflow.total_income || 0).toLocaleString()}`} />
            <StatCard icon={FiBarChart2} label="6M Expenses" value={`₹${Number(cashflow.total_expense || 0).toLocaleString()}`} iconColor="bg-[#fdece6] text-[#c8563a]" />
            <StatCard icon={FiBarChart2} label="Net Cashflow" value={`₹${Number(cashflow.net_profit || 0).toLocaleString()}`} iconColor="bg-[#e3f4f1] text-[#1d6e64]" />
            <StatCard icon={FiFileText} label="Pending Dues" value={`${dues.length} member(s)`} iconColor="bg-amber-50 text-amber-700" />
          </div>

          <div className="rounded-3xl border border-[#e6ece8] bg-white/95 p-5 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#2a9d8f]">Cashflow</p>
                <h2 className="font-display text-base font-extrabold text-[#162623]">Income vs Expense (Last 6 Months)</h2>
              </div>
              <div className="flex gap-4 text-xs font-bold">
                <span className="inline-flex items-center gap-1.5 text-[#1d6e64]"><span className="h-2.5 w-2.5 rounded-full bg-[#2a9d8f]" /> Income</span>
                <span className="inline-flex items-center gap-1.5 text-[#c8563a]"><span className="h-2.5 w-2.5 rounded-full bg-[#f28466]" /> Expense</span>
              </div>
            </div>
            {(() => {
              const series = cashflow.series || [];
              const maxVal = Math.max(1, ...series.flatMap((s) => [Number(s.income), Number(s.expense)]));
              return (
                <div className="grid grid-cols-6 gap-3 items-end h-36 pt-4">
                  {series.map((s) => {
                    const incH = Math.max(4, Math.round((Number(s.income) / maxVal) * 100));
                    const expH = Math.max(4, Math.round((Number(s.expense) / maxVal) * 100));
                    return (
                      <div key={s.month} className="flex flex-col items-center gap-1.5 h-full justify-end">
                        <div className="flex items-end gap-1.5 h-24 w-full justify-center">
                          <div title={`Income ₹${s.income}`} className="w-4 rounded-t-lg bg-[#2a9d8f]" style={{ height: `${incH}%` }} />
                          <div title={`Expense ₹${s.expense}`} className="w-4 rounded-t-lg bg-[#f28466]" style={{ height: `${expH}%` }} />
                        </div>
                        <span className="text-[11px] font-bold text-[#4c5e5a]">{s.month.slice(2)}</span>
                      </div>
                    );
                  })}
                </div>
              );
            })()}
          </div>
        </div>
      )}

      <div className="inline-flex rounded-full border border-[#e6ece8] bg-white p-1 shadow-sm">
        {[
          { key: "payments", label: `Payments (${payments.length})` },
          { key: "dues", label: `Pending Dues (${dues.length})` },
          { key: "expenses", label: `Expenses (${expenses.length})` },
        ].map((t) => (
          <button
            key={t.key}
            type="button"
            onClick={() => setActiveTab(t.key)}
            className={`rounded-full px-4 py-1.5 text-xs font-bold transition ${
              activeTab === t.key ? "bg-[#2a9d8f] text-white" : "text-[#5e716d] hover:text-[#162623]"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {activeTab === "payments" ? (
        <div className="overflow-hidden rounded-3xl border border-[#e6ece8] bg-white/95 shadow-[0_10px_28px_-14px_rgba(22,38,35,0.10)]">
          {loading ? <div className="px-5"><Loading label="Loading payments…" /></div> : (
            <Table rows={payments} columns={columns} empty="No payments found" />
          )}
        </div>
      ) : activeTab === "dues" ? (
        <div className="space-y-3">
          {dues.length === 0 ? (
            <div className="rounded-3xl border border-[#e6ece8] bg-white p-8 text-sm text-[#5e716d]">No pending dues right now.</div>
          ) : dues.map((d) => (
            <div key={d.enrollment_id} className="flex flex-wrap items-center justify-between gap-3 rounded-3xl border border-[#e6ece8] bg-white p-5 shadow-sm">
              <div>
                <p className="font-display text-base font-extrabold text-[#162623]">{d.member_name} · {d.plan_name}</p>
                <p className="text-xs text-[#5e716d]">
                  Total ₹{Number(d.total_amount).toLocaleString()} · Paid ₹{Number(d.paid_amount).toLocaleString()} ·{" "}
                  <span className="font-bold text-amber-600">Due ₹{Number(d.due_amount).toLocaleString()}</span>
                </p>
              </div>
              <Button type="button" onClick={() => openPartialForDue(d)}>
                <FiPlus size={14} /> Record Partial / Balance
              </Button>
            </div>
          ))}
        </div>
      ) : (
        <div className="space-y-3">
          {expenses.length === 0 ? (
            <div className="rounded-3xl border border-[#e6ece8] bg-white p-8 text-sm text-[#5e716d]">No expenses logged yet.</div>
          ) : expenses.map((ex) => (
            <div key={ex.id} className="flex flex-wrap items-center justify-between gap-3 rounded-3xl border border-[#e6ece8] bg-white p-4 shadow-sm">
              <div>
                <div className="flex items-center gap-2">
                  <p className="font-display text-sm font-extrabold text-[#162623]">{ex.title}</p>
                  <Badge variant="amber">{titleCase(ex.category)}</Badge>
                </div>
                <p className="text-xs text-[#5e716d]">{ex.expense_date}{ex.notes ? ` · ${ex.notes}` : ""}</p>
              </div>
              <div className="flex items-center gap-3">
                <span className="font-display text-base font-extrabold text-[#c8563a]">₹{Number(ex.amount).toLocaleString()}</span>
                <button onClick={() => deleteExpense(ex.id)} className="rounded-lg p-2 text-[#5e716d] hover:bg-rose-50 hover:text-rose-600">
                  <FiTrash2 size={14} />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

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

      {expenseOpen && (
        <Modal title="Log gym expense" eyebrow="Finance" onClose={() => setExpenseOpen(false)} size="sm">
          <form onSubmit={saveExpense} className="space-y-4">
            <Field label="Title *" value={expenseForm.title} onChange={(e) => setExpenseForm((p) => ({ ...p, title: e.target.value }))} required placeholder="Monthly Rent / Dumbbells" />
            <div className="grid gap-3 sm:grid-cols-2">
              <SelectField label="Category" value={expenseForm.category} onChange={(e) => setExpenseForm((p) => ({ ...p, category: e.target.value }))}>
                <option value="rent">Rent &amp; Facility</option>
                <option value="salaries">Staff Salaries</option>
                <option value="equipment">Equipment</option>
                <option value="utilities">Utilities</option>
                <option value="maintenance">Maintenance</option>
                <option value="marketing">Marketing</option>
                <option value="other">Other</option>
              </SelectField>
              <Field label="Amount (₹) *" type="number" min="1" step="0.01" value={expenseForm.amount} onChange={(e) => setExpenseForm((p) => ({ ...p, amount: e.target.value }))} required />
            </div>
            <Field label="Expense date" type="date" value={expenseForm.expense_date} onChange={(e) => setExpenseForm((p) => ({ ...p, expense_date: e.target.value }))} required />
            <Field label="Notes" value={expenseForm.notes} onChange={(e) => setExpenseForm((p) => ({ ...p, notes: e.target.value }))} placeholder="Optional details" />
            <div className="flex justify-end gap-2 border-t border-[#eff4f1] pt-4">
              <Button type="button" variant="secondary" onClick={() => setExpenseOpen(false)}>Cancel</Button>
              <Button type="submit" loading={saving}>Save Expense</Button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
}

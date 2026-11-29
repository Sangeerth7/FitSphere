import { useEffect, useState } from "react";
import PageHeader from "../../components/ui/PageHeader";
import Alert from "../../components/ui/Alert";
import Badge from "../../components/ui/Badge";
import Table from "../../components/Table";
import { fetchAll } from "../../services/lists";
import { errorText, formatDate, titleCase } from "../../utils/response";

const statusVariant = { active: "green", expired: "slate", cancelled: "rose", paid: "green", pending: "amber", failed: "red" };

export default function MemberMembership() {
  const [enrollments, setEnrollments] = useState([]);
  const [payments, setPayments] = useState([]);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    Promise.all([fetchAll("enrollments/"), fetchAll("payments/")])
      .then(([enrollmentRows, paymentRows]) => {
        if (!active) return;
        setEnrollments(enrollmentRows);
        setPayments(paymentRows);
      })
      .catch((err) => active && setError(errorText(err, "Membership details could not be loaded.")))
      .finally(() => active && setLoading(false));
    return () => {
      active = false;
    };
  }, []);

  const current = enrollments.find((item) => item.status === "active") || enrollments[0];

  return (
    <div className="space-y-6">
      <PageHeader eyebrow="Billing" title="My membership" description="Your plan dates and payments. Plan changes are handled by the gym admin." />
      <Alert>{error}</Alert>
      <div className="rounded-2xl border border-[#e8ede9] bg-white p-6 shadow-sm">
        {current ? (
          <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#3a7c59]">Current plan</p>
              <h2 className="mt-1 font-display text-2xl font-bold text-[#1a2e1f]">{current.plan_name}</h2>
              <p className="mt-2 text-sm text-[#6b7f72]">
                {formatDate(current.start_date)} – {formatDate(current.end_date)} · {current.duration_months} months
              </p>
              <p className="mt-1 text-sm font-semibold text-[#1a2e1f]">₹{current.plan_price}</p>
            </div>
            <Badge variant={statusVariant[current.status] || "slate"}>{titleCase(current.status)}</Badge>
          </div>
        ) : (
          <p className="text-sm text-[#6b7f72]">{loading ? "Loading your membership…" : "You do not have an enrollment yet."}</p>
        )}
      </div>
      <div className="overflow-hidden rounded-2xl border border-[#e8ede9] bg-white shadow-sm">
        <Table
          loading={loading}
          rows={payments}
          empty="No payments recorded for your enrollments."
          columns={[
            { key: "plan_name", label: "Plan" },
            { key: "amount", label: "Amount", render: (row) => `₹${row.amount}` },
            { key: "payment_method", label: "Method", render: (row) => titleCase(row.payment_method) },
            { key: "payment_date", label: "Date", render: (row) => formatDate(row.payment_date) },
            { key: "status", label: "Status", render: (row) => <Badge variant={statusVariant[row.status] || "slate"}>{titleCase(row.status)}</Badge> },
          ]}
        />
      </div>
    </div>
  );
}

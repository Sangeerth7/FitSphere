import { useEffect, useState } from "react";
import { FiDownload, FiRefreshCw } from "react-icons/fi";
import Alert from "../components/ui/Alert";
import Badge from "../components/ui/Badge";
import Button from "../components/ui/Button";
import PageHeader from "../components/ui/PageHeader";
import api from "../services/api";
import { errorText, titleCase } from "../utils/response";

function formatMoney(value) {
  const num = Number(value || 0);
  return `₹${Number.isFinite(num) ? num.toLocaleString("en-IN", { maximumFractionDigits: 2 }) : "0"}`;
}

export default function Reports() {
  const [summary, setSummary] = useState(null);
  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState("");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const loadSummary = () => {
    setError("");
    setLoading(true);
    api
      .get("reports/summary/")
      .then(({ data }) => setSummary(data))
      .catch((err) => setError(errorText(err, "Could not load gym reports.")))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    let active = true;
    api
      .get("reports/summary/")
      .then(({ data }) => {
        if (active) setSummary(data);
      })
      .catch((err) => {
        if (active) setError(errorText(err, "Could not load gym reports."));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const downloadCsv = async (type, label) => {
    setExporting(type);
    setError("");
    setMessage("");
    try {
      const response = await api.get("reports/export/", {
        params: { type },
        responseType: "blob",
      });
      const blob = new Blob([response.data], { type: "text/csv;charset=utf-8;" });
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement("a");
      const dateTag = summary?.generated_on || "report";
      link.href = url;
      link.setAttribute("download", `fitsphere_${type}_${dateTag}.csv`);
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
      setMessage(`${label} CSV downloaded.`);
    } catch (err) {
      setError(errorText(err, `Could not export ${label} CSV.`));
    } finally {
      setExporting("");
    }
  };

  const revenue = summary?.revenue || {};
  const memberships = summary?.memberships || {};
  const operations = summary?.operations || {};
  const byMethod = revenue.by_method || [];
  const planBreakdown = memberships.plan_breakdown || [];

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Admin Analytics"
        title="Reports & CSV Exports"
        description={
          summary?.generated_on
            ? `Live financial, retention & operations snapshot as of ${summary.generated_on}.`
            : "Live revenue breakdown, plan mix, operations metrics & downloadable CSV records."
        }
        action={
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" size="sm" onClick={loadSummary} loading={loading}>
              <FiRefreshCw size={13} /> Refresh
            </Button>
            <Button
              size="sm"
              loading={exporting === "payments"}
              disabled={Boolean(exporting)}
              onClick={() => downloadCsv("payments", "Payments")}
            >
              <FiDownload size={13} /> Payments CSV
            </Button>
            <Button
              variant="secondary"
              size="sm"
              loading={exporting === "enrollments"}
              disabled={Boolean(exporting)}
              onClick={() => downloadCsv("enrollments", "Enrollments")}
            >
              <FiDownload size={13} /> Enrollments CSV
            </Button>
            <Button
              variant="secondary"
              size="sm"
              loading={exporting === "attendance"}
              disabled={Boolean(exporting)}
              onClick={() => downloadCsv("attendance", "Attendance")}
            >
              <FiDownload size={13} /> Attendance CSV
            </Button>
          </div>
        }
      />

      <Alert variant="success">{message}</Alert>
      <Alert>{error}</Alert>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-3xl border border-[#e6ece8] bg-white p-5 shadow-sm">
          <p className="text-[11px] font-bold uppercase tracking-wider text-[#7a8b87]">
            Revenue Collected
          </p>
          <p className="mt-2 font-display text-2xl font-extrabold text-[#1d6e64]">
            {formatMoney(revenue.total_collected)}
          </p>
          <p className="mt-1 text-xs text-[#5e716d]">{revenue.paid_count || 0} paid transactions</p>
        </div>
        <div className="rounded-3xl border border-[#e6ece8] bg-white p-5 shadow-sm">
          <p className="text-[11px] font-bold uppercase tracking-wider text-[#7a8b87]">
            Pending Dues
          </p>
          <p className="mt-2 font-display text-2xl font-extrabold text-amber-600">
            {formatMoney(revenue.total_pending)}
          </p>
          <p className="mt-1 text-xs text-[#5e716d]">
            {memberships.pending_payment || 0} awaiting verification
          </p>
        </div>
        <div className="rounded-3xl border border-[#e6ece8] bg-white p-5 shadow-sm">
          <p className="text-[11px] font-bold uppercase tracking-wider text-[#7a8b87]">
            Active Memberships
          </p>
          <p className="mt-2 font-display text-2xl font-extrabold text-[#162623]">
            {memberships.active || 0}
          </p>
          <p className="mt-1 text-xs text-[#5e716d]">
            {memberships.expired || 0} expired · {memberships.cancelled || 0} cancelled
          </p>
        </div>
        <div className="rounded-3xl border border-[#e6ece8] bg-white p-5 shadow-sm">
          <p className="text-[11px] font-bold uppercase tracking-wider text-[#7a8b87]">
            Expiring (Next 7 Days)
          </p>
          <p className="mt-2 font-display text-2xl font-extrabold text-rose-600">
            {memberships.expiring_in_7_days || 0}
          </p>
          <p className="mt-1 text-xs text-[#5e716d]">Eligible for renewal reminders</p>
        </div>
      </div>

      <div className="rounded-3xl border border-[#e6ece8] bg-white p-5 shadow-sm">
        <h2 className="font-display text-base font-bold text-[#162623]">
          Operations Snapshot (Last 30 Days)
        </h2>
        <div className="mt-3 flex flex-wrap gap-2">
          <Badge variant="green">Active Members: {operations.active_members || 0}</Badge>
          <Badge variant="slate">Active Trainers: {operations.active_trainers || 0}</Badge>
          <Badge variant="sky">30d Check-ins: {operations.attendance_present_30d || 0}</Badge>
          <Badge variant="amber">Upcoming Sessions: {operations.upcoming_sessions || 0}</Badge>
          <Badge variant="slate">Confirmed Bookings: {operations.total_bookings || 0}</Badge>
        </div>
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        <div className="rounded-3xl border border-[#e6ece8] bg-white p-5 shadow-sm">
          <h2 className="font-display text-base font-bold text-[#162623]">
            Revenue by Payment Method
          </h2>
          {byMethod.length === 0 ? (
            <p className="mt-3 text-sm text-[#7a8b87]">No paid transactions recorded yet.</p>
          ) : (
            <div className="mt-3 overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-[#e6ece8] text-xs uppercase text-[#7a8b87]">
                    <th className="py-2 pr-3">Method</th>
                    <th className="py-2 pr-3">Transactions</th>
                    <th className="py-2 text-right">Collected</th>
                  </tr>
                </thead>
                <tbody>
                  {byMethod.map((row) => (
                    <tr key={row.payment_method} className="border-b border-[#f3f6f4] last:border-0">
                      <td className="py-2.5 pr-3 font-medium text-[#162623]">
                        {titleCase(row.payment_method)}
                      </td>
                      <td className="py-2.5 pr-3 text-[#5e716d]">{row.count}</td>
                      <td className="py-2.5 text-right font-semibold text-[#1d6e64]">
                        {formatMoney(row.total)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="rounded-3xl border border-[#e6ece8] bg-white p-5 shadow-sm">
          <h2 className="font-display text-base font-bold text-[#162623]">
            Active Membership Plan Mix
          </h2>
          {planBreakdown.length === 0 ? (
            <p className="mt-3 text-sm text-[#7a8b87]">No active plan enrollments yet.</p>
          ) : (
            <div className="mt-3 overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-[#e6ece8] text-xs uppercase text-[#7a8b87]">
                    <th className="py-2 pr-3">Plan</th>
                    <th className="py-2 pr-3">Active</th>
                    <th className="py-2 text-right">Plan Value</th>
                  </tr>
                </thead>
                <tbody>
                  {planBreakdown.map((row, index) => (
                    <tr
                      key={`${row.plan}-${row.tier}-${index}`}
                      className="border-b border-[#f3f6f4] last:border-0"
                    >
                      <td className="py-2.5 pr-3 font-medium text-[#162623]">
                        {row.plan}{" "}
                        <span className="text-xs text-[#7a8b87]">({titleCase(row.tier)})</span>
                      </td>
                      <td className="py-2.5 pr-3 text-[#5e716d]">{row.enrollments}</td>
                      <td className="py-2.5 text-right font-semibold text-[#162623]">
                        {formatMoney(row.revenue)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

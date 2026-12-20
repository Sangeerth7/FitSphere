import { useEffect, useState } from "react";
import { FiCalendar, FiDownload, FiRefreshCw } from "react-icons/fi";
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

function formatMonthLabel(ym) {
  if (!ym || ym === "all") return "All Time";
  const [y, m] = ym.split("-");
  const dt = new Date(Number(y), Number(m) - 1, 1);
  if (Number.isNaN(dt.getTime())) return ym;
  return dt.toLocaleDateString(undefined, { month: "short", year: "numeric" });
}

export default function Reports() {
  const [summary, setSummary] = useState(null);
  const [selectedMonth, setSelectedMonth] = useState("all");
  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState("");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const loadSummary = (monthValue = selectedMonth) => {
    setError("");
    setLoading(true);
    const params = monthValue && monthValue !== "all" ? { month: monthValue } : {};
    api
      .get("reports/summary/", { params })
      .then(({ data }) => setSummary(data))
      .catch((err) => setError(errorText(err, "Could not load gym reports.")))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    let active = true;
    const params = selectedMonth && selectedMonth !== "all" ? { month: selectedMonth } : {};
    api
      .get("reports/summary/", { params })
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
  }, [selectedMonth]);

  const downloadReport = async (type, label, overrideMonth = selectedMonth, fileFormat = "csv") => {
    const key = `${type}:${overrideMonth || "all"}:${fileFormat}`;
    setExporting(key);
    setError("");
    setMessage("");
    try {
      const params = { type, export_format: fileFormat };
      if (overrideMonth && overrideMonth !== "all") {
        params.month = overrideMonth;
      }
      const response = await api.get("reports/export/", {
        params,
        responseType: "blob",
      });
      const mimeType = fileFormat === "pdf" ? "application/pdf" : "text/csv;charset=utf-8;";
      const blob = new Blob([response.data], { type: mimeType });
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement("a");
      const tag = overrideMonth && overrideMonth !== "all" ? overrideMonth : "all";
      link.href = url;
      link.setAttribute("download", `fitsphere_${type}_${tag}.${fileFormat}`);
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
      setMessage(`${label} ${fileFormat.toUpperCase()} (${formatMonthLabel(tag)}) downloaded.`);
    } catch (err) {
      setError(errorText(err, `Could not export ${label} ${fileFormat.toUpperCase()}.`));
    } finally {
      setExporting("");
    }
  };

  const downloadCsv = (type, label, overrideMonth = selectedMonth) =>
    downloadReport(type, label, overrideMonth, "csv");
  const downloadPdf = (type, label, overrideMonth = selectedMonth) =>
    downloadReport(type, label, overrideMonth, "pdf");

  const revenue = summary?.revenue || {};
  const memberships = summary?.memberships || {};
  const operations = summary?.operations || {};
  const byMethod = Array.isArray(revenue.by_method) ? revenue.by_method : [];
  const planBreakdown = memberships.plan_breakdown || [];
  const monthlyBreakdown = summary?.monthly_breakdown || [];
  const availableMonths = summary?.available_months || [];
  const currentYm = new Date().toISOString().slice(0, 7);

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Admin Analytics"
        title="Monthly Reports, CSV & PDF Exports"
        description={
          summary?.generated_on
            ? `Showing ${formatMonthLabel(selectedMonth)} metrics · Snapshot as of ${summary.generated_on}.`
            : "Per-month revenue, enrollments, attendance & downloadable CSV / PDF reports."
        }
        action={
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" size="sm" onClick={() => loadSummary(selectedMonth)} loading={loading}>
              <FiRefreshCw size={13} /> Refresh
            </Button>
            <Button
              variant="coral"
              size="sm"
              loading={exporting === `monthly:${selectedMonth}:csv`}
              disabled={Boolean(exporting)}
              onClick={() => downloadCsv("monthly", "Monthly Summary")}
            >
              <FiDownload size={13} /> Monthly CSV
            </Button>
            <Button
              variant="coral"
              size="sm"
              loading={exporting === `monthly:${selectedMonth}:pdf`}
              disabled={Boolean(exporting)}
              onClick={() => downloadPdf("monthly", "Monthly Summary")}
            >
              <FiDownload size={13} /> Monthly PDF
            </Button>
            <Button
              size="sm"
              loading={exporting === `payments:${selectedMonth}:csv`}
              disabled={Boolean(exporting)}
              onClick={() => downloadCsv("payments", "Payments")}
            >
              <FiDownload size={13} /> Payments CSV
            </Button>
            <Button
              size="sm"
              loading={exporting === `payments:${selectedMonth}:pdf`}
              disabled={Boolean(exporting)}
              onClick={() => downloadPdf("payments", "Payments")}
            >
              <FiDownload size={13} /> Payments PDF
            </Button>
            <Button
              variant="secondary"
              size="sm"
              loading={exporting === `enrollments:${selectedMonth}:pdf`}
              disabled={Boolean(exporting)}
              onClick={() => downloadPdf("enrollments", "Enrollments")}
            >
              <FiDownload size={13} /> Enrollments PDF
            </Button>
            <Button
              variant="secondary"
              size="sm"
              loading={exporting === `attendance:${selectedMonth}:pdf`}
              disabled={Boolean(exporting)}
              onClick={() => downloadPdf("attendance", "Attendance")}
            >
              <FiDownload size={13} /> Attendance PDF
            </Button>
            <Button
              variant="secondary"
              size="sm"
              loading={exporting === `expenses:${selectedMonth}:pdf`}
              disabled={Boolean(exporting)}
              onClick={() => downloadPdf("expenses", "Expenses")}
            >
              <FiDownload size={13} /> Expenses PDF
            </Button>
          </div>
        }
      />

      {/* Month Filter Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-3xl border border-[#e6ece8] bg-white/95 p-4 shadow-sm">
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#1d6e64]">
            <FiCalendar size={14} /> Period Filter:
          </span>
          <button
            type="button"
            onClick={() => setSelectedMonth("all")}
            className={`rounded-full px-3.5 py-1.5 text-xs font-bold transition ${
              selectedMonth === "all"
                ? "bg-[#2a9d8f] text-white shadow-sm"
                : "bg-[#f4efe8] text-[#4c5e5a] hover:bg-[#e3f4f1]"
            }`}
          >
            All Months
          </button>
          <button
            type="button"
            onClick={() => setSelectedMonth(currentYm)}
            className={`rounded-full px-3.5 py-1.5 text-xs font-bold transition ${
              selectedMonth === currentYm
                ? "bg-[#2a9d8f] text-white shadow-sm"
                : "bg-[#f4efe8] text-[#4c5e5a] hover:bg-[#e3f4f1]"
            }`}
          >
            This Month ({formatMonthLabel(currentYm)})
          </button>
        </div>
        <select
          value={selectedMonth}
          onChange={(e) => setSelectedMonth(e.target.value)}
          className="h-9 rounded-full border border-[#dce6e2] bg-white px-4 text-xs font-semibold text-[#162623] outline-none"
        >
          <option value="all">All Time Summary</option>
          {availableMonths.map((ym) => (
            <option key={ym} value={ym}>
              {formatMonthLabel(ym)} ({ym})
            </option>
          ))}
        </select>
      </div>

      <Alert variant="success">{message}</Alert>
      <Alert>{error}</Alert>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-3xl border border-[#e6ece8] bg-white/95 p-5 shadow-sm">
          <p className="text-[11px] font-bold uppercase tracking-wider text-[#7a8b87]">
            Revenue Collected
          </p>
          <p className="mt-2 font-display text-2xl font-extrabold text-[#1d6e64]">
            {formatMoney(revenue.total_collected)}
          </p>
          <p className="mt-1 text-xs text-[#5e716d]">{revenue.paid_count || 0} paid transactions</p>
        </div>
        <div className="rounded-3xl border border-[#e6ece8] bg-white/95 p-5 shadow-sm">
          <p className="text-[11px] font-bold uppercase tracking-wider text-[#7a8b87]">
            Pending Dues
          </p>
          <p className="mt-2 font-display text-2xl font-extrabold text-[#f28466]">
            {formatMoney(revenue.total_pending)}
          </p>
          <p className="mt-1 text-xs text-[#5e716d]">
            {memberships.pending_payment || 0} awaiting verification
          </p>
        </div>
        <div className="rounded-3xl border border-[#e6ece8] bg-white/95 p-5 shadow-sm">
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
        <div className="rounded-3xl border border-[#e6ece8] bg-white/95 p-5 shadow-sm">
          <p className="text-[11px] font-bold uppercase tracking-wider text-[#7a8b87]">
            Expiring (Next 7 Days)
          </p>
          <p className="mt-2 font-display text-2xl font-extrabold text-rose-600">
            {memberships.expiring_in_7_days || 0}
          </p>
          <p className="mt-1 text-xs text-[#5e716d]">Eligible for renewal reminders</p>
        </div>
      </div>

      {/* Per-Month Details Table + 1-Click Monthly CSV */}
      <div className="rounded-3xl border border-[#e6ece8] bg-white/95 p-5 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-base font-extrabold text-[#162623]">
              Per-Month Details &amp; CSV Export
            </h2>
            <p className="text-xs text-[#6b7d79]">
              SQL-aggregated monthly breakdown. Click any month to filter dashboard KPIs, or export that month&apos;s CSV directly.
            </p>
          </div>
          <Button
            size="sm"
            variant="secondary"
            loading={exporting === "monthly:all"}
            disabled={Boolean(exporting)}
            onClick={() => downloadCsv("monthly", "All-Months Summary", "all")}
          >
            <FiDownload size={13} /> Export All Months CSV
          </Button>
        </div>

        {monthlyBreakdown.length === 0 ? (
          <p className="mt-4 text-sm text-[#7a8b87]">No monthly activity recorded yet.</p>
        ) : (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[740px] text-left text-sm">
              <thead>
                <tr className="border-b border-[#eff4f1] text-[11px] font-bold uppercase tracking-wider text-[#7a8b87]">
                  <th className="py-2.5 pr-3">Month</th>
                  <th className="py-2.5 pr-3">Collected</th>
                  <th className="py-2.5 pr-3">Pending</th>
                  <th className="py-2.5 pr-3">Paid Txns</th>
                  <th className="py-2.5 pr-3">Enrollments</th>
                  <th className="py-2.5 pr-3">Check-Ins</th>
                  <th className="py-2.5 pr-3">New Members</th>
                  <th className="py-2.5 text-right">CSV</th>
                </tr>
              </thead>
              <tbody>
                {monthlyBreakdown.map((row) => (
                  <tr
                    key={row.month}
                    onClick={() => setSelectedMonth(row.month)}
                    className={`cursor-pointer border-b border-[#f3f6f4] transition last:border-0 hover:bg-[#f7fbfa] ${
                      selectedMonth === row.month ? "bg-[#e3f4f1]/45" : ""
                    }`}
                  >
                    <td className="py-3 pr-3 font-bold text-[#162623]">
                      {row.month_label}{" "}
                      <span className="text-xs font-normal text-[#7a8b87]">({row.month})</span>
                    </td>
                    <td className="py-3 pr-3 font-bold text-[#1d6e64]">
                      {formatMoney(row.collected)}
                    </td>
                    <td className="py-3 pr-3 font-medium text-[#c8563a]">
                      {formatMoney(row.pending)}
                    </td>
                    <td className="py-3 pr-3 text-[#4c5e5a]">{row.paid_transactions}</td>
                    <td className="py-3 pr-3 text-[#4c5e5a]">{row.enrollments}</td>
                    <td className="py-3 pr-3 text-[#4c5e5a]">{row.attendance_present}</td>
                    <td className="py-3 pr-3 text-[#4c5e5a]">{row.new_members}</td>
                    <td className="py-3 text-right" onClick={(e) => e.stopPropagation()}>
                      <div className="inline-flex gap-1.5">
                        <Button
                          size="sm"
                          variant="secondary"
                          disabled={Boolean(exporting)}
                          onClick={() => downloadCsv("monthly", row.month_label, row.month)}
                        >
                          <FiDownload size={12} /> CSV
                        </Button>
                        <Button
                          size="sm"
                          variant="coral"
                          disabled={Boolean(exporting)}
                          onClick={() => downloadPdf("monthly", row.month_label, row.month)}
                        >
                          <FiDownload size={12} /> PDF
                        </Button>
                        <Button
                          size="sm"
                          disabled={Boolean(exporting)}
                          onClick={() => downloadCsv("payments", `${row.month_label} Payments`, row.month)}
                        >
                          <FiDownload size={12} /> Payments
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <div className="rounded-3xl border border-[#e6ece8] bg-white/95 p-5 shadow-sm">
        <h2 className="font-display text-base font-extrabold text-[#162623]">
          Operations Snapshot ({selectedMonth === "all" ? "Last 30 Days" : formatMonthLabel(selectedMonth)})
        </h2>
        <div className="mt-3 flex flex-wrap gap-2">
          <Badge variant="green">Active Members: {operations.active_members || 0}</Badge>
          <Badge variant="slate">Active Trainers: {operations.active_trainers || 0}</Badge>
          <Badge variant="sky">Check-Ins: {operations.attendance_present_30d || 0}</Badge>
          <Badge variant="amber">Upcoming Sessions: {operations.upcoming_sessions || 0}</Badge>
          <Badge variant="slate">Confirmed Bookings: {operations.total_bookings || 0}</Badge>
        </div>
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        <div className="rounded-3xl border border-[#e6ece8] bg-white/95 p-5 shadow-sm">
          <h2 className="font-display text-base font-extrabold text-[#162623]">
            Revenue by Payment Method
          </h2>
          {byMethod.length === 0 ? (
            <p className="mt-3 text-sm text-[#7a8b87]">No paid transactions recorded for this period.</p>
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

        <div className="rounded-3xl border border-[#e6ece8] bg-white/95 p-5 shadow-sm">
          <h2 className="font-display text-base font-extrabold text-[#162623]">
            Membership Plan Mix
          </h2>
          {planBreakdown.length === 0 ? (
            <p className="mt-3 text-sm text-[#7a8b87]">No plan enrollments for this period.</p>
          ) : (
            <div className="mt-3 overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-[#e6ece8] text-xs uppercase text-[#7a8b87]">
                    <th className="py-2 pr-3">Plan</th>
                    <th className="py-2 pr-3">Enrollments</th>
                    <th className="py-2 text-right">Collected</th>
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

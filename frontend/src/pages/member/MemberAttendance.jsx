import { useEffect, useMemo, useState } from "react";
import { FiCalendar } from "react-icons/fi";
import PageHeader from "../../components/ui/PageHeader";
import Alert from "../../components/ui/Alert";
import Badge from "../../components/ui/Badge";
import StatCard from "../../components/ui/StatCard";
import Table from "../../components/Table";
import EmptyState from "../../components/ui/EmptyState";
import { fetchAll } from "../../services/lists";
import { errorText, formatDate, titleCase } from "../../utils/response";

export default function MemberAttendance() {
  const [records, setRecords] = useState([]);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    fetchAll("attendance/")
      .then((rows) => { if (active) setRecords(rows); })
      .catch((err) => active && setError(errorText(err, "Attendance could not be loaded.")))
      .finally(() => active && setLoading(false));
    return () => { active = false; };
  }, []);

  const stats = useMemo(() => {
    const total = records.length;
    const present = records.filter((r) => r.status === "present").length;
    const absent = total - present;
    const rate = total > 0 ? Math.round((present / total) * 100) : 0;
    return { total, present, absent, rate };
  }, [records]);

  const columns = [
    { key: "date", label: "Date", render: (row) => formatDate(row.date) },
    {
      key: "status",
      label: "Status",
      render: (row) => (
        <Badge variant={row.status === "present" ? "green" : "rose"}>
          {titleCase(row.status)}
        </Badge>
      ),
    },
    {
      key: "check_in",
      label: "Check in",
      render: (row) => (row.check_in ? String(row.check_in).slice(0, 5) : "—"),
    },
    {
      key: "check_out",
      label: "Check out",
      render: (row) => (row.check_out ? String(row.check_out).slice(0, 5) : "—"),
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="History"
        title="My attendance"
        description="Your gym check-in log. Contact the front desk for any corrections."
      />
      <Alert>{error}</Alert>

      {/* Stats row */}
      {!loading && records.length > 0 && (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <StatCard icon={FiCalendar} label="Total sessions" value={stats.total} />
          <StatCard
            icon={FiCalendar}
            label="Present"
            value={stats.present}
            iconColor="bg-[#e8f5ee] text-[#3a7c59]"
          />
          <StatCard
            icon={FiCalendar}
            label="Absent"
            value={stats.absent}
            iconColor="bg-rose-50 text-rose-500"
          />
          <StatCard
            icon={FiCalendar}
            label="Attendance rate"
            value={`${stats.rate}%`}
            iconColor="bg-sky-50 text-sky-700"
          />
        </div>
      )}

      <div className="overflow-hidden rounded-2xl border border-[#e8ede9] bg-white shadow-sm">
        {!loading && records.length === 0 ? (
          <div className="p-10">
            <EmptyState
              icon={FiCalendar}
              title="No attendance records yet"
              description="Your check-ins will appear here once the gym staff starts logging them."
            />
          </div>
        ) : (
          <Table
            columns={columns}
            rows={records}
            loading={loading}
            empty="No attendance records found."
          />
        )}
      </div>
    </div>
  );
}

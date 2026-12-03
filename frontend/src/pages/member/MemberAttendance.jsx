import { useEffect, useMemo, useState } from "react";
import { FiCalendar, FiRefreshCw } from "react-icons/fi";
import { QRCodeSVG } from "qrcode.react";
import PageHeader from "../../components/ui/PageHeader";
import Alert from "../../components/ui/Alert";
import Badge from "../../components/ui/Badge";
import Button from "../../components/ui/Button";
import StatCard from "../../components/ui/StatCard";
import Table from "../../components/Table";
import EmptyState from "../../components/ui/EmptyState";
import api from "../../services/api";
import { fetchAll } from "../../services/lists";
import { errorText, formatDate, titleCase } from "../../utils/response";

export default function MemberAttendance() {
  const [records, setRecords] = useState([]);
  const [member, setMember] = useState(null);
  const [regenerating, setRegenerating] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    Promise.all([fetchAll("attendance/"), api.get("me/")])
      .then(([rows, meRes]) => {
        if (!active) return;
        setRecords(rows);
        setMember(meRes.data?.member || null);
      })
      .catch((err) => active && setError(errorText(err, "Attendance could not be loaded.")))
      .finally(() => active && setLoading(false));
    return () => { active = false; };
  }, []);

  const regenerateQr = async () => {
    if (!member?.id) return;
    setRegenerating(true);
    setError("");
    try {
      const { data } = await api.post(`members/${member.id}/regenerate-qr/`);
      setMember(data);
    } catch (err) {
      setError(errorText(err, "Could not rotate QR pass."));
    } finally {
      setRegenerating(false);
    }
  };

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

      {member?.qr_payload && (
        <div className="flex flex-col sm:flex-row items-center gap-6 rounded-3xl border border-[#e6ece8] bg-white p-6 shadow-sm">
          <div className="rounded-2xl border border-[#e2e8f0] bg-white p-3">
            <QRCodeSVG value={member.qr_payload} size={160} />
          </div>
          <div className="flex-1 space-y-2 text-center sm:text-left">
            <p className="text-[11px] font-bold uppercase tracking-wider text-[#2a9d8f]">
              My Unique Gym Pass
            </p>
            <h3 className="text-lg font-extrabold text-[#1a251e]">
              {member.username || "Member"} QR Check-In & Check-Out
            </h3>
            <p className="text-sm text-[#64748b]">
              Show this QR code at the gym entrance scanner when arriving and again when leaving.
            </p>
            <div className="pt-1 flex flex-wrap justify-center sm:justify-start items-center gap-3">
              <code className="rounded-lg bg-[#f1f5f9] px-2.5 py-1 text-xs text-[#334155]">
                {member.qr_payload}
              </code>
              <Button variant="secondary" onClick={regenerateQr} disabled={regenerating}>
                <FiRefreshCw size={14} className={regenerating ? "animate-spin" : ""} /> Rotate QR
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Stats row */}
      {!loading && records.length > 0 && (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <StatCard icon={FiCalendar} label="Total sessions" value={stats.total} />
          <StatCard
            icon={FiCalendar}
            label="Present"
            value={stats.present}
            iconColor="bg-[#e3f4f1] text-[#2a9d8f]"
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

      <div className="overflow-hidden rounded-3xl border border-[#e6ece8] bg-white shadow-sm">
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

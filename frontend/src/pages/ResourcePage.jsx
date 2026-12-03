import { cloneElement, useCallback, useEffect, useState } from "react";
import { FiRefreshCw } from "react-icons/fi";
import api from "../services/api";
import Table from "../components/Table";
import PageHeader from "../components/ui/PageHeader";
import Alert from "../components/ui/Alert";
import Button from "../components/ui/Button";
import { getRows } from "../utils/response";

export default function ResourcePage({ title, eyebrow, description, endpoint, columns, action }) {
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const response = await api.get(endpoint);
      setRows(getRows(response.data));
    } catch (err) {
      setError(err.response?.data?.detail || "Unable to load this module from the API.");
    } finally {
      setLoading(false);
    }
  }, [endpoint]);

  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { load(); }, [load]);

  const actionWithRefresh = action && cloneElement(action, { onGenerated: load });

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow={eyebrow || "Operations"}
        title={title}
        description={description}
        actions={
          <Button variant="secondary" onClick={load}>
            <FiRefreshCw size={14} /> Refresh
          </Button>
        }
      />

      <Alert variant="error">{error}</Alert>

      {actionWithRefresh}

      <div className="overflow-hidden rounded-3xl border border-[#e6ece8] bg-white/95 shadow-[0_10px_28px_-14px_rgba(22,38,35,0.10)]">
        <Table rows={rows} columns={columns} loading={loading} />
      </div>
    </div>
  );
}

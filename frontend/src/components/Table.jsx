import Loading from "./Loading";

/**
 * Table — light-theme data table
 * columns: Array<{ key, label, render? }>
 * rows: Array<object>
 * loading: boolean
 * empty: string
 */
export default function Table({ columns, rows, loading, empty = "No records found" }) {
  if (loading) return <Loading />;

  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[640px] text-left text-sm">
        <thead>
          <tr className="border-b border-[#f0f5f1]">
            {columns.map((col) => (
              <th
                key={col.key}
                className="px-5 py-3.5 text-[11px] font-bold uppercase tracking-wider text-[#8fa898]"
              >
                {col.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-[#f5f7f5]">
          {rows.length ? (
            rows.map((row, idx) => (
              <tr
                key={row.id ?? idx}
                className="group transition-colors duration-100 hover:bg-[#f9fbf9]"
              >
                {columns.map((col) => (
                  <td
                    key={col.key}
                    className="px-5 py-3.5 text-[#4a5c4f]"
                  >
                    {col.render ? col.render(row) : (row[col.key] ?? "—")}
                  </td>
                ))}
              </tr>
            ))
          ) : (
            <tr>
              <td
                className="px-5 py-14 text-center text-sm text-[#8fa898]"
                colSpan={columns.length}
              >
                {empty}
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
}

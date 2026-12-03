import Loading from "./Loading";

export default function Table({ columns, rows, loading, empty = "No records found" }) {
  if (loading) return <Loading />;

  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[640px] text-left text-sm">
        <thead>
          <tr className="border-b border-[#eff4f1] bg-[#fbf9f6]">
            {columns.map((col) => (
              <th
                key={col.key}
                className="px-5 py-3.5 text-[11px] font-bold uppercase tracking-wider text-[#7a8b87]"
              >
                {col.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-[#f2f0ec]">
          {rows.length ? (
            rows.map((row, idx) => (
              <tr
                key={row.id ?? idx}
                className="group transition-colors duration-100 hover:bg-[#f7fbfa]"
              >
                {columns.map((col) => (
                  <td
                    key={col.key}
                    className="px-5 py-3.5 text-[#3f524e]"
                  >
                    {col.render ? col.render(row) : (row[col.key] ?? "—")}
                  </td>
                ))}
              </tr>
            ))
          ) : (
            <tr>
              <td
                className="px-5 py-14 text-center text-sm text-[#7a8b87]"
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

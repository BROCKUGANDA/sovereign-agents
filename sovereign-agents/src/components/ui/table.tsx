import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

export function DataTable<T>({
  columns,
  rows,
  className,
  empty = "No records",
}: {
  columns: { key: string; label: string; className?: string; render: (row: T) => ReactNode }[];
  rows: T[];
  className?: string;
  empty?: string;
}) {
  return (
    <div className={cn("overflow-hidden rounded-2xl border border-line", className)}>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[640px] text-left text-sm">
          <thead>
            <tr className="border-b border-line bg-obsidian/70">
              {columns.map((c) => (
                <th key={c.key} scope="col" className={cn("micro px-5 py-3.5 font-medium", c.className)}>
                  {c.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 ? (
              <tr>
                <td colSpan={columns.length} className="px-5 py-12 text-center text-sm text-faint">
                  {empty}
                </td>
              </tr>
            ) : (
              rows.map((row, i) => (
                <tr
                  key={((row as { id?: string | number }).id as string | number | undefined) ?? i}
                  className="border-b border-line/60 transition-colors last:border-0 hover:bg-raised/40"
                >
                  {columns.map((c) => (
                    <td key={c.key} className={cn("px-5 py-4 align-middle", c.className)}>
                      {c.render(row)}
                    </td>
                  ))}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

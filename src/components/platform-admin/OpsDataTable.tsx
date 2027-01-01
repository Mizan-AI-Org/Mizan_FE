import React, { useMemo, useState } from "react";
import { ArrowDown, ArrowUp, ArrowUpDown, Download } from "lucide-react";
import { cn } from "@/lib/utils";
import { opsBtnGhost, opsLink } from "@/components/platform-admin/opsStyles";

export type OpsDataColumn<T> = {
  id: string;
  head: string;
  cell: (row: T) => React.ReactNode;
  right?: boolean;
  className?: string;
  sortValue?: (row: T) => string | number | null;
};

type Props<T> = {
  columns: OpsDataColumn<T>[];
  rows: T[];
  rowKey: (row: T) => string;
  empty: React.ReactNode;
  busy?: boolean;
  pageSize?: number;
  onRowClick?: (row: T) => void;
  exportFileName?: string;
  exportRow?: (row: T) => string[];
};

export function OpsDataTable<T>({
  columns,
  rows,
  rowKey,
  empty,
  busy,
  pageSize = 25,
  onRowClick,
  exportFileName,
  exportRow,
}: Props<T>) {
  const [sortCol, setSortCol] = useState<string | null>(null);
  const [sortDir, setSortDir] = useState<"asc" | "desc">("asc");
  const [page, setPage] = useState(0);

  const sorted = useMemo(() => {
    if (!sortCol) return rows;
    const col = columns.find((c) => c.id === sortCol);
    if (!col?.sortValue) return rows;
    const dir = sortDir === "asc" ? 1 : -1;
    return [...rows].sort((a, b) => {
      const av = col.sortValue!(a);
      const bv = col.sortValue!(b);
      if (av == null && bv == null) return 0;
      if (av == null) return 1;
      if (bv == null) return -1;
      if (typeof av === "number" && typeof bv === "number") return (av - bv) * dir;
      return String(av).localeCompare(String(bv)) * dir;
    });
  }, [rows, sortCol, sortDir, columns]);

  const pageCount = Math.max(1, Math.ceil(sorted.length / pageSize));
  const safePage = Math.min(page, pageCount - 1);
  const slice = sorted.slice(safePage * pageSize, safePage * pageSize + pageSize);

  const toggleSort = (id: string, canSort: boolean) => {
    if (!canSort) return;
    if (sortCol !== id) {
      setSortCol(id);
      setSortDir("asc");
    } else {
      setSortDir((d) => (d === "asc" ? "desc" : "asc"));
    }
    setPage(0);
  };

  const downloadCsv = () => {
    if (!exportRow || !exportFileName) return;
    const header = columns.map((c) => c.head);
    const lines = [header, ...rows.map(exportRow)].map((cells) =>
      cells.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(","),
    );
    const blob = new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = exportFileName;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (!rows.length) {
    return <p className="px-1 py-10 text-center text-base text-slate-500 dark:text-slate-400">{empty}</p>;
  }

  return (
    <div className={cn("relative", busy && "opacity-60")}>
      {exportFileName && exportRow ? (
        <div className="mb-2 flex justify-end">
          <button type="button" className={`${opsBtnGhost} text-sm`} onClick={downloadCsv}>
            <Download className="h-4 w-4" aria-hidden />
            Export CSV
          </button>
        </div>
      ) : null}
      <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800">
        <table className="w-full min-w-[640px] text-left text-[15px]">
          <thead className="sticky top-0 z-10 bg-slate-50 text-sm font-semibold text-slate-500 dark:bg-slate-900 dark:text-slate-400">
            <tr>
              {columns.map((c) => {
                const canSort = !!c.sortValue;
                const active = sortCol === c.id;
                return (
                  <th
                    key={c.id}
                    scope="col"
                    className={cn("px-3 py-2.5", c.right && "text-right", canSort && "cursor-pointer select-none")}
                    onClick={() => toggleSort(c.id, canSort)}
                  >
                    <span className="inline-flex items-center gap-1">
                      {c.head}
                      {canSort ? (
                        active ? (
                          sortDir === "asc" ? (
                            <ArrowUp className="h-3.5 w-3.5" aria-hidden />
                          ) : (
                            <ArrowDown className="h-3.5 w-3.5" aria-hidden />
                          )
                        ) : (
                          <ArrowUpDown className="h-3.5 w-3.5 opacity-40" aria-hidden />
                        )
                      ) : null}
                    </span>
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            {slice.map((row) => (
              <tr
                key={rowKey(row)}
                className={cn(
                  "border-t border-slate-100 dark:border-slate-800",
                  onRowClick && "cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-900/50",
                )}
                onClick={onRowClick ? () => onRowClick(row) : undefined}
              >
                {columns.map((c) => (
                  <td
                    key={c.id}
                    className={cn(
                      "px-3 py-3 align-top text-slate-700 dark:text-slate-200",
                      c.right && "text-right tabular-nums",
                      c.className,
                    )}
                  >
                    {c.cell(row)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {pageCount > 1 ? (
        <p className="mt-3 flex flex-wrap items-center gap-3 text-sm text-slate-600 dark:text-slate-300">
          <span>
            {safePage * pageSize + 1}–{Math.min((safePage + 1) * pageSize, sorted.length)} of {sorted.length}
          </span>
          <button
            type="button"
            className={opsLink}
            disabled={safePage === 0}
            onClick={() => setPage((p) => Math.max(0, p - 1))}
          >
            Previous
          </button>
          <button
            type="button"
            className={opsLink}
            disabled={safePage >= pageCount - 1}
            onClick={() => setPage((p) => p + 1)}
          >
            Next
          </button>
        </p>
      ) : null}
    </div>
  );
}
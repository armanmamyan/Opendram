import { useEffect, useRef, useState, type ReactNode } from "react";
import { cn } from "@apollo/ui";

export interface Column<T> {
  key: string;
  header: string;
  cell: (row: T) => ReactNode;
  className?: string;
  align?: "right";
  width?: string;
}

/** Dense table: sticky header, ↑↓ moves, Enter opens. Rows are buttons for a11y. */
export function DataTable<T>({
  rows,
  columns,
  rowKey,
  onOpen,
  selectedKey,
  empty,
  tourId,
  loading,
}: {
  rows: T[];
  columns: Column<T>[];
  rowKey: (r: T) => string;
  onOpen?: (r: T) => void;
  selectedKey?: string | null;
  empty: ReactNode;
  tourId?: string;
  /** While true, an empty list renders a quiet placeholder instead of the empty-state CTA. */
  loading?: boolean;
}) {
  const [cursor, setCursor] = useState(-1);
  const ref = useRef<HTMLTableElement>(null);
  useEffect(() => setCursor(-1), [rows.length]);
  if (rows.length === 0 && loading)
    return (
      <div
        className="text-muted-foreground px-4 py-10 text-center text-sm"
        aria-busy="true"
      />
    );
  if (rows.length === 0) return <>{empty}</>;
  const onKey = (e: React.KeyboardEvent) => {
    if (e.target !== e.currentTarget) return;
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setCursor((c) => Math.min(rows.length - 1, c + 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setCursor((c) => Math.max(0, c - 1));
    } else if (e.key === "Enter" && cursor >= 0 && onOpen) {
      onOpen(rows[cursor]!);
    }
  };
  return (
    <div className="overflow-auto" data-desktop-table data-tour={tourId}>
      <table
        ref={ref}
        className="table-dense w-full border-collapse text-left"
        tabIndex={0}
        onKeyDown={onKey}
        role="grid"
        aria-rowcount={rows.length}
      >
        <thead>
          <tr className="border-border border-b">
            {columns.map((c) => (
              <th
                key={c.key}
                scope="col"
                className={cn(
                  "text-muted-foreground px-3 text-xs font-medium",
                  c.align === "right" && "text-right",
                  c.className,
                )}
                style={c.width ? { width: c.width } : undefined}
              >
                {c.header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, i) => {
            const k = rowKey(row);
            const active = i === cursor || k === selectedKey;
            return (
              <tr
                key={k}
                role="row"
                aria-selected={active}
                className={cn(
                  "border-border/60 hover:bg-accent/40 border-b transition-colors duration-100",
                  active && "bg-accent/60",
                  onOpen && "cursor-pointer",
                )}
                onClick={() => {
                  setCursor(i);
                  onOpen?.(row);
                }}
              >
                {columns.map((c) => (
                  <td
                    key={c.key}
                    className={cn(
                      "px-3 align-middle",
                      c.align === "right" && "text-right",
                      c.className,
                    )}
                  >
                    {c.cell(row)}
                  </td>
                ))}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

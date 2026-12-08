import type { ReactNode } from "react";
import { MobileOnly } from "@/components/shared/mobile-only";
import { cn } from "@/lib/utils";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

export type DataTableColumn<T> = {
  key: string;
  header: ReactNode;
  className?: string;
  cell: (row: T) => ReactNode;
};

export function DataTable<T>({
  columns,
  rows,
  getRowKey,
  empty,
  caption,
  mobile,
}: {
  columns: DataTableColumn<T>[];
  rows: T[];
  getRowKey: (row: T) => string;
  empty?: ReactNode;
  caption?: string;
  /** Designed two-line row below md: line 1 = title + value, line 2 = meta text + status pill. */
  mobile?: { title: string; value?: string; status?: string; meta: (row: T) => ReactNode };
}) {
  if (rows.length === 0 && empty) {
    return <>{empty}</>;
  }

  const cell = (row: T, key: string | undefined) => columns.find((column) => column.key === key)?.cell(row);

  return (
    <>
      {mobile ? (
        <MobileOnly>
        <ul className="divide-y divide-[var(--rule)] rounded-lg border border-border bg-surface md:hidden" aria-label={caption}>
          {rows.map((row) => (
            <li key={getRowKey(row)} className="px-4 py-3">
              <div className="flex items-baseline justify-between gap-3">
                <div className="min-w-0 text-sm font-medium">{cell(row, mobile.title)}</div>
                <div className="shrink-0 text-sm tabular-nums">{cell(row, mobile.value)}</div>
              </div>
              <div className="mt-1 flex items-center justify-between gap-3 text-[13px] text-muted-foreground">
                <span className="min-w-0 truncate">{mobile.meta(row)}</span>
                <span className="shrink-0">{cell(row, mobile.status)}</span>
              </div>
              {columns.some((column) => column.key === "actions") ? (
                <div className="mt-2 flex justify-end empty:hidden">{cell(row, "actions")}</div>
              ) : null}
            </li>
          ))}
        </ul>
        </MobileOnly>
      ) : null}
    <div className={mobile ? "max-md:hidden" : undefined}>
    <Table className="max-md:block">
      {caption ? <caption className="sr-only">{caption}</caption> : null}
      <TableHeader className="max-md:hidden">
        <TableRow>
          {columns.map((column) => (
            <TableHead key={column.key} className={column.className}>
              {column.header}
            </TableHead>
          ))}
        </TableRow>
      </TableHeader>
      <TableBody className="max-md:block">
        {rows.map((row) => (
          <TableRow key={getRowKey(row)} className="max-md:flex max-md:flex-wrap max-md:items-baseline max-md:gap-x-4 max-md:gap-y-1 max-md:px-4 max-md:py-3">
            {columns.map((column, index) => (
              <TableCell
                key={column.key}
                data-label={typeof column.header === "string" && column.header ? column.header : undefined}
                className={cn(
                  column.className,
                  "max-md:block max-md:p-0 max-md:text-left max-md:text-sm",
                  index === 0 && "max-md:w-full max-md:pb-1",
                  index > 0 && "max-md:before:mr-1 max-md:before:text-xs max-md:before:text-muted-foreground max-md:before:content-[attr(data-label)':']",
                )}
              >
                {column.cell(row)}
              </TableCell>
            ))}
          </TableRow>
        ))}
      </TableBody>
    </Table>
    </div>
    </>
  );
}

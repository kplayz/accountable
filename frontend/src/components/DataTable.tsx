import {
  type ColumnDef,
  getCoreRowModel,
  getPaginationRowModel,
  getSortedRowModel,
  type PaginationState,
  type SortingState,
  useReactTable,
} from "@tanstack/react-table";
import { ArrowDown, ArrowUp, Pencil, Search, Trash2 } from "lucide-react";
import { type ReactNode, useEffect, useId, useMemo, useState } from "react";
import { useNavigate } from "react-router";
import { Button } from "@/components/ui/button";
import { searchRows } from "@/lib/search";
import { cn } from "@/lib/utils";

export const PAGE_SIZE = 50;

export type Column<T> = {
  id: string;
  header: string;
  /** The text shown, which search looks through. */
  text: (row: T) => string | null | undefined;
  /** What to sort by, when it isn't the text: numbers, or dates as YYYY-MM-DD. */
  sortValue?: (row: T) => string | number;
  cell?: (row: T) => ReactNode;
  /** Money and percentages: right-aligned, in JetBrains Mono, on one line. */
  numeric?: boolean;
  /** Keep the value on one line, such as a phone number. */
  nowrap?: boolean;
};

type Props<T> = {
  rows: T[];
  columns: Column<T>[];
  initialSort: { id: string; desc?: boolean };
  /** Plural, for the empty line: "No deals match ...". */
  noun: string;
  rowHref: (row: T) => string;
  rowName: (row: T) => string;
  onEdit: (row: T) => void;
  onDelete: (row: T) => void;
  toolbar?: ReactNode;
};

/** Search, sorting by heading, 50 rows a page, and rows that open their record (spec 2.4). */
export function DataTable<T extends { id: number }>({
  rows,
  columns,
  initialSort,
  noun,
  rowHref,
  rowName,
  onEdit,
  onDelete,
  toolbar,
}: Props<T>) {
  const navigate = useNavigate();
  const searchId = useId();
  const [query, setQuery] = useState("");
  const [sorting, setSorting] = useState<SortingState>([
    { id: initialSort.id, desc: !!initialSort.desc },
  ]);
  const [pagination, setPagination] = useState<PaginationState>({
    pageIndex: 0,
    pageSize: PAGE_SIZE,
  });

  const filtered = useMemo(
    () => searchRows(rows, query, (row) => columns.map((c) => c.text(row))),
    [rows, query, columns],
  );

  const columnDefs = useMemo<ColumnDef<T>[]>(
    () =>
      columns.map((c) => ({
        id: c.id,
        header: c.header,
        accessorFn: (row: T) => (c.sortValue ? c.sortValue(row) : (c.text(row) ?? "")),
        sortingFn: c.sortValue ? "basic" : "text",
      })),
    [columns],
  );

  const table = useReactTable({
    data: filtered,
    columns: columnDefs,
    state: { sorting, pagination },
    onSortingChange: setSorting,
    onPaginationChange: setPagination,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
    getRowId: (row) => String(row.id),
    autoResetPageIndex: false,
    enableSortingRemoval: false,
    sortDescFirst: false,
  });

  const pageCount = table.getPageCount();
  useEffect(() => {
    if (pagination.pageIndex > 0 && pagination.pageIndex >= pageCount) {
      setPagination((p) => ({ ...p, pageIndex: Math.max(0, pageCount - 1) }));
    }
  }, [pageCount, pagination.pageIndex]);

  const pageRows = table.getRowModel().rows;
  const first = pagination.pageIndex * PAGE_SIZE + 1;
  const last = Math.min(filtered.length, first + PAGE_SIZE - 1);
  const byId = new Map(columns.map((c) => [c.id, c]));

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <div className="relative w-[320px]">
          <label htmlFor={searchId} className="sr-only">
            Search {noun}
          </label>
          <Search
            aria-hidden
            className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-ink-muted"
          />
          <input
            id={searchId}
            type="search"
            value={query}
            placeholder={`Search ${noun}`}
            onChange={(event) => {
              setQuery(event.target.value);
              setPagination((p) => ({ ...p, pageIndex: 0 }));
            }}
            className="h-10 w-full rounded-control bg-page pr-3 pl-9 text-ink placeholder:text-ink-muted"
          />
        </div>
        {toolbar}
      </div>

      {/* A table too wide for a narrow page scrolls in here. The padding leaves room for the
          focus ring, which the scrolling area would otherwise cut off. */}
      <div className="-m-1 overflow-x-auto p-1">
        <table className="w-full border-separate border-spacing-0 text-left">
          <thead>
            {table.getHeaderGroups().map((group) => (
              <tr key={group.id}>
                {group.headers.map((header) => {
                  const column = byId.get(header.column.id)!;
                  const sorted = header.column.getIsSorted();
                  return (
                    <th
                      key={header.id}
                      aria-sort={
                        sorted === "asc" ? "ascending" : sorted === "desc" ? "descending" : "none"
                      }
                      className={cn(
                        // 10px each side, as on the cells: with 12px, the seven columns of contacts
                        // run past their panel at 1280 wide.
                        "h-9 px-2.5 text-small font-medium text-ink-muted",
                        column.numeric && "text-right",
                        (column.numeric || column.nowrap) && "whitespace-nowrap",
                      )}
                    >
                      <button
                        type="button"
                        onClick={header.column.getToggleSortingHandler()}
                        className={cn(
                          "inline-flex items-center gap-1 rounded-[6px] hover:text-ink",
                          column.numeric && "flex-row-reverse",
                          sorted && "text-ink",
                        )}
                      >
                        {column.header}
                        {sorted === "asc" && <ArrowUp aria-hidden className="size-3.5" />}
                        {sorted === "desc" && <ArrowDown aria-hidden className="size-3.5" />}
                      </button>
                    </th>
                  );
                })}
                <th className="w-[88px]">
                  <span className="sr-only">Actions</span>
                </th>
              </tr>
            ))}
          </thead>
          <tbody>
            {pageRows.map((row) => {
              const record = row.original;
              return (
                <tr
                  key={row.id}
                  onClick={() => navigate(rowHref(record))}
                  className="group cursor-pointer [&>td]:transition-colors hover:[&>td]:bg-page"
                >
                  {row.getVisibleCells().map((cell) => {
                    const column = byId.get(cell.column.id)!;
                    return (
                      <td
                        key={cell.id}
                        className={cn(
                          "h-11 px-2.5 py-1.5 align-middle first:rounded-l-control",
                          column.numeric && "num text-right",
                          (column.numeric || column.nowrap) && "whitespace-nowrap",
                        )}
                      >
                        {column.cell ? column.cell(record) : (column.text(record) ?? "")}
                      </td>
                    );
                  })}
                  <td className="rounded-r-control px-2 text-right whitespace-nowrap">
                    <Button
                      variant="ghost"
                      size="icon"
                      aria-label={`Edit ${rowName(record)}`}
                      onClick={(event) => {
                        event.stopPropagation();
                        onEdit(record);
                      }}
                    >
                      <Pencil aria-hidden />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      aria-label={`Delete ${rowName(record)}`}
                      className="hover:text-rasp-ink"
                      onClick={(event) => {
                        event.stopPropagation();
                        onDelete(record);
                      }}
                    >
                      <Trash2 aria-hidden />
                    </Button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {filtered.length === 0 && (
        <p className="px-3 py-6 text-ink-muted">
          {query.trim() ? `No ${noun} match "${query.trim()}".` : `No ${noun} yet.`}
        </p>
      )}

      {pageCount > 1 && (
        <nav
          aria-label="Pages"
          className="mt-4 flex items-center justify-end gap-3 text-[13px] text-ink-muted"
        >
          <span>
            <span className="num">{first.toLocaleString("en-US")}</span> to{" "}
            <span className="num">{last.toLocaleString("en-US")}</span> of{" "}
            <span className="num">{filtered.length.toLocaleString("en-US")}</span>
          </span>
          <Button
            variant="secondary"
            size="sm"
            disabled={!table.getCanPreviousPage()}
            onClick={() => table.previousPage()}
          >
            Previous
          </Button>
          <Button
            variant="secondary"
            size="sm"
            disabled={!table.getCanNextPage()}
            onClick={() => table.nextPage()}
          >
            Next
          </Button>
        </nav>
      )}
    </div>
  );
}

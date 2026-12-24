// Module owner: Shayaan Rasheed (25046929). Practice project, written with AI assistance.
// Table sorting. The sorted column is kept in the address (?sort=column&dir=asc), like the filters,
// so a sorted list survives paging, Back and bookmarks. Each table names the columns it allows.

export type SortDir = "asc" | "desc";
export type Sort = { key: string; dir: SortDir };
type Value = string | number | Date | boolean | null | undefined | { toString(): string };

/** The sort a table should use: the one in the address if the table knows that column, otherwise its default. */
export function readSort(params: Record<string, string | undefined>, keys: readonly string[], fallback: Sort): Sort {
  if (!params.sort || !keys.includes(params.sort)) return fallback;
  return { key: params.sort, dir: params.dir === "desc" ? "desc" : "asc" };
}

function comparable(v: Value): string | number | null {
  if (v === null || v === undefined || v === "") return null;
  if (typeof v === "number") return v;
  if (typeof v === "boolean") return v ? 1 : 0;
  if (v instanceof Date) return v.getTime();
  if (typeof v === "string") return v;
  // Prisma Decimal
  const n = Number(v.toString());
  return isNaN(n) ? v.toString() : n;
}

/** Sorts rows already loaded in memory (lists without paging and the reports). Empty values always go last. */
export function sortRows<T>(rows: T[], sort: Sort, by: Record<string, (row: T) => Value>): T[] {
  const get = by[sort.key];
  if (!get) return rows;
  const sign = sort.dir === "asc" ? 1 : -1;
  return rows
    .map((row, i) => ({ row, i, v: comparable(get(row)) }))
    .sort((a, b) => {
      if (a.v === null || b.v === null) return a.v === b.v ? a.i - b.i : a.v === null ? 1 : -1;
      const c = typeof a.v === "number" && typeof b.v === "number"
        ? a.v - b.v
        : String(a.v).localeCompare(String(b.v), "en-GB", { numeric: true, sensitivity: "base" });
      return c === 0 ? a.i - b.i : c * sign;
    })
    .map((x) => x.row);
}

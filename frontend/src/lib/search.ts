/** Keeps the rows where any of the shown columns' text contains the query, ignoring case. */
export function searchRows<T>(
  rows: T[],
  query: string,
  texts: (row: T) => (string | null | undefined)[],
): T[] {
  const needle = query.trim().toLowerCase();
  if (!needle) return rows;
  return rows.filter((row) =>
    texts(row).some((text) => text != null && text.toLowerCase().includes(needle)),
  );
}

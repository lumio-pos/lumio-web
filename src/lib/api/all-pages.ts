const pageSize = 200;
// A list is read one page after the other, and a longer one would keep the page
// waiting and the server busy.
const maxPages = 5;

export type List<Row> = {
  rows: Row[];
  /** False when the list goes on after the last page that was read. */
  isComplete: boolean;
};

type ReadPage<Row> = (params: {
  page: number;
  pageSize: number;
}) => Promise<{ result: Row[]; meta: { total?: number } }>;

/**
 * Reads a list by page number to its end, or its first 1,000 rows. With
 * `needsAll` it stops after the first page when the list is longer than that.
 */
export async function readAllPages<Row>(
  readPage: ReadPage<Row>,
  { needsAll = false }: { needsAll?: boolean } = {},
): Promise<List<Row>> {
  const rows: Row[] = [];
  for (let page = 1; ; page += 1) {
    const { result, meta } = await readPage({ page, pageSize });
    rows.push(...result);
    // Every list by page has a total. Its type is optional, because all answers
    // share one type of `meta`.
    const total = meta.total ?? 0;
    if (page * pageSize >= total) return { rows, isComplete: true };
    const isTooLong = needsAll && total > maxPages * pageSize;
    if (isTooLong || page === maxPages) return { rows, isComplete: false };
  }
}

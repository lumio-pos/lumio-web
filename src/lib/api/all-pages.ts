const pageSize = 200;

export type List<Row> = {
  rows: Row[];
  /** False when the list goes on after the last page that was read. */
  isComplete: boolean;
};

type ReadPage<Row> = (params: {
  page: number;
  pageSize: number;
}) => Promise<{ result: Row[]; meta: { total?: number } }>;

type ReadOptions = {
  /** Stop after the first page when the list has more than `maxPages`. */
  needsAll?: boolean;
  /**
   * How many pages of 200 rows are read. They come one after the other, and
   * more of them keep the page waiting and the server busy.
   */
  maxPages?: number;
};

/** Reads a list by page number to its end, or its first `maxPages`. */
export async function readAllPages<Row>(
  readPage: ReadPage<Row>,
  { needsAll = false, maxPages = 5 }: ReadOptions = {},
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

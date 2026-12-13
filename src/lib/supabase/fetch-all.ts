/**
 * Reads every row of a query, page by page.
 *
 * The Supabase API returns at most `max_rows` rows per request (1000 by default, see
 * supabase/config.toml) and says nothing when it cuts a result short. A query with `.limit(5000)`
 * therefore still gets 1000 rows, and totals, workload ratios and exports computed from it are
 * silently wrong for a large group. Every query that can return more than a page goes through here.
 *
 * `page(from, to)` must build a fresh query each time, end with `.range(from, to)`, and be ordered
 * by a unique column (add `.order("id")` as a tie-breaker), so pages neither overlap nor skip.
 * Keep the project's max_rows at PAGE_SIZE or above: a shorter page is read as the last one.
 */
export const PAGE_SIZE = 1000;
/** Safety stop for one request: no screen or export should need more. */
export const MAX_ROWS = 100_000;

export interface PageResult<T> { data: T[] | null; error: { message: string } | null }

export async function fetchAll<T>(
  page: (from: number, to: number) => PromiseLike<PageResult<T>>,
  max = MAX_ROWS,
): Promise<{ data: T[]; error: { message: string } | null }> {
  const rows: T[] = [];
  while (rows.length < max) {
    const { data, error } = await page(rows.length, rows.length + PAGE_SIZE - 1);
    if (error) return { data: rows, error };
    if (!data?.length) break;
    rows.push(...data);
    if (data.length < PAGE_SIZE) break;
  }
  return { data: rows.slice(0, max), error: null };
}

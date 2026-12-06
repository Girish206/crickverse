import { apiClient } from "./client";
import type { ApiEnvelope } from "./types";

// The API's list endpoints answer a page at a time when asked (?limit, then
// ?cursor=<nextCursor> until it's null; the API's utils/paginate.ts), so no
// single reply grows with the whole database. These read every page.
// An API from before paging sends the whole list at once, with no
// nextCursor, which ends the loop after the first reply.

type Paged<Body> = ApiEnvelope<Body> & { nextCursor?: string | null };

// A list longer than this many pages is a fault, not data.
const MAX_PAGES = 1000;

// Each page's body, in order.
export async function getPages<Body>(url: string, params: Record<string, unknown> = {}, limit = 200): Promise<Body[]> {
  const bodies: Body[] = [];
  let cursor: string | null = null;
  for (let page = 0; page < MAX_PAGES; page += 1) {
    const response: { data: Paged<Body> } = await apiClient.get<Paged<Body>>(url, {
      params: { ...params, limit, ...(cursor ? { cursor } : {}) },
    });
    bodies.push(response.data.data);
    cursor = response.data.nextCursor ?? null;
    if (!cursor) return bodies;
  }
  throw new Error(`${url} has too many pages`);
}

// Rows added or removed while the pages were read can shift one onto the
// next page too; it's kept once.
export function uniqueById<Row extends { id: number }>(rows: Row[]): Row[] {
  const seen = new Set<number>();
  return rows.filter((row) => (seen.has(row.id) ? false : (seen.add(row.id), true)));
}

// Every row of a paged list.
export async function getAllRows<Row extends { id: number }>(
  url: string,
  params: Record<string, unknown> = {},
  limit = 200,
): Promise<Row[]> {
  return uniqueById((await getPages<Row[]>(url, params, limit)).flat());
}

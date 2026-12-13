import { nameKey } from "./format";

export type RosterMatch = { id: string } | { ambiguous: true } | null;

/**
 * Matches names in a GPS export to roster athletes. A name that two athletes share is ambiguous and never
 * matched: guessing would put one athlete's data on the other's record.
 */
export function rosterMatcher(athletes: { id: string; full_name: string }[]): (name: string) => RosterMatch {
  const byKey = new Map<string, string | null>();
  for (const a of athletes) {
    const key = nameKey(a.full_name);
    byKey.set(key, byKey.has(key) ? null : a.id);
  }
  return (name) => {
    const key = nameKey(name);
    if (!byKey.has(key)) return null;
    const id = byKey.get(key);
    return id ? { id } : { ambiguous: true };
  };
}

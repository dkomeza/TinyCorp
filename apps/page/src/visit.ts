// When your visit started, to show what finished since the one before. The tab may stay open all day, so a visit isn't
// the same as opening the page: it ends once the page has been out of sight for a while.
import { useEffect, useState } from "react";

const AWAY_MS = 30 * 60 * 1000;
const STORED_AS = "visit";

/** `since` is when the visit before this one ended. Both are written like the times of events. */
export type Visit = { since: string; lastSeen: string };

export function visitAt(now: string, before: Visit | undefined): Visit {
  if (!before) return { since: now, lastSeen: now };
  const wasAway = Date.parse(now) - Date.parse(before.lastSeen) > AWAY_MS;
  return { since: wasAway ? before.lastSeen : before.since, lastSeen: now };
}

/** The time from which something counts as finished since your last visit. */
export function useVisitStart(): string {
  const [since, setSince] = useState(readVisitStart);
  useEffect(() => {
    const check = () => setSince(readVisitStart());
    document.addEventListener("visibilitychange", check);
    const timer = setInterval(check, 60 * 1000);
    return () => {
      document.removeEventListener("visibilitychange", check);
      clearInterval(timer);
    };
  }, []);
  return since;
}

/** Also remembers that you are here, unless the page is out of sight. */
function readVisitStart(): string {
  const stored = localStorage.getItem(STORED_AS);
  const before = stored ? (JSON.parse(stored) as Visit) : undefined;
  const visit = visitAt(new Date().toISOString(), before);
  if (document.visibilityState === "visible") localStorage.setItem(STORED_AS, JSON.stringify(visit));
  return visit.since;
}

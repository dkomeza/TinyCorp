// The one place everything goes through. It writes each event down, then passes it on.
import Database from "better-sqlite3";
import type { OfficeEvent, Recorded } from "../events.ts";
import { applyEvent, emptyOffice, type OfficeState } from "../state.ts";

type Listener = (event: Recorded) => void;

export type Office = ReturnType<typeof openOffice>;

export function openOffice(file: string) {
  const db = new Database(file);
  db.exec(`CREATE TABLE IF NOT EXISTS events (
    id INTEGER PRIMARY KEY,
    at TEXT NOT NULL,
    event TEXT NOT NULL CHECK (json_valid(event))
  ) STRICT`);

  let state = emptyOffice;
  const history = db.prepare<[], { id: number; at: string; event: string }>("SELECT id, at, event FROM events ORDER BY id");
  for (const { id, at, event } of history.iterate()) {
    state = applyEvent(state, { ...(JSON.parse(event) as OfficeEvent), id, at });
  }

  const insert = db.prepare<[string, string]>("INSERT INTO events (at, event) VALUES (?, ?)");
  // One transaction, so an event that can't have happened isn't kept either.
  const write = db.transaction((event: OfficeEvent) => {
    const at = new Date().toISOString();
    const id = Number(insert.run(at, JSON.stringify(event)).lastInsertRowid);
    const recorded: Recorded = { ...event, id, at };
    return { recorded, next: applyEvent(state, recorded) };
  });

  const listeners = new Set<Listener>();
  const undelivered: Recorded[] = [];
  let delivering = false;

  /** A listener may record something itself. That waits its turn, so everyone hears events in the same order. */
  function deliver(event: Recorded) {
    undelivered.push(event);
    if (delivering) return;
    delivering = true;
    for (let next = undelivered.shift(); next; next = undelivered.shift()) {
      for (const listener of listeners) {
        try {
          listener(next);
        } catch (error) {
          // The event is already on record, so one broken listener must not keep it from the others.
          console.error(`A listener failed on event ${next.id}`, error);
        }
      }
    }
    delivering = false;
  }

  return {
    now: (): OfficeState => state,
    /** Throws, and keeps nothing, when the event can't have happened. */
    record(event: OfficeEvent): void {
      const { recorded, next } = write(event);
      state = next;
      deliver(recorded);
    },
    /** Hears everything from here on. Returns a function that stops it. */
    listen(listener: Listener): () => void {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
    close(): void {
      db.close();
    },
  };
}

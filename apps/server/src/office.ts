// The one place everything goes through. It writes each event down, then passes it on.
import type { ConversationPage, HaveRead, Signals, Where } from "@tinycorp/shared/api";
import { keyOf, peopleIn } from "@tinycorp/shared/conversations";
import { BOSS, type Handoff, type Message, type OfficeEvent, type Recorded } from "@tinycorp/shared/events";
import { needsYou } from "@tinycorp/shared/needs-you";
import { applyEvent, emptyOffice, type OfficeState, Refused } from "@tinycorp/shared/state";
import Database from "better-sqlite3";
import { openUnread } from "./unread.ts";

type Listener = (event: Recorded) => void;

export type Office = ReturnType<typeof openOffice>;

export function openOffice(file: string) {
  const db = new Database(file);
  db.exec(`CREATE TABLE IF NOT EXISTS events (
    id INTEGER PRIMARY KEY,
    at TEXT NOT NULL,
    event TEXT NOT NULL CHECK (json_valid(event))
  ) STRICT`);
  // What employees still have to read. Unlike the events, this only matters until they have, so it isn't part of the history.
  db.exec(`CREATE TABLE IF NOT EXISTS waiting (
    employee TEXT NOT NULL,
    event INTEGER NOT NULL REFERENCES events (id),
    PRIMARY KEY (employee, event)
  ) STRICT`);

  let state = emptyOffice;
  // Where to find each message on disk, by id. Worked out from the history, like the state.
  const inConversation = new Map<string, number[]>();
  const inThread = new Map<number, number[]>();

  /** Makes a recorded event count. */
  function take(event: Recorded, next: OfficeState) {
    state = next;
    if (event.kind !== "message") return;
    if (event.thread === undefined) append(inConversation, keyOf(event.to), event.id);
    else append(inThread, event.thread, event.id);
  }

  type Row = { id: number; at: string; event: string };
  const fromRow = ({ id, at, event }: Row): Recorded => ({ ...(JSON.parse(event) as OfficeEvent), id, at });
  for (const row of db.prepare<[], Row>("SELECT id, at, event FROM events ORDER BY id").iterate()) {
    const event = fromRow(row);
    take(event, applyEvent(state, event));
  }

  const select = db.prepare<[number], Row>("SELECT id, at, event FROM events WHERE id = ?");
  function message(id: number): Recorded<Message> | undefined {
    const row = select.get(id);
    const event = row && fromRow(row);
    return event?.kind === "message" ? event : undefined;
  }
  const messages = (ids: number[]) => ids.map((id) => message(id)!);

  function checkThread(event: OfficeEvent) {
    if (event.kind !== "message" || event.thread === undefined) return;
    const start = message(event.thread);
    if (!start || start.thread !== undefined || keyOf(start.to) !== keyOf(event.to)) {
      throw new Refused(`Message ${event.thread} doesn't start a thread in this conversation`);
    }
  }

  function checkQuestion(event: OfficeEvent) {
    if (event.kind !== "status" || event.status.kind !== "inLine") return;
    const question = message(event.status.question);
    const conversation = question && state.conversations[keyOf(question.to)];
    if (question?.from !== event.employee || !conversation || !peopleIn(conversation, []).includes(BOSS)) {
      throw new Refused(`${event.employee} can only get in line with a question they asked the boss`);
    }
  }

  const selectWaiting = db.prepare<[string], Row>(
    "SELECT id, at, events.event FROM waiting JOIN events ON events.id = waiting.event WHERE employee = ? ORDER BY id",
  );
  const insertWaiting = db.prepare<[string, number]>("INSERT INTO waiting (employee, event) VALUES (?, ?)");
  const deleteWaiting = db.prepare<[string, number]>("DELETE FROM waiting WHERE employee = ? AND event = ?");

  const unread = openUnread(db);
  // Only in memory: after a restart nobody is writing anymore.
  const replying = new Map<string, Where>();

  function stopReplyingAfter(event: OfficeEvent) {
    if (event.kind === "message") {
      const where = replying.get(event.from);
      if (where?.conversation === keyOf(event.to) && where.thread === event.thread) replying.delete(event.from);
    }
    // Someone who failed, for example, won't finish what they were writing.
    if (event.kind === "status" && event.status.kind !== "working" && event.status.kind !== "talking") replying.delete(event.employee);
  }

  function waiting(): Record<string, Where> {
    const waiting: Record<string, Where> = {};
    for (const need of needsYou(state)) {
      const question = need.kind === "question" && message(need.question);
      if (question) waiting[need.employee] = { conversation: keyOf(question.to), thread: question.thread };
    }
    return waiting;
  }

  const signals = (): Signals => ({ unread: unread.now(), replying: Object.fromEntries(replying), waiting: waiting() });
  const signalListeners = new Set<(signals: Signals) => void>();
  function sendSignals() {
    const now = signals();
    for (const listener of signalListeners) listener(now);
  }

  const insert = db.prepare<[string, string]>("INSERT INTO events (at, event) VALUES (?, ?)");
  // One transaction, so an event that can't have happened isn't kept either.
  const write = db.transaction((event: OfficeEvent) => {
    checkThread(event);
    checkQuestion(event);
    const at = new Date().toISOString();
    const id = Number(insert.run(at, JSON.stringify(event)).lastInsertRowid);
    const recorded: Recorded = { ...event, id, at };
    const next = applyEvent(state, recorded);
    if (recorded.kind === "message") unread.add(recorded);
    return { recorded, next };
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
    /** Throws `Refused`, and keeps nothing, when the event can't have happened. */
    record(event: OfficeEvent): Recorded {
      const { recorded, next } = write(event);
      take(recorded, next);
      stopReplyingAfter(recorded);
      deliver(recorded);
      sendSignals();
      return recorded;
    },
    message,
    /** The latest messages of the conversation with this key, without the replies in its threads. */
    conversation(key: string, limit: number): ConversationPage {
      const ids = inConversation.get(key) ?? [];
      return {
        messages: messages(ids.slice(-limit)).map((start) => ({ ...start, replies: inThread.get(start.id)?.length ?? 0 })),
        hasOlder: ids.length > limit,
      };
    },
    /** The message that starts the thread, then every reply. Empty when there is no such message. */
    thread(id: number): Recorded<Message>[] {
      const start = message(id);
      return start && start.thread === undefined ? [start, ...messages(inThread.get(id) ?? [])] : [];
    },
    /** What the employee still has to read, oldest first. */
    waitingFor: (employee: string) => selectWaiting.all(employee).map(fromRow) as Recorded<Message | Handoff>[],
    keepWaiting: (employee: string, event: Recorded<Message | Handoff>) => void insertWaiting.run(employee, event.id),
    doneWaiting: db.transaction((employee: string, ids: number[]) => {
      for (const id of ids) deleteWaiting.run(employee, id);
    }),
    /** Hears everything from here on. Returns a function that stops it. */
    listen(listener: Listener): () => void {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
    signals,
    /** Hears all signals again whenever one may have changed. Returns a function that stops it. */
    listenToSignals(listener: (signals: Signals) => void): () => void {
      signalListeners.add(listener);
      return () => void signalListeners.delete(listener);
    },
    haveRead(read: HaveRead): void {
      unread.remove(read);
      sendSignals();
    },
    /**
     * Shows where an employee is writing a message. It ends by itself once they send it there, or stop working. Pass
     * `undefined` when they decide not to send anything.
     */
    setReplying(employee: string, where: Where | undefined): void {
      if (where) replying.set(employee, where);
      else replying.delete(employee);
      sendSignals();
    },
    close(): void {
      db.close();
    },
  };
}

function append<Key>(lists: Map<Key, number[]>, key: Key, id: number) {
  const list = lists.get(key);
  if (list) list.push(id);
  else lists.set(key, [id]);
}

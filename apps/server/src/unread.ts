// What you haven't read yet. It isn't an event, because it is about you and not the company, and a message only has to be
// here until you read it. What was already in the history when this table was new therefore counts as read.
import type { HaveRead, Unread } from "@tinycorp/shared/api";
import { keyOf } from "@tinycorp/shared/conversations";
import { BOSS, type Message, type Recorded } from "@tinycorp/shared/events";
import type { Database } from "better-sqlite3";

export function openUnread(db: Database) {
  db.exec(`CREATE TABLE IF NOT EXISTS unread (
    message INTEGER PRIMARY KEY,
    conversation TEXT NOT NULL,
    thread INTEGER
  ) STRICT`);

  const insert = db.prepare<[number, string, number | null]>("INSERT INTO unread (message, conversation, thread) VALUES (?, ?, ?)");
  // "IS" also matches no thread with no thread, so reading a conversation leaves the replies in its threads unread.
  const remove = db.prepare<[string, number | null, number]>("DELETE FROM unread WHERE conversation = ? AND thread IS ? AND message <= ?");
  const count = db.prepare<[], { conversation: string; thread: number | null; messages: number }>(
    "SELECT conversation, thread, count(*) AS messages FROM unread GROUP BY conversation, thread ORDER BY min(message)",
  );

  return {
    /** What you write yourself is never unread, and neither is what employees say in chats without you. */
    add({ id, from, to, thread }: Recorded<Message>): void {
      if (from === BOSS || (to.kind === "people" && !to.people.includes(BOSS))) return;
      insert.run(id, keyOf(to), thread ?? null);
    },
    remove({ conversation, thread, upTo }: HaveRead): void {
      remove.run(conversation, thread ?? null, upTo);
    },
    /** By conversation. One without anything unread is left out. */
    now(): Record<string, Unread> {
      const unread: Record<string, Unread> = {};
      for (const { conversation, thread, messages } of count.all()) {
        const here = (unread[conversation] ??= { messages: 0, threads: {} });
        if (thread === null) here.messages = messages;
        else here.threads[thread] = messages;
      }
      return unread;
    },
  };
}

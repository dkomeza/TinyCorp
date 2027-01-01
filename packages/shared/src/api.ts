// What the page and the server say to each other. The server checks what it gets against the schemas.
import { z } from "zod";
import type { Message, Recorded } from "./events.ts";
import type { OfficeState } from "./state.ts";

/** What the page receives: first how everything is, then each change. */
export type PageUpdate =
  | { kind: "now"; state: OfficeState; signals: Signals }
  | { kind: "event"; event: Recorded }
  | { kind: "signals"; signals: Signals };

/** What helps you follow every conversation at once. It isn't history, so it is sent whole whenever it may have changed. */
export type Signals = {
  /** By conversation. One without anything unread isn't in here. */
  unread: Record<string, Unread>;
  /** Where each employee is writing a message right now. They write one at a time. */
  replying: Record<string, Where>;
  /** Where each employee asked the question they are in line with. */
  waiting: Record<string, Where>;
};

/** How many messages you haven't read, apart from the replies in each thread, which go by the thread's id. */
export type Unread = { messages: number; threads: Record<number, number> };

/** `conversation` is the key from `keyOf`. */
export type Where = { conversation: string; thread?: number };

/** The latest messages of a conversation, oldest first. Replies in threads are only counted. */
export type ConversationPage = { messages: (Recorded<Message> & { replies: number })[]; hasOlder: boolean };

/** What you write. `conversation` is the key from `keyOf`. */
export const NewMessage = z.object({ conversation: z.string(), text: z.string().regex(/\S/), thread: z.int().optional(), interrupts: z.literal(true).optional() });
export type NewMessage = z.infer<typeof NewMessage>;

/** Without a thread, this is about the conversation itself and not the replies in its threads. */
export const HaveRead = z.object({ conversation: z.string(), thread: z.int().optional(), upTo: z.int() });
export type HaveRead = z.infer<typeof HaveRead>;

export const NewChannel = z.object({ channel: z.string(), members: z.union([z.literal("everyone"), z.array(z.string())]) });
export type NewChannel = z.infer<typeof NewChannel>;

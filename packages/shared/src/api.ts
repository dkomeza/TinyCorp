// What the page and the server say to each other. The server checks what it gets against the schemas.
import { z } from "zod";
import type { Message, Recorded } from "./events.ts";
import type { OfficeState } from "./state.ts";

/** What the page receives: first how everything is, then each change. */
export type PageUpdate = { kind: "now"; state: OfficeState } | { kind: "event"; event: Recorded };

/** The latest messages of a conversation, oldest first. Replies in threads are only counted. */
export type ConversationPage = { messages: (Recorded<Message> & { replies: number })[]; hasOlder: boolean };

/** What you write. `conversation` is the key from `keyOf`. */
export const NewMessage = z.object({ conversation: z.string(), text: z.string().regex(/\S/), thread: z.int().optional(), interrupts: z.literal(true).optional() });
export type NewMessage = z.infer<typeof NewMessage>;

export const NewChannel = z.object({ channel: z.string(), members: z.union([z.literal("everyone"), z.array(z.string())]) });
export type NewChannel = z.infer<typeof NewChannel>;

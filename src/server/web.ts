// What a browser can reach. Whoever uses it is the boss, because only this computer can connect.
import { join } from "node:path";
import { serveStatic } from "@hono/node-server/serve-static";
import { Hono } from "hono";
import { csrf } from "hono/csrf";
import { HTTPException } from "hono/http-exception";
import { streamSSE } from "hono/streaming";
import { z } from "zod";
import { peopleIn, placeFrom, recipientsOf } from "../conversations.ts";
import { BOSS } from "../events.ts";
import { type PageUpdate, Refused } from "../state.ts";
import type { Office } from "./office.ts";

const OWN_NAMES = ["localhost", "127.0.0.1"];

const NewMessage = z.object({ conversation: z.string(), text: z.string().regex(/\S/), thread: z.int().optional() });
const NewChannel = z.object({ channel: z.string(), members: z.union([z.literal("everyone"), z.array(z.string())]) });
const PageOfConversation = z.object({ conversation: z.string(), limit: z.coerce.number().int().positive() });
const ThreadId = z.coerce.number().int();

export function webFor(office: Office) {
  const web = new Hono();

  // A website you visit can point its own address at this computer and read the office through your browser. Such
  // requests still carry the website's name, so they stop here. Login replaces this (TIN-10).
  web.use(async (c, next) => {
    if (!OWN_NAMES.includes(new URL(c.req.url).hostname)) return c.text("Open the office through localhost", 403);
    await next();
  });

  // A website can also send something here under this computer's own name, and would then be speaking as the boss.
  web.use(csrf());

  web.onError((error, c) => {
    if (error instanceof Refused) return c.text(error.message, 400);
    if (error instanceof z.ZodError || error instanceof SyntaxError) return c.text("The office can't read this request", 400);
    if (error instanceof HTTPException) return error.getResponse();
    console.error(error);
    return c.text("Something went wrong in the office", 500);
  });

  web.get("/updates", (c) =>
    streamSSE(c, async (stream) => {
      const send = (update: PageUpdate) => stream.writeSSE({ data: JSON.stringify(update) });
      // Nothing can happen between these two lines, so the page misses nothing and sees nothing twice.
      const stopListening = office.listen((event) => void send({ kind: "event", event }));
      void send({ kind: "now", state: office.now() });
      await new Promise<void>((resolve) => stream.onAbort(resolve));
      stopListening();
    }),
  );

  web.get("/messages", (c) => {
    const { conversation, limit } = PageOfConversation.parse(c.req.query());
    return c.json(office.conversation(conversation, limit));
  });

  web.get("/threads/:id", (c) => {
    const messages = office.thread(ThreadId.parse(c.req.param("id")));
    return messages.length ? c.json(messages) : c.text("There is no such thread", 404);
  });

  web.post("/messages", async (c) => {
    const { conversation: key, text, thread } = NewMessage.parse(await c.req.json());
    const { conversations, employees } = office.now();
    const conversation = conversations[key];
    const people = conversation ? peopleIn(conversation, Object.keys(employees)) : [];
    office.record({ kind: "message", from: BOSS, to: recipientsOf(text, placeFrom(key), people), text, thread });
    return c.body(null, 204);
  });

  web.post("/channels", async (c) => {
    office.record({ kind: "channel", by: BOSS, what: "created", ...NewChannel.parse(await c.req.json()) });
    return c.body(null, 204);
  });

  web.use(serveStatic({ root: join(import.meta.dirname, "../../dist") }));
  return web;
}

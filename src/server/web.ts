// What a browser can reach. It can only look: nothing here changes the office.
import { join } from "node:path";
import { serveStatic } from "@hono/node-server/serve-static";
import { Hono } from "hono";
import { streamSSE } from "hono/streaming";
import type { PageUpdate } from "../state.ts";
import type { Office } from "./office.ts";

const OWN_NAMES = ["localhost", "127.0.0.1"];

export function webFor(office: Office) {
  const web = new Hono();

  // A website you visit can point its own address at this computer and read the office through your browser. Such
  // requests still carry the website's name, so they stop here. Login replaces this (TIN-10).
  web.use(async (c, next) => {
    if (!OWN_NAMES.includes(new URL(c.req.url).hostname)) return c.text("Open the office through localhost", 403);
    await next();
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

  web.use(serveStatic({ root: join(import.meta.dirname, "../../dist") }));
  return web;
}

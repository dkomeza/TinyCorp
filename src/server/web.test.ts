import assert from "node:assert/strict";
import { afterEach, beforeEach, test } from "node:test";
import type { OfficeEvent } from "../events.ts";
import type { PageUpdate } from "../state.ts";
import { type Office, openOffice } from "./office.ts";
import { webFor } from "./web.ts";

let office: Office;

beforeEach(() => {
  office = openOffice(":memory:");
});

afterEach(() => office.close());

const message = (text: string): OfficeEvent => ({ kind: "message", from: "developer", to: { kind: "channel", channel: "general", mentions: [] }, text });

async function* updatesFrom(response: Response): AsyncGenerator<PageUpdate, void> {
  let received = "";
  for await (const chunk of response.body!.pipeThrough(new TextDecoderStream())) {
    received += chunk;
    const updates = received.split("\n\n");
    received = updates.pop()!;
    for (const update of updates) yield JSON.parse(update.replace("data: ", ""));
  }
}

test("a page first gets how everything is, then every change once and in order", async () => {
  office.record(message("before"));
  const updates = updatesFrom(await webFor(office).request("http://localhost/updates"));
  const texts = Array.from({ length: 50 }, (_, n) => `after ${n}`);
  for (const text of texts) office.record(message(text));

  const { value: first } = await updates.next();
  assert.ok(first?.kind === "now");
  assert.deepEqual(first.state.messages.map(({ text }) => text), ["before"]);

  for (const text of texts) {
    const { value: update } = await updates.next();
    assert.ok(update?.kind === "event" && update.event.kind === "message");
    assert.equal(update.event.text, text);
  }
  await updates.return(undefined);
});

test("another website's address can't be used to read the office", async () => {
  for (const path of ["/updates", "/"]) {
    const response = await webFor(office).request(`http://evil.example${path}`);
    assert.equal(response.status, 403);
  }
});

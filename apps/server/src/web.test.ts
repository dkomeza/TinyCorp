import assert from "node:assert/strict";
import { afterEach, beforeEach, test } from "node:test";
import type { ConversationPage, PageUpdate } from "@tinycorp/shared/api";
import type { OfficeEvent } from "@tinycorp/shared/events";
import { type Office, openOffice } from "./office.ts";
import { webFor } from "./web.ts";

let office: Office;

beforeEach(() => {
  office = openOffice(":memory:");
  for (const employee of ["pm", "developer"]) office.record({ kind: "status", employee, status: { kind: "noWork" } });
});

afterEach(() => office.close());

const message = (text: string): OfficeEvent => ({ kind: "message", from: "developer", to: { kind: "channel", channel: "general", mentions: [] }, text });

const post = (path: string, body: unknown) =>
  webFor(office).request(`http://localhost${path}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });

async function messagesIn(conversation: string) {
  const response = await webFor(office).request(`http://localhost/messages?${new URLSearchParams({ conversation, limit: "100" })}`);
  return ((await response.json()) as ConversationPage).messages;
}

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
  const before = office.record(message("before")).id;
  const updates = updatesFrom(await webFor(office).request("http://localhost/updates"));
  const texts = Array.from({ length: 50 }, (_, n) => `after ${n}`);
  for (const text of texts) office.record(message(text));

  const { value: first } = await updates.next();
  assert.ok(first?.kind === "now");
  assert.equal(first.state.conversations["#general"]?.lastMessage, before);

  for (const text of texts) {
    const { value: update } = await updates.next();
    const { value: signals } = await updates.next();
    assert.equal(signals?.kind, "signals");
    assert.ok(update?.kind === "event" && update.event.kind === "message");
    assert.equal(update.event.text, text);
  }
  await updates.return(undefined);
});

test("a page hears what you still have to read, and that you read it in another tab", async () => {
  const { id: upTo } = office.record(message("one"));
  const updates = updatesFrom(await webFor(office).request("http://localhost/updates"));
  const unread = async () => {
    const { value: update } = await updates.next();
    assert.ok(update && update.kind !== "event");
    return update.signals.unread;
  };
  assert.deepEqual(await unread(), { "#general": { messages: 1, threads: {} } });
  assert.equal((await post("/read", { conversation: "#general", upTo })).status, 204);
  assert.deepEqual(await unread(), {});
  await updates.return(undefined);
});

test("another website's address can't be used to read the office", async () => {
  for (const path of ["/updates", "/"]) {
    const response = await webFor(office).request(`http://evil.example${path}`);
    assert.equal(response.status, 403);
  }
});

test("the boss can hold every kind of conversation", async () => {
  assert.equal((await post("/channels", { channel: "login", members: ["developer"] })).status, 204);
  for (const conversation of ["#general", "#login", "boss,developer", "boss,developer,pm"]) {
    assert.equal((await post("/messages", { conversation, text: "question" })).status, 204);
    const [question] = await messagesIn(conversation);
    assert.equal(question?.from, "boss");
    assert.equal((await post("/messages", { conversation, text: "more", thread: question.id })).status, 204);
    const thread = await webFor(office).request(`http://localhost/threads/${question.id}`);
    assert.deepEqual(((await thread.json()) as { text: string }[]).map(({ text }) => text), ["question", "more"]);
  }
});

test("the boss can read a DM between employees but not write in it", async () => {
  office.record({ kind: "message", from: "pm", to: { kind: "people", people: ["pm", "developer"] }, text: "psst" });
  assert.deepEqual((await messagesIn("developer,pm")).map(({ text }) => text), ["psst"]);
  const response = await post("/messages", { conversation: "developer,pm", text: "I see you" });
  assert.equal(response.status, 400);
  assert.match(await response.text(), /boss isn't in/);
});

test("a mention counts only for someone in the channel", async () => {
  await post("/channels", { channel: "login", members: ["developer"] });
  await post("/messages", { conversation: "#login", text: "@Developer, @developer: ask @pm, @developer-two or me@developer.example" });
  await post("/messages", { conversation: "#login", text: "mail me@developer.example" });
  const mentions = (await messagesIn("#login")).map(({ to }) => to.kind === "channel" && to.mentions);
  assert.deepEqual(mentions, [["developer"], []]);
});

test("the boss can interrupt with a message", async () => {
  await post("/messages", { conversation: "boss,developer", text: "later" });
  await post("/messages", { conversation: "boss,developer", text: "stop", interrupts: true });
  assert.deepEqual((await messagesIn("boss,developer")).map(({ interrupts }) => interrupts), [undefined, true]);
});

test("an unreadable request is refused and leaves no trace", async () => {
  for (const body of [{}, { conversation: "#general", text: " \n" }, { conversation: "#general", text: 5 }, { conversation: "#nowhere", text: "hi" }]) {
    assert.equal((await post("/messages", body)).status, 400);
  }
  assert.deepEqual(await messagesIn("#general"), []);
});

test("another website can't speak as the boss through your browser", async () => {
  const response = await webFor(office).request("http://localhost/messages", {
    method: "POST",
    headers: { "Content-Type": "text/plain", Origin: "http://evil.example", "Sec-Fetch-Site": "cross-site" },
    body: JSON.stringify({ conversation: "#general", text: "Delete everything" }),
  });
  assert.equal(response.status, 403);
  assert.deepEqual(await messagesIn("#general"), []);
});

test("a question can be read by itself, to show who is waiting for what", async () => {
  const { id } = office.record(message("Which one?"));
  const response = await webFor(office).request(`http://localhost/messages/${id}`);
  assert.equal(((await response.json()) as { text: string }).text, "Which one?");
  assert.equal((await webFor(office).request("http://localhost/messages/1")).status, 404);
});

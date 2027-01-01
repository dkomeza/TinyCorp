import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, test } from "node:test";
import type { ChannelEvent, Message, OfficeEvent, Recipients } from "@tinycorp/shared/events";
import { needsYou, newlyWaiting } from "@tinycorp/shared/needs-you";
import { Refused } from "@tinycorp/shared/state";
import { type Office, openOffice } from "./office.ts";
import { scriptedDay } from "./scripted.ts";

let folder: string;
let office: Office;

beforeEach(() => {
  folder = mkdtempSync(join(tmpdir(), "office-test-"));
  office = openOffice(join(folder, "office.db"));
  for (const employee of ["pm", "developer", "designer"]) office.record({ kind: "status", employee, status: { kind: "noWork" } });
});

afterEach(() => {
  office.close();
  rmSync(folder, { recursive: true });
});

function restart() {
  office.close();
  office = openOffice(join(folder, "office.db"));
}

const people = (...people: string[]): Recipients => ({ kind: "people", people });
const channel = (channel: string, ...mentions: string[]): Recipients => ({ kind: "channel", channel, mentions });
const message = (text: string, more: Partial<Message> = {}): OfficeEvent => ({ kind: "message", from: "developer", to: people("developer", "boss"), text, ...more });
const newChannel = (name: string, members: ChannelEvent["members"], by = "pm"): OfficeEvent => ({ kind: "channel", channel: name, by, what: "created", members });
const textsIn = (conversation: string, limit = 100) => office.conversation(conversation, limit).messages.map(({ text }) => text);
const task = (what: "started" | "parked" | "sentToReview" | "cancelled"): OfficeEvent => ({ kind: "task", task: "T-1", by: "developer", what });
const created: OfficeEvent = { kind: "task", task: "T-1", by: "boss", what: "created", title: "Export" };

function playDay() {
  const day = scriptedDay("T-1", "T-2", "T-3");
  for (let next = day.next(); !next.done; next = day.next(office.record(next.value).id));
}

test("a whole day is the same after a restart", () => {
  playDay();
  const before = office.now();
  assert.equal(before.tasks["T-1"]?.stage, "merged");
  assert.equal(before.tasks["T-2"]?.stage, "cancelled");
  assert.equal(before.employees.developer?.kind, "failed");

  restart();
  assert.deepEqual(JSON.parse(JSON.stringify(office.now())), JSON.parse(JSON.stringify(before)));
});

test("a blocked task keeps its stage, and finishing it clears the block", () => {
  office.record(created);
  office.record(task("sentToReview"));
  office.record({ kind: "task", task: "T-1", by: "developer", what: "blocked", reason: "failed" });
  assert.deepEqual(office.now().tasks["T-1"], { title: "Export", stage: "review", parked: false, blocked: "failed" });

  office.record(task("cancelled"));
  assert.equal(office.now().tasks["T-1"]?.blocked, undefined);
});

test("starting a parked task picks it up again", () => {
  office.record(created);
  office.record(task("started"));
  office.record(task("parked"));
  assert.equal(office.now().tasks["T-1"]?.parked, true);
  office.record(task("started"));
  assert.equal(office.now().tasks["T-1"]?.parked, false);
});

test("an event that can't have happened is refused and leaves no trace", () => {
  const heard: number[] = [];
  office.listen(({ id }) => heard.push(id));
  assert.throws(() => office.record(task("started")), /no task T-1/);
  office.record(created);
  assert.throws(() => office.record(created), /already exists/);
  assert.equal(heard.length, 1);

  // Replaying would throw if a refused event had been kept.
  restart();
  assert.equal(office.now().tasks["T-1"]?.stage, "toDo");
});

test("everyone hears events in the order they happened, even when someone answers right away", () => {
  office.listen((event) => {
    if (event.kind === "message" && event.text === "question") office.record(message("answer"));
  });
  const heard: string[] = [];
  office.listen((event) => void (event.kind === "message" && heard.push(event.text)));
  office.record(message("question"));
  assert.deepEqual(heard, ["question", "answer"]);
});

test("a broken listener doesn't keep an event from the others", (t) => {
  const logged = t.mock.method(console, "error", () => {});
  office.listen(() => {
    throw new Error("broken");
  });
  let heard = 0;
  office.listen(() => void heard++);
  office.record(message("one"));
  office.record(message("two"));
  assert.equal(heard, 2);
  assert.equal(logged.mock.callCount(), 2);
});

test("the same people share one conversation, whatever order they are listed in", () => {
  office.record(message("one", { to: people("developer", "boss") }));
  office.record(message("two", { from: "boss", to: people("boss", "developer") }));
  office.record(message("three", { to: people("developer", "boss", "pm") }));
  office.record(message("four", { to: people("developer", "pm") }));
  assert.deepEqual(textsIn("boss,developer"), ["one", "two"]);
  assert.deepEqual(textsIn("boss,developer,pm"), ["three"]);
  assert.deepEqual(textsIn("developer,pm"), ["four"]);
});

test("a conversation shows its latest messages, oldest first, however busy the others are", () => {
  for (const text of ["one", "two", "three"]) office.record(message(text));
  for (let n = 0; n < 300; n++) office.record(message("noise", { to: channel("general") }));
  assert.deepEqual(textsIn("boss,developer", 2), ["two", "three"]);
  assert.equal(office.conversation("boss,developer", 2).hasOlder, true);
  assert.equal(office.conversation("boss,developer", 3).hasOlder, false);
});

test("replies stay in their thread, also after a restart", () => {
  const start = office.record(message("question", { to: channel("general") })).id;
  office.record(message("meanwhile", { to: channel("general") }));
  office.record(message("answer", { from: "pm", to: channel("general"), thread: start }));
  restart();
  office.record(message("thanks", { to: channel("general"), thread: start }));

  assert.deepEqual(office.conversation("#general", 10).messages.map(({ text, replies }) => [text, replies]), [["question", 2], ["meanwhile", 0]]);
  assert.deepEqual(office.thread(start).map(({ text }) => text), ["question", "answer", "thanks"]);
});

test("a reply has to belong to a thread in the same conversation", () => {
  const start = office.record(message("question")).id;
  const reply = office.record(message("answer", { thread: start })).id;
  const status = office.record({ kind: "status", employee: "pm", status: { kind: "working" } }).id;
  for (const thread of [reply, status, 9999]) assert.throws(() => office.record(message("lost", { thread })), Refused);
  assert.throws(() => office.record(message("lost", { to: channel("general"), thread: start })), Refused);
  assert.equal(office.thread(start).length, 2);
});

test("only the boss and a channel's members can write or be mentioned there", () => {
  office.record(newChannel("login", ["pm", "developer"]));
  office.record(message("hi", { to: channel("login", "pm", "boss") }));
  office.record(message("hello", { from: "boss", to: channel("login") }));
  assert.throws(() => office.record(message("hi", { from: "designer", to: channel("login") })), /designer isn't in/);
  assert.throws(() => office.record(message("hi", { to: channel("login", "designer") })), /designer isn't in/);
  assert.deepEqual(textsIn("#login"), ["hi", "hello"]);
});

test("a channel for everyone includes people who join later", () => {
  office.record(newChannel("website", "everyone", "boss"));
  assert.throws(() => office.record(message("hi", { from: "qa", to: channel("website") })), /qa isn't in/);
  office.record({ kind: "status", employee: "qa", status: { kind: "noWork" } });
  office.record(message("hi", { from: "qa", to: channel("website") }));
  assert.deepEqual(textsIn("#website"), ["hi"]);
});

test("a DM only goes between its own people, who all work here", () => {
  assert.throws(() => office.record(message("hi", { from: "boss", to: people("pm", "developer") })), /boss isn't in/);
  assert.throws(() => office.record(message("hi", { to: people("developer", "ghost") })), /Nobody here is called "ghost"/);
  assert.throws(() => office.record(message("hi", { to: people("developer", "developer") })), /at least two/);
  assert.throws(() => office.record(message("hi", { to: channel("nowhere") })), /no channel #nowhere/);
  assert.deepEqual(Object.keys(office.now().conversations), ["#general"]);
});

test("a channel needs a new, simple name and its creator in it", () => {
  for (const name of ["general", "Login", "log in", "#login", "a,b", ""]) assert.throws(() => office.record(newChannel(name, "everyone")), Refused);
  assert.throws(() => office.record(newChannel("login", ["developer"])), /pm has to be in/);
  assert.throws(() => office.record(newChannel("login", ["pm", "ghost"])), /ghost/);
  assert.throws(() => office.record(newChannel("login", ["boss"], "boss")), /at least one employee/);
});

test("an employee's name is one word, so it can't be taken for several people", () => {
  assert.throws(() => office.record({ kind: "status", employee: "pm,developer", status: { kind: "noWork" } }), Refused);
});

test("over a whole day, only questions, failures and finished work need the boss", () => {
  const asItHappened: string[] = [];
  let before = needsYou(office.now());
  office.listen(() => {
    const now = needsYou(office.now());
    asItHappened.push(...newlyWaiting(before, now).map((need) => `${need.kind} ${need.kind === "approval" ? need.task : need.employee}`));
    before = now;
  });
  playDay();
  const leftBehind = ["approval T-3", "failure developer", "question pm"];
  assert.deepEqual(asItHappened, ["question developer", "failure developer", "approval T-1", ...leftBehind]);
  assert.deepEqual(needsYou(office.now()).map(({ kind }) => kind), ["question", "failure", "approval"]);
});

test("whoever got in line first is in front", () => {
  for (const from of ["designer", "pm", "developer"]) {
    const question = office.record(message("Which one?", { from, to: people(from, "boss") })).id;
    office.record({ kind: "status", employee: from, status: { kind: "inLine", question } });
  }
  assert.deepEqual(needsYou(office.now()).map((need) => need.kind === "question" && need.employee), ["designer", "pm", "developer"]);
});

test("getting in line takes a question of your own that the boss can answer", () => {
  const getInLine = (question: number) => office.record({ kind: "status", employee: "developer", status: { kind: "inLine", question } });
  const notTheirs = office.record(message("Which one?", { from: "pm", to: people("pm", "boss") })).id;
  const notForTheBoss = office.record(message("Which one?", { to: people("developer", "pm") })).id;
  for (const question of [notTheirs, notForTheBoss, 1, 9999]) assert.throws(() => getInLine(question), /question they asked the boss/);
  assert.deepEqual(needsYou(office.now()), []);

  for (const to of [people("developer", "boss"), people("developer", "pm", "boss"), channel("general")]) {
    const question = office.record(message("Which one?", { to })).id;
    getInLine(question);
    assert.deepEqual(needsYou(office.now()), [{ id: `question ${question}`, kind: "question", employee: "developer", question }]);
  }
});

import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, test } from "node:test";
import { setImmediate as settle, setTimeout as sleep } from "node:timers/promises";
import type { Message, OfficeEvent, Recipients, Status } from "@tinycorp/shared/events";
import { Refused } from "@tinycorp/shared/state";
import { catchUp, catchUpOnThread } from "./catch-up.ts";
import { type Office, openOffice } from "./office.ts";
import { answerTheBoss } from "./scripted.ts";
import { wakeEmployees } from "./waking.ts";

let folder: string;
let office: Office;
/** Who woke up for what, in order. */
let woken: { employee: string; heard: string[]; finish: () => void; fail: () => void }[];

beforeEach(() => {
  folder = mkdtempSync(join(tmpdir(), "office-test-"));
  office = openOffice(join(folder, "office.db"));
  woken = [];
  for (const employee of ["pm", "developer", "designer", "qa"]) become(employee, { kind: "noWork" });
  office.record({ kind: "channel", channel: "website", by: "boss", what: "created", members: "everyone" });
  office.record({ kind: "channel", channel: "login", by: "pm", what: "created", members: ["pm", "developer", "designer"] });
  office.record({ kind: "task", task: "T-1", by: "boss", what: "created", title: "Export" });
});

afterEach(() => {
  office.close();
  rmSync(folder, { recursive: true });
});

/** Employees who keep reading until the test says they are done. */
function openTheDoors(pm?: string) {
  wakeEmployees(
    office,
    (employee, events) =>
      new Promise((finish, fail) => woken.push({ employee, heard: events.map((event) => (event.kind === "message" ? event.text : event.task)), finish, fail })),
    pm,
  );
}

/** Who is awake, each with what they heard. */
const heard = () => woken.map(({ employee, heard }) => `${employee}: ${heard.join(", ")}`);

async function finish(index: number) {
  woken[index]!.finish();
  await settle();
}

const become = (employee: string, status: Status) => office.record({ kind: "status", employee, status });
const people = (...people: string[]): Recipients => ({ kind: "people", people });
const channel = (channel: string, ...mentions: string[]): Recipients => ({ kind: "channel", channel, mentions });
const message = (text: string, more: Partial<Message> = {}): OfficeEvent => ({ kind: "message", from: "boss", to: people("developer", "boss"), text, ...more });
const assign = (to: string, by = "pm"): OfficeEvent => ({ kind: "task", task: "T-1", by, what: "assigned", to });

const cases: [what: string, event: OfficeEvent, awake: string[]][] = [
  ['"general" without a mention', message("hi", { to: channel("general") }), ["pm"]],
  ["a project channel without a mention", message("hi", { to: channel("website") }), ["pm"]],
  ["a smaller channel without a mention", message("hi", { to: channel("login") }), ["pm", "developer", "designer"]],
  ["a smaller channel, from an employee in it", message("hi", { from: "designer", to: channel("login") }), ["pm", "developer"]],
  ["a group chat without a mention", message("hi", { to: people("boss", "developer", "designer") }), ["designer", "developer"]],
  ["a group chat, from an employee in it", message("hi", { from: "designer", to: people("boss", "developer", "designer") }), ["developer"]],
  ["a DM from the boss", message("hi"), ["developer"]],
  ["a DM to the boss", message("hi", { from: "developer" }), []],
  ["a DM between employees", message("hi", { from: "developer", to: people("developer", "qa") }), ["qa"]],
  ["a DM that mentions its own sender", message("@boss here"), ["developer"]],
  ['a mention in "general"', message("@qa hi", { to: channel("general", "qa") }), ["qa"]],
  ["a mention in a smaller channel", message("@designer hi", { to: channel("login", "designer") }), ["designer"]],
  ["a mention in a group chat", message("@Designer hi", { to: people("boss", "developer", "designer") }), ["designer"]],
  ["a mention of the boss", message("@boss hi", { from: "qa", to: channel("general", "boss") }), []],
  ["the PM writing to everyone", message("hi", { from: "pm", to: channel("general") }), []],
  ["a handoff", assign("developer"), ["developer"]],
  ["taking a task yourself", assign("developer", "developer"), []],
  ["a handoff to someone who doesn't work here", assign("ghost"), []],
  ["a task that only changes stage", { kind: "task", task: "T-1", by: "boss", what: "started" }, []],
];

for (const [what, event, awake] of cases) {
  test(`who wakes up: ${what}`, () => {
    openTheDoors("pm");
    office.record(event);
    assert.deepEqual(woken.map(({ employee }) => employee), awake);
  });
}

test("until the PM joins, nobody wakes for a message to everyone, but mentions still work", () => {
  openTheDoors();
  office.record(message("hi", { to: channel("general") }));
  office.record(message("hi", { to: channel("website") }));
  assert.deepEqual(heard(), []);
  office.record(message("hi @developer", { to: channel("general", "developer") }));
  assert.deepEqual(heard(), ["developer: hi @developer"]);
});

test("a reply wakes whoever wrote in the thread, also when it mentions someone else", () => {
  const start = office.record(message("plan", { from: "developer", to: channel("general") })).id;
  office.record(message("idea", { from: "designer", to: channel("general"), thread: start }));
  openTheDoors();
  office.record(message("nice", { to: channel("general"), thread: start }));
  assert.deepEqual(heard(), ["developer: nice", "designer: nice"]);

  woken = [];
  office.record(message("@qa look", { from: "pm", to: channel("general", "qa"), thread: start }));
  assert.deepEqual(heard(), ["qa: @qa look"], "the others are still reading");
  assert.deepEqual(["developer", "designer"].map((name) => office.waitingFor(name).length), [2, 2]);
});

const replies: [where: string, to: Recipients, awake: string[]][] = [
  ['"general", without the PM', channel("general"), ["developer"]],
  ["a project channel", channel("website"), ["developer", "pm"]],
  ["a smaller channel", channel("login"), ["developer", "pm", "designer"]],
  ["a group chat", people("boss", "developer", "qa"), ["developer", "qa"]],
];

for (const [where, to, awake] of replies) {
  test(`who wakes up for a reply that mentions nobody: ${where}`, () => {
    const start = office.record(message("plan", { from: "developer", to })).id;
    openTheDoors("pm");
    office.record(message("nice", { to, thread: start }));
    assert.deepEqual(woken.map(({ employee }) => employee), awake);
  });
}

test('the PM does wake for a reply in "general" once they wrote in that thread', () => {
  const start = office.record(message("plan", { from: "developer", to: channel("general") })).id;
  office.record(message("sure", { from: "pm", to: channel("general"), thread: start }));
  openTheDoors("pm");
  office.record(message("nice", { to: channel("general"), thread: start }));
  assert.deepEqual(heard(), ["developer: nice", "pm: nice"]);
});

test("messages that arrive while someone is working reach them afterwards, in order", async () => {
  openTheDoors();
  become("developer", { kind: "working" });
  office.record(message("one"));
  office.record(assign("developer"));
  office.record(message("two", { to: channel("general", "developer") }));
  office.record(message("for the designer", { to: people("boss", "designer") }));
  assert.deepEqual(heard(), ["designer: for the designer"]);

  become("developer", { kind: "noWork" });
  assert.deepEqual(heard(), ["designer: for the designer", "developer: one, T-1, two"]);
  await finish(1);
  become("developer", { kind: "onBreak" });
  assert.equal(woken.length, 2, "nobody hears the same thing twice");
});

test("messages that arrive while someone is still reading reach them afterwards", async () => {
  openTheDoors();
  office.record(message("one"));
  office.record(message("two"));
  office.record(message("three"));
  become("developer", { kind: "onBreak" });
  assert.deepEqual(heard(), ["developer: one"]);
  await finish(0);
  assert.deepEqual(heard(), ["developer: one", "developer: two, three"]);
  await finish(1);
  assert.equal(woken.length, 2);
});

test("who is busy", () => {
  openTheDoors();
  const reached = (status: Status, from = "boss") => {
    woken = [];
    // A new person each time, so nobody is still reading.
    const name = `someone-${Object.keys(office.now().employees).length}`;
    become(name, status);
    office.record(message("hi", { from, to: people(from, name) }));
    return woken.length === 1;
  };
  for (const kind of ["noWork", "onBreak"] as const) assert.equal(reached({ kind }), true, kind);
  assert.equal(reached({ kind: "failed", why: "No disk space" }), true);
  assert.equal(reached({ kind: "working" }), false);
  assert.equal(reached({ kind: "usageLimit", resetsAt: "2027-01-01T12:00:00Z" }), false);
  assert.equal(reached({ kind: "talking", with: ["pm"] }), false);
  assert.equal(reached({ kind: "talking", with: ["pm"] }, "pm"), true);
});

test("someone in line still hears colleagues", () => {
  openTheDoors();
  const question = office.record(message("Which one?", { from: "developer" })).id;
  become("developer", { kind: "inLine", question });
  office.record(message("quick one", { from: "qa", to: people("qa", "developer") }));
  assert.deepEqual(heard(), ["developer: quick one"]);
});

test("the boss can interrupt someone who is busy, and what was waiting comes along", async () => {
  openTheDoors();
  become("developer", { kind: "working" });
  office.record(message("one", { from: "qa", to: people("qa", "developer") }));
  office.record(message("stop", { interrupts: true }));
  assert.deepEqual(heard(), ["developer: one, stop"]);
  office.record(message("wait, not that", { interrupts: true }));
  assert.deepEqual(heard(), ["developer: one, stop", "developer: wait, not that"]);

  // Only finishing both makes them free again.
  become("developer", { kind: "noWork" });
  office.record(message("later"));
  await finish(0);
  assert.equal(woken.length, 2);
  await finish(1);
  assert.deepEqual(heard().slice(2), ["developer: later"]);
});

test("an interruption only reaches whoever the message is for", () => {
  openTheDoors("pm");
  for (const name of ["pm", "developer", "designer"]) become(name, { kind: "working" });
  office.record(message("stop", { to: channel("login", "designer"), interrupts: true }));
  assert.deepEqual(heard(), ["designer: stop"]);
});

test("employees can't interrupt each other", () => {
  assert.throws(() => office.record(message("stop", { from: "pm", to: people("pm", "developer"), interrupts: true })), Refused);
});

test("what someone hasn't finished reading survives a restart", async () => {
  openTheDoors();
  office.record(message("finished"));
  await finish(0);
  office.record(message("halfway"));
  become("designer", { kind: "working" });
  office.record(message("waiting", { to: people("boss", "designer") }));

  office.close();
  office = openOffice(join(folder, "office.db"));
  woken = [];
  openTheDoors();
  assert.deepEqual(heard(), ["developer: halfway"]);
  become("designer", { kind: "noWork" });
  assert.deepEqual(heard(), ["developer: halfway", "designer: waiting"]);
});

test("what someone failed to read is tried again with the next thing, not right away", async (t) => {
  t.mock.method(console, "error", () => {});
  openTheDoors();
  office.record(message("one"));
  woken[0]!.fail();
  await settle();
  assert.equal(woken.length, 1);
  office.record(message("two"));
  assert.deepEqual(heard(), ["developer: one", "developer: one, two"]);
});

test("employees can catch up on conversations they are in, and no others", () => {
  const start = office.record(message("plan", { to: channel("login") })).id;
  office.record(message("nice", { from: "pm", to: channel("login"), thread: start }));
  const dm = office.record(message("secret")).id;

  assert.deepEqual(catchUp(office, "designer", "#login", 10).messages.map(({ text }) => text), ["plan"]);
  assert.deepEqual(catchUpOnThread(office, "designer", start).map(({ text }) => text), ["plan", "nice"]);
  assert.deepEqual(catchUp(office, "qa", "#general", 10).messages, []);
  for (const key of ["#login", "boss,developer", "#nowhere"]) assert.throws(() => catchUp(office, "qa", key, 10), Refused);
  for (const id of [start, dm, 9999]) assert.throws(() => catchUpOnThread(office, "qa", id), Refused);
});

test("scripted employees answer the boss when they are free, and leave each other in peace", async () => {
  const said: string[] = [];
  office.listen((event) => void (event.kind === "message" && event.from !== "boss" && said.push(`${event.from} in ${event.to.kind === "channel" ? event.to.channel : event.to.people}`)));
  answerTheBoss(office, 1);
  become("developer", { kind: "working" });
  office.record(message("hi"));
  office.record(message("hi", { to: channel("general") }));
  office.record(message("hi", { from: "designer", to: people("designer", "qa") }));
  await sleep(50);
  assert.deepEqual(said, ["designer in designer,qa", "pm in general"]);

  become("developer", { kind: "noWork" });
  await sleep(50);
  assert.deepEqual(said.slice(2), ["developer in developer,boss"]);
});

test("only an answer from after the question gets a scripted employee out of the line", async () => {
  answerTheBoss(office, 1);
  become("developer", { kind: "working" });
  office.record(message("before"));
  const question = office.record(message("Which one?", { from: "developer" })).id;
  become("developer", { kind: "inLine", question });
  await sleep(50);
  assert.equal(office.now().employees.developer?.kind, "inLine");

  const statuses: string[] = [];
  office.listen((event) => void (event.kind === "status" && statuses.push(event.status.kind)));
  office.record(message("This one."));
  await sleep(100);
  assert.deepEqual(statuses, ["working", "noWork"]);
});

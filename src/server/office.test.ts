import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, test } from "node:test";
import type { OfficeEvent } from "../events.ts";
import { RECENT_MESSAGES } from "../state.ts";
import { type Office, openOffice } from "./office.ts";
import { scriptedDay } from "./scripted.ts";

let folder: string;
let office: Office;

beforeEach(() => {
  folder = mkdtempSync(join(tmpdir(), "office-test-"));
  office = openOffice(join(folder, "office.db"));
});

afterEach(() => {
  office.close();
  rmSync(folder, { recursive: true });
});

function restart() {
  office.close();
  office = openOffice(join(folder, "office.db"));
}

const message = (text: string): OfficeEvent => ({ kind: "message", from: "developer", to: { kind: "people", people: ["developer", "boss"] }, text });
const task = (what: "started" | "parked" | "sentToReview" | "cancelled"): OfficeEvent => ({ kind: "task", task: "T-1", by: "developer", what });
const created: OfficeEvent = { kind: "task", task: "T-1", by: "boss", what: "created", title: "Export" };

test("a whole day is the same after a restart", () => {
  for (const event of scriptedDay("T-1", "T-2")) office.record(event);
  const before = office.now();
  assert.equal(before.tasks["T-1"]?.stage, "merged");
  assert.equal(before.tasks["T-2"]?.stage, "cancelled");
  assert.equal(before.employees.developer?.kind, "usageLimit");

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

test("only recent messages are at hand, oldest first", () => {
  for (let n = 1; n <= RECENT_MESSAGES + 1; n++) office.record(message(`${n}`));
  const texts = office.now().messages.map(({ text }) => text);
  assert.equal(texts.length, RECENT_MESSAGES);
  assert.equal(texts[0], "2");
  assert.equal(texts.at(-1), `${RECENT_MESSAGES + 1}`);
});

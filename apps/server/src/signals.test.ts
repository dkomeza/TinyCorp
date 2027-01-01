import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, test } from "node:test";
import type { Message, Recipients, Status } from "@tinycorp/shared/events";
import Database from "better-sqlite3";
import { type Office, openOffice } from "./office.ts";

const GENERAL: Recipients = { kind: "channel", channel: "general", mentions: [] };
const DM: Recipients = { kind: "people", people: ["developer", "boss"] };

let folder: string;
let file: string;
let office: Office;

beforeEach(() => {
  folder = mkdtempSync(join(tmpdir(), "signals-test-"));
  file = join(folder, "office.db");
  office = openOffice(file);
  for (const employee of ["pm", "developer"]) setStatus(employee, { kind: "working" });
});

afterEach(() => {
  office.close();
  rmSync(folder, { recursive: true });
});

function restart() {
  office.close();
  office = openOffice(file);
}

const write = (to: Recipients, more: Partial<Message> = {}) => office.record({ kind: "message", from: "developer", to, text: "hi", ...more }).id;
const setStatus = (employee: string, status: Status) => office.record({ kind: "status", employee, status });
const unread = () => office.signals().unread;
const replying = () => office.signals().replying;
const waiting = () => office.signals().waiting;

test("only what others wrote to you is unread, for each conversation by itself and also after a restart", () => {
  write(GENERAL);
  write(GENERAL, { from: "pm" });
  write(DM);
  write({ kind: "people", people: ["pm", "developer"] });
  write({ kind: "people", people: ["pm", "developer", "boss"] });
  write({ kind: "people", people: ["pm", "boss"] }, { from: "boss" });
  restart();
  assert.deepEqual(unread(), {
    "#general": { messages: 2, threads: {} },
    "boss,developer": { messages: 1, threads: {} },
    "boss,developer,pm": { messages: 1, threads: {} },
  });
});

test("reading one conversation leaves the others unread, also after a restart", () => {
  write(DM);
  const upTo = write(GENERAL);
  office.haveRead({ conversation: "#general", upTo });
  restart();
  assert.deepEqual(unread(), { "boss,developer": { messages: 1, threads: {} } });
});

test("what arrives while you are reading stays unread", () => {
  const upTo = write(GENERAL);
  write(GENERAL);
  office.haveRead({ conversation: "#general", upTo });
  assert.deepEqual(unread(), { "#general": { messages: 1, threads: {} } });
});

test("replies stay unread until you open their own thread", () => {
  const [one, two] = [write(GENERAL), write(GENERAL)];
  write(GENERAL, { thread: one });
  const reply = write(GENERAL, { thread: two });
  office.haveRead({ conversation: "#general", upTo: reply });
  assert.deepEqual(unread(), { "#general": { messages: 0, threads: { [one]: 1, [two]: 1 } } });

  office.haveRead({ conversation: "#general", thread: one, upTo: reply });
  assert.deepEqual(unread(), { "#general": { messages: 0, threads: { [two]: 1 } } });
});

test("history from before the office kept track counts as read", () => {
  write(GENERAL);
  office.close();
  const db = new Database(file);
  db.exec("DROP TABLE unread");
  db.close();
  office = openOffice(file);
  assert.deepEqual(unread(), {});
});

test("a refused message isn't unread", () => {
  assert.throws(() => write(GENERAL, { from: "ghost" }));
  assert.deepEqual(unread(), {});
});

test("someone is replying until they send it in that place", () => {
  const thread = write(GENERAL);
  office.setReplying("developer", { conversation: "#general", thread });
  office.setReplying("pm", { conversation: "boss,pm" });
  write(DM);
  write(GENERAL);
  write(GENERAL, { from: "pm", thread });
  assert.deepEqual(replying(), { developer: { conversation: "#general", thread }, pm: { conversation: "boss,pm" } });

  write(GENERAL, { thread });
  assert.deepEqual(replying(), { pm: { conversation: "boss,pm" } });
  office.setReplying("pm", undefined);
  assert.deepEqual(replying(), {});
});

test("nobody keeps replying after they fail, stop working or the office restarts", () => {
  const where = { conversation: "#general" };
  for (const status of [{ kind: "failed", why: "No disk space" }, { kind: "usageLimit", resetsAt: "2027-01-01" }, { kind: "onBreak" }] satisfies Status[]) {
    office.setReplying("developer", where);
    setStatus("pm", status);
    setStatus("developer", { kind: "working" });
    assert.deepEqual(replying(), { developer: where });
    setStatus("developer", status);
    assert.deepEqual(replying(), {});
  }
  office.setReplying("developer", where);
  restart();
  assert.deepEqual(replying(), {});
});

test("whoever waits for you shows in the conversation where they asked, until they carry on", () => {
  const thread = write(GENERAL);
  setStatus("developer", { kind: "inLine", question: write(GENERAL, { thread }) });
  setStatus("pm", { kind: "inLine", question: write({ kind: "people", people: ["pm", "boss"] }, { from: "pm" }) });
  write(DM);
  restart();
  assert.deepEqual(waiting(), { developer: { conversation: "#general", thread }, pm: { conversation: "boss,pm", thread: undefined } });

  setStatus("developer", { kind: "working" });
  assert.deepEqual(Object.keys(waiting()), ["pm"]);
});

test("an old question without its message doesn't break the rest", () => {
  office.close();
  const db = new Database(file);
  db.prepare("INSERT INTO events (at, event) VALUES (?, ?)").run("2026-01-01T00:00:00.000Z", JSON.stringify({ kind: "status", employee: "pm", status: { kind: "inLine" } }));
  db.close();
  office = openOffice(file);
  assert.deepEqual(waiting(), {});
});

test("every change to what is unread or who is replying is passed on", () => {
  const heard: string[] = [];
  const stop = office.listenToSignals(({ unread, replying }) => heard.push(`${Object.keys(unread)} ${Object.keys(replying)}`));
  office.setReplying("developer", { conversation: "#general" });
  const upTo = write(GENERAL);
  office.haveRead({ conversation: "#general", upTo });
  stop();
  write(GENERAL);
  assert.deepEqual(heard, [" developer", "#general ", " "]);
});

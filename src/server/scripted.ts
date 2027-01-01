// Scripted employees: a made-up day that stands in for real ones, so the page can be built and tested without them.
import { BOSS, type OfficeEvent } from "../events.ts";
import type { Office } from "./office.ts";

const PM = "pm";
const DEVELOPER = "developer";

/** `exportTask` and `loginTask` must be new to the office. */
export function scriptedDay(exportTask: string, loginTask: string): OfficeEvent[] {
  return [
    { kind: "status", employee: PM, status: { kind: "working" } },
    { kind: "status", employee: DEVELOPER, status: { kind: "noWork" } },
    { kind: "message", from: BOSS, to: { kind: "channel", channel: "general", mentions: [] }, text: "Morning! Can we get CSV export done today?" },
    { kind: "task", task: exportTask, by: PM, what: "created", title: "Export the task list as CSV" },
    { kind: "task", task: exportTask, by: PM, what: "assigned", to: DEVELOPER },
    { kind: "message", from: PM, to: { kind: "channel", channel: "general", mentions: [DEVELOPER] }, text: "@developer this one is yours.", task: exportTask },
    { kind: "task", task: exportTask, by: DEVELOPER, what: "started" },
    { kind: "status", employee: DEVELOPER, status: { kind: "working" } },

    { kind: "status", employee: DEVELOPER, status: { kind: "talking", with: [PM] } },
    { kind: "status", employee: PM, status: { kind: "talking", with: [DEVELOPER] } },
    { kind: "message", from: DEVELOPER, to: { kind: "people", people: [DEVELOPER, PM] }, text: "Should finished tasks be in the file too?", task: exportTask },
    { kind: "message", from: PM, to: { kind: "people", people: [DEVELOPER, PM] }, text: "Not sure. Ask the boss, it changes what they see." },
    { kind: "status", employee: PM, status: { kind: "onBreak" } },
    { kind: "task", task: exportTask, by: DEVELOPER, what: "blocked", reason: "needsAnswer" },
    { kind: "status", employee: DEVELOPER, status: { kind: "inLine" } },
    { kind: "message", from: DEVELOPER, to: { kind: "people", people: [DEVELOPER, BOSS] }, text: "Should the export include finished tasks?", task: exportTask },
    { kind: "message", from: BOSS, to: { kind: "people", people: [DEVELOPER, BOSS] }, text: "Yes, all of them.", task: exportTask },
    { kind: "task", task: exportTask, by: DEVELOPER, what: "unblocked" },
    { kind: "status", employee: DEVELOPER, status: { kind: "working" } },

    { kind: "task", task: loginTask, by: BOSS, what: "created", title: "The login page is broken" },
    { kind: "task", task: loginTask, by: BOSS, what: "assigned", to: DEVELOPER },
    { kind: "task", task: exportTask, by: DEVELOPER, what: "parked" },
    { kind: "task", task: loginTask, by: DEVELOPER, what: "started" },
    { kind: "task", task: loginTask, by: DEVELOPER, what: "blocked", reason: "failed" },
    { kind: "status", employee: DEVELOPER, status: { kind: "failed", why: "The laptop ran out of disk space" } },
    { kind: "message", from: BOSS, to: { kind: "people", people: [BOSS, PM, DEVELOPER] }, text: "Login works again, I fixed it myself." },
    { kind: "task", task: loginTask, by: BOSS, what: "cancelled" },

    { kind: "task", task: exportTask, by: DEVELOPER, what: "started" },
    { kind: "status", employee: DEVELOPER, status: { kind: "working" } },
    { kind: "task", task: exportTask, by: DEVELOPER, what: "sentToReview" },
    { kind: "task", task: exportTask, by: BOSS, what: "sentBack" },
    { kind: "task", task: exportTask, by: DEVELOPER, what: "sentToReview" },
    { kind: "task", task: exportTask, by: DEVELOPER, what: "putOnDesk" },
    { kind: "task", task: exportTask, by: BOSS, what: "merged" },
    { kind: "status", employee: DEVELOPER, status: { kind: "usageLimit", resetsAt: new Date(Date.now() + 3 * 60 * 60 * 1000).toISOString() } },
  ];
}

/** Plays one day, an event at a time. */
export function playScriptedDay(office: Office, msBetweenEvents: number): void {
  const tasksSoFar = Object.keys(office.now().tasks).length;
  const events = scriptedDay(`DEMO-${tasksSoFar + 1}`, `DEMO-${tasksSoFar + 2}`);
  const timer = setInterval(() => {
    const event = events.shift();
    if (event) office.record(event);
    else clearInterval(timer);
  }, msBetweenEvents);
}

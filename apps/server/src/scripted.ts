// Scripted employees: a made-up day that stands in for real ones, so the page can be built and tested without them.
import { setTimeout as sleep } from "node:timers/promises";
import { keyOf } from "@tinycorp/shared/conversations";
import { BOSS, type OfficeEvent, type Recipients, type Status } from "@tinycorp/shared/events";
import type { Office } from "./office.ts";
import { type Wake, wakeEmployees } from "./waking.ts";

const PM = "pm";
const DEVELOPER = "developer";
const GENERAL: Recipients = { kind: "channel", channel: "general", mentions: [] };

/** The tasks must be new to the office. Each event has to be answered with its id, because replies need it. */
export function* scriptedDay(exportTask: string, loginTask: string, themeTask: string): Generator<OfficeEvent, void, number> {
  const loginChannel = loginTask.toLowerCase();
  yield* [
    { kind: "status", employee: PM, status: { kind: "working" } },
    { kind: "status", employee: DEVELOPER, status: { kind: "noWork" } },
    { kind: "message", from: BOSS, to: GENERAL, text: "Morning! Can we get CSV export done today?" },
    { kind: "task", task: exportTask, by: PM, what: "created", title: "Export the task list as CSV" },
    { kind: "task", task: exportTask, by: PM, what: "assigned", to: DEVELOPER },
    { kind: "message", from: PM, to: { kind: "channel", channel: "general", mentions: [DEVELOPER] }, text: "@developer this one is yours.", task: exportTask },
  ] satisfies OfficeEvent[];

  const plan = yield { kind: "message", from: DEVELOPER, to: GENERAL, text: "Here is how I'd build the export.", task: exportTask };
  yield* [
    { kind: "message", from: PM, to: GENERAL, text: "Keep it to one button, please.", thread: plan },
    { kind: "message", from: DEVELOPER, to: GENERAL, text: "One button it is.", thread: plan },
    { kind: "task", task: exportTask, by: DEVELOPER, what: "started" },
    { kind: "status", employee: DEVELOPER, status: { kind: "working" } },

    { kind: "status", employee: DEVELOPER, status: { kind: "talking", with: [PM] } },
    { kind: "status", employee: PM, status: { kind: "talking", with: [DEVELOPER] } },
    { kind: "message", from: DEVELOPER, to: { kind: "people", people: [DEVELOPER, PM] }, text: "Should finished tasks be in the file too?", task: exportTask },
    { kind: "message", from: PM, to: { kind: "people", people: [DEVELOPER, PM] }, text: "Not sure. Ask the boss, it changes what they see." },
    { kind: "status", employee: PM, status: { kind: "onBreak" } },
    { kind: "task", task: exportTask, by: DEVELOPER, what: "blocked", reason: "needsAnswer" },
  ] satisfies OfficeEvent[];

  const exportQuestion = yield { kind: "message", from: DEVELOPER, to: { kind: "people", people: [DEVELOPER, BOSS] }, text: "Should the export include finished tasks?", task: exportTask };
  yield* [
    { kind: "status", employee: DEVELOPER, status: { kind: "inLine", question: exportQuestion } },
    { kind: "message", from: BOSS, to: { kind: "people", people: [DEVELOPER, BOSS] }, text: "Yes, all of them.", task: exportTask },
    { kind: "task", task: exportTask, by: DEVELOPER, what: "unblocked" },
    { kind: "status", employee: DEVELOPER, status: { kind: "working" } },

    { kind: "task", task: loginTask, by: BOSS, what: "created", title: "The login page is broken" },
    { kind: "task", task: loginTask, by: BOSS, what: "assigned", to: DEVELOPER },
    { kind: "channel", channel: loginChannel, by: PM, what: "created", members: [PM, DEVELOPER] },
    { kind: "message", from: PM, to: { kind: "channel", channel: loginChannel, mentions: [DEVELOPER] }, text: "@developer let's sort out the login page in here.", task: loginTask },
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
    { kind: "status", employee: PM, status: { kind: "usageLimit", resetsAt: new Date(Date.now() + 3 * 60 * 60 * 1000).toISOString() } },

    // From here on, one of each thing that needs the boss stays behind for whoever is watching.
    { kind: "task", task: themeTask, by: BOSS, what: "created", title: "Add a dark theme" },
    { kind: "task", task: themeTask, by: BOSS, what: "assigned", to: DEVELOPER },
    { kind: "task", task: themeTask, by: DEVELOPER, what: "started" },
    { kind: "task", task: themeTask, by: DEVELOPER, what: "putOnDesk" },
    { kind: "status", employee: DEVELOPER, status: { kind: "failed", why: "My login has expired, so you need to sign in again" } },
    { kind: "status", employee: PM, status: { kind: "working" } },
  ] satisfies OfficeEvent[];

  const newsQuestion = yield { kind: "message", from: PM, to: { kind: "people", people: [PM, BOSS] }, text: "Should we tell our users about the export today, or wait for the dark theme?" };
  yield { kind: "status", employee: PM, status: { kind: "inLine", question: newsQuestion } };
}

/** Plays one day, an event at a time. */
export function playScriptedDay(office: Office, msBetweenEvents: number): void {
  const tasksSoFar = Object.keys(office.now().tasks).length;
  const day = scriptedDay(`DEMO-${tasksSoFar + 1}`, `DEMO-${tasksSoFar + 2}`, `DEMO-${tasksSoFar + 3}`);
  let next = day.next();
  const timer = setInterval(() => {
    if (next.done) clearInterval(timer);
    else next = day.next(office.record(next.value).id);
    // Whoever speaks next spends the time until then writing it.
    if (!next.done && next.value.kind === "message" && next.value.from !== BOSS) {
      const { from, to, thread } = next.value;
      office.setReplying(from, { conversation: keyOf(to), thread });
    }
  }, msBetweenEvents);
}

/** Has made-up employees answer the boss where they were asked, and carry on for a while if they were waiting for that. */
export function answerTheBoss(office: Office, msToAnswer: number): void {
  // Since when each employee has their status, as the id of that event. A message from before it may have waited until
  // now, so it can't be what gets them out of the line.
  const statusSince = new Map<string, number>();
  office.listen((event) => void (event.kind === "status" && statusSince.set(event.employee, event.id)));

  const answer: Wake = async (employee, events) => {
    // They only read what colleagues write. Two of them answering each other would never stop.
    const fromTheBoss = events.filter((event) => event.kind === "message").filter(({ from }) => from === BOSS);
    if (fromTheBoss.length === 0) return;
    for (const { to, thread } of fromTheBoss) {
      office.setReplying(employee, { conversation: keyOf(to), thread });
      await sleep(msToAnswer);
      office.record({ kind: "message", from: employee, to: to.kind === "people" ? to : { ...to, mentions: [] }, text: "Got it, thanks!", thread });
    }
    const status = office.now().employees[employee]?.kind;
    const heardSince = fromTheBoss.some(({ id }) => id > (statusSince.get(employee) ?? 0));
    if ((status === "inLine" || status === "failed") && heardSince) carryOn(employee);
  };

  function carryOn(employee: string) {
    const working: Status = { kind: "working" };
    office.record({ kind: "status", employee, status: working });
    setTimeout(() => {
      // By now the scripted day may have given them something else to do.
      if (office.now().employees[employee] === working) office.record({ kind: "status", employee, status: { kind: "noWork" } });
    }, msToAnswer * 10);
  }

  wakeEmployees(office, answer, PM);
}

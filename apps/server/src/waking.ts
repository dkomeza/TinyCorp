// Who a message is for, and when they get to read it. Reading uses up the AI plan, so nobody wakes up for nothing.
import { type Conversation, keyOf, mentionsIn } from "@tinycorp/shared/conversations";
import type { Handoff, Message, Recorded, Status } from "@tinycorp/shared/events";
import type { Office } from "./office.ts";

type ForSomeone = Recorded<Message | Handoff>;

/**
 * Has an employee read what came in for them, oldest first. They are busy until the promise resolves. It is only called
 * again before that when the boss interrupts them. What they were reading when it rejects, or when the office closes, is
 * kept for another time, so they can get the same thing twice.
 */
export type Wake = (employee: string, events: ForSomeone[]) => Promise<void>;

/** Wakes employees from here on, and first for what was still waiting for them. Without a `pm`, nobody has joined as PM yet. */
export function wakeEmployees(office: Office, wake: Wake, pm?: string): void {
  /** The ids of what each employee is reading now. */
  const reading = new Map<string, Set<number>>();

  function whatToReadNow(employee: string): ForSomeone[] {
    const now = reading.get(employee);
    const waiting = office.waitingFor(employee).filter(({ id }) => !now?.has(id));
    // Everything else that is waiting comes along, because they have to stop what they're doing anyway.
    if (waiting.some((event) => event.kind === "message" && event.interrupts)) return waiting;
    if (now?.size) return [];
    const status = office.now().employees[employee]!;
    return waiting.filter((event) => !isBusy(status, senderOf(event)));
  }

  async function wakeIfNeeded(employee: string): Promise<void> {
    const events = whatToReadNow(employee);
    if (events.length === 0) return;
    const ids = events.map(({ id }) => id);
    const now = reading.get(employee) ?? new Set();
    reading.set(employee, now);
    for (const id of ids) now.add(id);
    try {
      await wake(employee, events);
      office.doneWaiting(employee, ids);
    } catch (error) {
      // Trying again right away could go on forever, so it waits for the next thing that happens to them.
      console.error(`${employee} couldn't read ${ids.join(", ")}`, error);
      return;
    } finally {
      for (const id of ids) now.delete(id);
    }
    await wakeIfNeeded(employee);
  }

  office.listen((event) => {
    if (event.kind === "status") void wakeIfNeeded(event.employee);
    if (event.kind !== "message" && !(event.kind === "task" && event.what === "assigned")) return;
    for (const employee of whoItIsFor(office, event, pm)) {
      office.keepWaiting(employee, event);
      void wakeIfNeeded(employee);
    }
  });
  for (const employee of Object.keys(office.now().employees)) void wakeIfNeeded(employee);
}

/** The employees who need to know, whatever they are doing. */
function whoItIsFor(office: Office, event: ForSomeone, pm?: string): string[] {
  const { employees, conversations } = office.now();
  const names = event.kind === "task" ? [event.to] : readersOf(office, event, conversations[keyOf(event.to)]!, pm);
  return [...new Set(names)].filter((name) => name !== senderOf(event) && Object.hasOwn(employees, name));
}

function readersOf(office: Office, { from, to, text, thread }: Message, conversation: Conversation, pm?: string): string[] {
  const mentions = (to.kind === "channel" ? to.mentions : mentionsIn(text, to.people)).filter((name) => name !== from);
  // A reply is for everyone who wrote in the thread, because it doesn't say which of them it answers.
  const inThread = thread === undefined ? [] : office.thread(thread).map((message) => message.from);
  return [...inThread, ...(mentions.length ? mentions : readersWithoutMention(conversation, thread !== undefined, pm))];
}

function readersWithoutMention(conversation: Conversation, isReply: boolean, pm?: string): string[] {
  if (conversation.kind === "people") return conversation.people;
  if (conversation.members !== "everyone") return conversation.members;
  // "general" is about anything, so the PM leaves its threads to whoever is in them. A project is always the PM's business.
  if (conversation.channel === "general" && isReply) return [];
  return pm === undefined ? [] : [pm];
}

/** Someone in line or on a break can still answer, and someone who failed needs to hear how to go on. */
function isBusy(status: Status, sender: string): boolean {
  switch (status.kind) {
    case "working":
    case "usageLimit":
      return true;
    case "talking":
      // Otherwise two people who are talking would never hear each other.
      return !status.with.includes(sender);
    case "noWork":
    case "onBreak":
    case "inLine":
    case "failed":
      return false;
  }
}

function senderOf(event: ForSomeone): string {
  return event.kind === "message" ? event.from : event.by;
}

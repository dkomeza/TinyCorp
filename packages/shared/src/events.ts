// Everything that can happen in the company, as agreed in TIN-6. Events are kept forever and replayed at every start,
// so changing one that exists also means handling the old ones already on disk.

/** The owner. Everyone else goes by the name they were hired under. */
export const BOSS = "boss";

export type Message = {
  kind: "message";
  from: string;
  to: Recipients;
  text: string;
  /** The task it is about, if any. */
  task?: string;
  /** For a reply in a thread: the id of the message that started the thread, which is in the same conversation. */
  thread?: number;
  /** Reaches people even while they are busy. Only the boss can do this. */
  interrupts?: true;
};

/** A DM is a conversation between two people, a group chat between more. Both include the sender. */
export type Recipients = { kind: "channel"; channel: string; mentions: string[] } | { kind: "people"; people: string[] };

/** Where a conversation is held. */
export type Place = { kind: "channel"; channel: string } | { kind: "people"; people: string[] };

/** "general" has always been there, so nothing creates it. */
export type ChannelEvent = { kind: "channel"; channel: string; by: string; what: "created"; members: Members };

/** "everyone" includes whoever is hired later. It is for "general" and for channels about a project. */
export type Members = "everyone" | string[];

export type TaskEvent = { kind: "task"; task: string; by: string } & (
  | { what: "created"; title: string }
  | { what: "assigned"; to: string }
  | { what: "blocked"; reason: BlockReason }
  | { what: "started" | "parked" | "unblocked" | "sentToReview" | "sentBack" | "putOnDesk" | "merged" | "cancelled" }
);

/** Giving someone a task is how work is handed over, whether or not a message says so too. */
export type Handoff = Extract<TaskEvent, { what: "assigned" }>;

export type BlockReason = "needsAnswer" | "usageLimit" | "failed";

export type StatusEvent = { kind: "status"; employee: string; status: Status };

export type Status =
  | { kind: "working" | "noWork" | "onBreak" }
  /** Until the boss answers. `question` is the id of the message that asks it, missing in scripted days from before TIN-26. */
  | { kind: "inLine"; question: number }
  | { kind: "talking"; with: string[] }
  | { kind: "failed"; why: string }
  | { kind: "usageLimit"; resetsAt: string };

export type OfficeEvent = Message | ChannelEvent | TaskEvent | StatusEvent;

/** An event once the office has written it down. */
export type Recorded<Event extends OfficeEvent = OfficeEvent> = Event & { id: number; at: string };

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
};

/** A DM is a conversation between two people, a group chat between more. Both include the sender. */
export type Recipients = { kind: "channel"; channel: string; mentions: string[] } | { kind: "people"; people: string[] };

export type TaskEvent = { kind: "task"; task: string; by: string } & (
  | { what: "created"; title: string }
  | { what: "assigned"; to: string }
  | { what: "blocked"; reason: BlockReason }
  | { what: "started" | "parked" | "unblocked" | "sentToReview" | "sentBack" | "putOnDesk" | "merged" | "cancelled" }
);

export type BlockReason = "needsAnswer" | "usageLimit" | "failed";

export type StatusEvent = { kind: "status"; employee: string; status: Status };

export type Status =
  | { kind: "working" | "inLine" | "noWork" | "onBreak" }
  | { kind: "talking"; with: string[] }
  | { kind: "failed"; why: string }
  | { kind: "usageLimit"; resetsAt: string };

export type OfficeEvent = Message | TaskEvent | StatusEvent;

/** An event once the office has written it down. */
export type Recorded<Event extends OfficeEvent = OfficeEvent> = Event & { id: number; at: string };

// How everyone and everything is right now. The server and the page both work it out with `applyEvent`.
import type { BlockReason, Message, OfficeEvent, Recorded, Status, TaskEvent } from "./events.ts";

export type OfficeState = {
  /** By name. Someone shows up here with their first status. */
  employees: Record<string, Status>;
  tasks: Record<string, Task>;
  /** Only the latest ones, oldest first. The office keeps the rest on disk. */
  messages: Recorded<Message>[];
};

export type Task = {
  title: string;
  assignee?: string;
  stage: "toDo" | "building" | "review" | "approval" | "merged" | "cancelled";
  parked: boolean;
  /** A blocked task keeps its stage. */
  blocked?: BlockReason;
};

/** What the page receives: first how everything is, then each change. */
export type PageUpdate = { kind: "now"; state: OfficeState } | { kind: "event"; event: Recorded };

export const RECENT_MESSAGES = 200;

export const emptyOffice: OfficeState = { employees: {}, tasks: {}, messages: [] };

/** Throws when the event can't have happened, such as starting a task that was never created. */
export function applyEvent(state: OfficeState, event: Recorded<OfficeEvent>): OfficeState {
  switch (event.kind) {
    case "message":
      return { ...state, messages: [...state.messages, event].slice(-RECENT_MESSAGES) };
    case "status":
      return { ...state, employees: { ...state.employees, [event.employee]: event.status } };
    case "task":
      return { ...state, tasks: { ...state.tasks, [event.task]: taskAfter(state.tasks[event.task], event) } };
  }
}

function taskAfter(task: Task | undefined, event: TaskEvent): Task {
  if (event.what === "created") {
    if (task) throw new Error(`Task ${event.task} already exists`);
    return { title: event.title, stage: "toDo", parked: false };
  }
  if (!task) throw new Error(`There is no task ${event.task}`);
  switch (event.what) {
    case "assigned":
      return { ...task, assignee: event.to };
    case "started":
      return { ...task, stage: "building", parked: false };
    case "parked":
      return { ...task, parked: true };
    case "blocked":
      return { ...task, blocked: event.reason };
    case "unblocked":
      return { ...task, blocked: undefined };
    case "sentToReview":
      return { ...task, stage: "review" };
    case "sentBack":
      return { ...task, stage: "building" };
    case "putOnDesk":
      return { ...task, stage: "approval" };
    case "merged":
    case "cancelled":
      return { ...task, stage: event.what, parked: false, blocked: undefined };
  }
}

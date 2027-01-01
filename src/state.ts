// How everyone and everything is right now. The server and the page both work it out with `applyEvent`.
import { type Conversation, isName, keyOf, peopleIn } from "./conversations.ts";
import { type BlockReason, BOSS, type ChannelEvent, type Message, type OfficeEvent, type Recorded, type Status, type TaskEvent } from "./events.ts";

export type OfficeState = {
  /** By name. Someone shows up here with their first status. */
  employees: Record<string, Status>;
  tasks: Record<string, Task>;
  /** By `keyOf`. A DM or group chat shows up with its first message. The messages themselves stay with the office. */
  conversations: Record<string, Conversation>;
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

/** The latest messages of a conversation, oldest first. Replies in threads are only counted. */
export type ConversationPage = { messages: (Recorded<Message> & { replies: number })[]; hasOlder: boolean };

export const emptyOffice: OfficeState = {
  employees: {},
  tasks: {},
  conversations: { "#general": { kind: "channel", channel: "general", members: "everyone" } },
};

/** The event can't have happened. The message says why, for whoever tried it. */
export class Refused extends Error {}

/** Throws `Refused` when the event can't have happened, such as starting a task that was never created. */
export function applyEvent(state: OfficeState, event: Recorded<OfficeEvent>): OfficeState {
  switch (event.kind) {
    case "message":
      return withConversation(state, { ...conversationFor(state, event), lastMessage: event.id });
    case "channel":
      return withConversation(state, newChannel(state, event));
    case "status":
      if (!isName(event.employee)) throw new Refused(`"${event.employee}" can't be a name, because names are one word`);
      return { ...state, employees: { ...state.employees, [event.employee]: event.status } };
    case "task":
      return { ...state, tasks: { ...state.tasks, [event.task]: taskAfter(state.tasks[event.task], event) } };
  }
}

function withConversation(state: OfficeState, conversation: Conversation): OfficeState {
  return { ...state, conversations: { ...state.conversations, [keyOf(conversation)]: conversation } };
}

/** The conversation a message goes to, once it is clear that its sender can write there. */
function conversationFor(state: OfficeState, { from, to }: Message): Conversation {
  const conversation = state.conversations[keyOf(to)] ?? newConversation(state, to);
  const people = peopleIn(conversation, Object.keys(state.employees));
  const outsider = [from, ...(to.kind === "channel" ? to.mentions : [])].find((name) => !people.includes(name));
  if (outsider) throw new Refused(`${outsider} isn't in this conversation`);
  return conversation;
}

function newConversation(state: OfficeState, to: Message["to"]): Conversation {
  if (to.kind === "channel") throw new Refused(`There is no channel #${to.channel}`);
  const people = [...new Set(to.people)].sort();
  if (people.length < 2) throw new Refused("A conversation needs at least two people");
  refuseStrangers(state, people);
  return { kind: "people", people };
}

function newChannel(state: OfficeState, { channel, by, members }: ChannelEvent): Conversation {
  if (!isName(channel) || channel !== channel.toLowerCase()) {
    throw new Refused("A channel name is lowercase letters, numbers and dashes, such as new-website");
  }
  const conversation: Conversation = { kind: "channel", channel, members };
  if (state.conversations[keyOf(conversation)]) throw new Refused(`There already is a channel #${channel}`);
  if (members !== "everyone") {
    if (members.every((name) => name === BOSS)) throw new Refused("A channel needs at least one employee");
    refuseStrangers(state, members);
  }
  if (!peopleIn(conversation, Object.keys(state.employees)).includes(by)) throw new Refused(`${by} has to be in the channel they create`);
  return conversation;
}

function refuseStrangers(state: OfficeState, people: string[]): void {
  const stranger = people.find((name) => name !== BOSS && !Object.hasOwn(state.employees, name));
  if (stranger !== undefined) throw new Refused(`Nobody here is called "${stranger}"`);
}

function taskAfter(task: Task | undefined, event: TaskEvent): Task {
  if (event.what === "created") {
    if (task) throw new Refused(`Task ${event.task} already exists`);
    return { title: event.title, stage: "toDo", parked: false };
  }
  if (!task) throw new Refused(`There is no task ${event.task}`);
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

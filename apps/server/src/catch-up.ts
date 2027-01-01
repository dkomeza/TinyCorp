// How an employee reads back what they weren't woken for. Unlike the boss, they can only read conversations they are in.
import type { ConversationPage } from "@tinycorp/shared/api";
import { keyOf, peopleIn } from "@tinycorp/shared/conversations";
import type { Message, Recorded } from "@tinycorp/shared/events";
import { Refused } from "@tinycorp/shared/state";
import type { Office } from "./office.ts";

/** Throws `Refused` when they aren't in the conversation with this key. */
export function catchUp(office: Office, employee: string, key: string, limit: number): ConversationPage {
  refuseOutsider(office, employee, key);
  return office.conversation(key, limit);
}

/** The message that starts the thread, then every reply. Throws `Refused` when they aren't in its conversation. */
export function catchUpOnThread(office: Office, employee: string, id: number): Recorded<Message>[] {
  const messages = office.thread(id);
  if (!messages[0]) throw new Refused(`There is no thread ${id}`);
  refuseOutsider(office, employee, keyOf(messages[0].to));
  return messages;
}

function refuseOutsider(office: Office, employee: string, key: string): void {
  const { conversations, employees } = office.now();
  const conversation = conversations[key];
  if (!conversation || !peopleIn(conversation, Object.keys(employees)).includes(employee)) {
    throw new Refused(`${employee} isn't in this conversation`);
  }
}

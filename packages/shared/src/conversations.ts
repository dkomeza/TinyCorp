// Who can talk where. A conversation is a channel, or the people in a DM or group chat.
import { BOSS, type Members, type Place, type Recipients } from "./events.ts";

export type Conversation = ({ kind: "channel"; channel: string; members: Members } | { kind: "people"; people: string[] }) & {
  lastMessage?: number;
};

/** The same people always share one conversation, whatever order they are listed in. */
export function keyOf(place: Place): string {
  return place.kind === "channel" ? `#${place.channel}` : [...new Set(place.people)].sort().join(",");
}

export function placeFrom(key: string): Place {
  return key.startsWith("#") ? { kind: "channel", channel: key.slice(1) } : { kind: "people", people: key.split(",") };
}

/** Everyone who can write in it. The boss can read every conversation, and is in every channel. */
export function peopleIn(conversation: Conversation, employees: string[]): string[] {
  if (conversation.kind === "people") return conversation.people;
  const members = conversation.members === "everyone" ? employees : conversation.members;
  return [...new Set([BOSS, ...members])];
}

const WORD = String.raw`[\p{L}\p{N}_]+(?:-[\p{L}\p{N}_]+)*`;
const ONE_WORD = new RegExp(`^${WORD}$`, "u");
/** The character before it matters, so an email address mentions nobody. */
const MENTION = new RegExp(String.raw`(?<![\p{L}\p{N}_])@(${WORD})`, "gu");

/** Names are one word, so that everyone can be mentioned and no name can be mistaken for several. */
export function isName(name: string): boolean {
  return ONE_WORD.test(name);
}

export type TextPart = { text: string; mentions?: string };

/** Splits a text around the mentions of `people`. An @ with any other name stays ordinary text. */
export function splitMentions(text: string, people: string[]): TextPart[] {
  return text.split(MENTION).map((part, index) => {
    // `split` puts what the group in the pattern matched at every odd place.
    if (index % 2 === 0) return { text: part };
    return { text: `@${part}`, mentions: people.find((name) => name.toLowerCase() === part.toLowerCase()) };
  });
}

/** Which of these `people` a text mentions. */
export function mentionsIn(text: string, people: string[]): string[] {
  return [...new Set(splitMentions(text, people).flatMap((part) => part.mentions ?? []))];
}

export function recipientsOf(text: string, place: Place, people: string[]): Recipients {
  return place.kind === "people" ? place : { ...place, mentions: mentionsIn(text, people) };
}

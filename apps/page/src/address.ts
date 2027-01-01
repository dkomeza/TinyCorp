// What is open is part of the address, so it survives a refresh and the back button works.
import { keyOf, placeFrom } from "@tinycorp/shared/conversations";
import { BOSS, type Place } from "@tinycorp/shared/events";
import { useSyncExternalStore } from "react";

export type Open = { conversation: string; thread?: number };

export function linkTo({ conversation, thread }: Open): string {
  const open = new URLSearchParams({ conversation });
  if (thread !== undefined) open.set("thread", `${thread}`);
  return `#${open}`;
}

export function chatWith(employees: string[]): string {
  return keyOf({ kind: "people", people: [BOSS, ...employees] });
}

export function titleOf(place: Place): string {
  return place.kind === "channel" ? `#${place.channel}` : place.people.filter((name) => name !== BOSS).join(", ");
}

export function useOpen(): Open {
  const open = new URLSearchParams(useSyncExternalStore(onHashChange, () => location.hash).slice(1));
  const thread = Number(open.get("thread"));
  return { conversation: keyOf(placeFrom(open.get("conversation") ?? "#general")), thread: thread || undefined };
}

function onHashChange(listener: () => void) {
  addEventListener("hashchange", listener);
  return () => removeEventListener("hashchange", listener);
}

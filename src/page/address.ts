// What is open is part of the address, so it survives a refresh and the back button works.
import { useSyncExternalStore } from "react";
import { keyOf, placeFrom } from "../conversations.ts";

export type Open = { conversation: string; thread?: number };

export function linkTo({ conversation, thread }: Open): string {
  const open = new URLSearchParams({ conversation });
  if (thread !== undefined) open.set("thread", `${thread}`);
  return `#${open}`;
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

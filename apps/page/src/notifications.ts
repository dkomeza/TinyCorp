import { type NeedsYou, needsYou, newlyWaiting } from "@tinycorp/shared/needs-you";
import type { OfficeState } from "@tinycorp/shared/state";
import { useEffect } from "react";
import { describeNeed } from "./needs-you.tsx";
import { loadMessage } from "./requests.ts";

let waiting: NeedsYou[] | undefined;
const shown = new Map<string, Notification>();

/** Tells you about everything that starts to need you while the page is open, also what it missed while disconnected. */
export function useNotifications(state: OfficeState | undefined) {
  useEffect(() => {
    if (state) update(needsYou(state));
  }, [state]);
}

function update(now: NeedsYou[]) {
  // What was already waiting when you opened the page is in the list in front of you.
  const before = waiting ?? now;
  waiting = now;
  for (const [id, notification] of shown) {
    if (isWaiting(id)) continue;
    notification.close();
    shown.delete(id);
  }
  if (Notification.permission !== "granted") return;
  for (const need of newlyWaiting(before, now)) void show(need);
}

function isWaiting(id: string): boolean {
  return waiting!.some((need) => need.id === id);
}

async function show(need: NeedsYou) {
  // Without its text, a question is still worth knowing about.
  const question = need.kind === "question" ? await loadMessage(need.question).catch(() => undefined) : undefined;
  if (!isWaiting(need.id)) return;
  const { headline, details, link } = describeNeed(need, question);
  // With the page open in several tabs, the browser shows one notification per tag.
  const notification = new Notification(headline, { body: details, tag: need.id });
  notification.onclick = () => {
    window.focus();
    if (link) location.hash = link;
    notification.close();
  };
  shown.set(need.id, notification);
}

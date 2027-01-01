// When something counts as read: once its newest message is in front of you. A page out of sight, a list you scrolled up
// in and a sidebar that covers it on a phone all keep new messages unread.
import type { HaveRead } from "@tinycorp/shared/api";
import { type RefObject, useEffect, useState, useSyncExternalStore } from "react";
import { useSidebar } from "@/components/ui/sidebar";
import { haveRead } from "./requests.ts";

/** `end` comes right after the newest message. `upTo` is missing until there is a message to read. */
export function useReading(end: RefObject<HTMLElement | null>, { conversation, thread, upTo }: Omit<HaveRead, "upTo"> & { upTo?: number }) {
  const pageInSight = useSyncExternalStore(onVisibilityChange, () => document.visibilityState === "visible");
  const { isMobile, openMobile } = useSidebar();
  const atEnd = useInView(end);
  const reading = pageInSight && atEnd && !(isMobile && openMobile);
  useEffect(() => {
    if (!reading || upTo === undefined) return;
    // When this fails, it stays unread on the page too, until you next look at it.
    haveRead({ conversation, thread, upTo }).catch(console.error);
  }, [reading, conversation, thread, upTo]);
}

function useInView(ref: RefObject<HTMLElement | null>): boolean {
  const [inView, setInView] = useState(false);
  useEffect(() => {
    const observer = new IntersectionObserver((changes) => setInView(changes.at(-1)!.isIntersecting));
    observer.observe(ref.current!);
    return () => observer.disconnect();
  }, [ref]);
  return inView;
}

function onVisibilityChange(listener: () => void) {
  document.addEventListener("visibilitychange", listener);
  return () => document.removeEventListener("visibilitychange", listener);
}

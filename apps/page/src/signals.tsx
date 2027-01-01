// What you haven't read, who is replying and who is waiting for you, as words and not just colours.
import type { Signals, Unread, Where } from "@tinycorp/shared/api";
import { cn } from "cn";
import { MessageCircleQuestionMarkIcon, PencilLineIcon } from "lucide-react";
import type { ComponentProps } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { linkTo } from "./address.ts";
import { useSidebarInSight } from "./sidebar-link.tsx";

const LIST = new Intl.ListFormat("en");

/** Shows up with a short delay, or it would flash at every message that you read as it arrives. */
export function UnreadBadge({ className, ...badge }: ComponentProps<typeof Badge>) {
  return <Badge className={cn("animate-in delay-200 fade-in fill-mode-backwards", className)} {...badge} />;
}

function repliesIn({ threads }: Unread): number {
  return Object.values(threads).reduce((sum, replies) => sum + replies, 0);
}

/** Everything about a conversation, including its threads, so you can tell without opening it. */
export function ConversationLabel({ title, conversation, signals }: { title: string; conversation: string; signals: Signals }) {
  const unread = signals.unread[conversation];
  const names = (who: Record<string, Where>) => Object.keys(who).filter((name) => who[name]!.conversation === conversation);
  const waiting = names(signals.waiting);
  const replying = names(signals.replying);
  return (
    <div className="grid min-w-0 flex-1 gap-0.5">
      <div className="flex items-center justify-between gap-2">
        <span className="truncate">{title}</span>
        {unread && <UnreadBadge>{unread.messages + repliesIn(unread)} new</UnreadBadge>}
      </div>
      {waiting.length > 0 && (
        <p className="flex items-start gap-1 text-xs font-medium">
          <MessageCircleQuestionMarkIcon className="size-3! shrink-0 translate-y-0.5" />
          {LIST.format(waiting)} {waiting.length === 1 ? "is" : "are"} waiting for your answer
        </p>
      )}
      <Replying names={replying} />
    </div>
  );
}

/** Stands in for the counts in the sidebar while that is out of sight. */
export function UnreadCount({ unread }: { unread: Signals["unread"] }) {
  const conversations = Object.keys(unread).length;
  if (useSidebarInSight() || !conversations) return null;
  return (
    <UnreadBadge variant="secondary" className="ml-auto">
      {conversations} unread
    </UnreadBadge>
  );
}

/** Who is replying in exactly this place. Without a thread, that leaves out whoever replies in one. */
export function ReplyingHere({ replying, conversation, thread }: { replying: Signals["replying"] } & Where) {
  const names = Object.keys(replying).filter((name) => replying[name]!.conversation === conversation && replying[name]!.thread === thread);
  return <Replying names={names} />;
}

function Replying({ names }: { names: string[] }) {
  if (!names.length) return null;
  return (
    <p className="flex items-start gap-1 text-xs text-muted-foreground">
      <PencilLineIcon className="size-3! shrink-0 translate-y-0.5" />
      {LIST.format(names)} {names.length === 1 ? "is" : "are"} replying…
    </p>
  );
}

/** Leads to new replies one thread at a time, because the message that started a thread can be far back. */
export function NewReplies({ unread, conversation, thread: open }: { unread?: Unread } & Where) {
  const threads = Object.keys(unread?.threads ?? {}).map(Number).filter((thread) => thread !== open);
  if (!threads.length) return null;
  return (
    <Button asChild variant="secondary" size="sm" className="mx-4 mb-2 self-center">
      <a href={linkTo({ conversation, thread: threads[0] })}>
        {threads.length === 1 ? "New replies in a thread" : `New replies in ${threads.length} threads`}
      </a>
    </Button>
  );
}

import { keyOf } from "@tinycorp/shared/conversations";
import type { Message, Recipients } from "@tinycorp/shared/events";
import type { NeedsYou } from "@tinycorp/shared/needs-you";
import { cn } from "cn";
import { BellIcon, ClipboardCheckIcon, type LucideIcon, MessageCircleQuestionMarkIcon, TriangleAlertIcon } from "lucide-react";
import { useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { SidebarMenu, SidebarMenuItem } from "@/components/ui/sidebar";
import { chatWith, linkTo, titleOf } from "./address.ts";
import { useLoaded } from "./requests.ts";
import { SidebarLink, useSidebarInSight } from "./sidebar-link.tsx";

type Described = { headline: string; details?: string; link?: string };

/** A question's own text is with the office, so `question` is missing until it is loaded. */
export function describeNeed(need: NeedsYou, question?: Message): Described {
  switch (need.kind) {
    case "question":
      return {
        headline: `${need.employee} is waiting for your answer${question ? besidesDm(question.to) : ""}`,
        details: question?.text,
        link: linkTo(question ? { conversation: keyOf(question.to), thread: question.thread } : { conversation: chatWith([need.employee]) }),
      };
    case "approval":
      return {
        headline: `${need.task} is ready for your approval`,
        details: need.title,
        link: need.assignee && linkTo({ conversation: chatWith([need.assignee]) }),
      };
    case "failure":
      return { headline: `${need.employee} ran into a problem`, details: need.why, link: linkTo({ conversation: chatWith([need.employee]) }) };
  }
}

/** Where a question was asked, unless that is the usual place: your own chat with whoever asks. */
function besidesDm(to: Recipients): string {
  if (to.kind === "channel") return ` in ${titleOf(to)}`;
  return to.people.length > 2 ? ` in your chat with ${titleOf(to)}` : "";
}

const ICONS: Record<NeedsYou["kind"], LucideIcon> = {
  question: MessageCircleQuestionMarkIcon,
  approval: ClipboardCheckIcon,
  failure: TriangleAlertIcon,
};

export function NeedsYouList({ list }: { list: NeedsYou[] }) {
  return (
    <div className="grid gap-2">
      {list.length === 0 && <p className="px-2 text-sm text-muted-foreground">Nothing right now</p>}
      <SidebarMenu>
        {list.map((need) => (
          <SidebarMenuItem key={need.id}>
            {need.kind === "question" ? <Question need={need} /> : <Need kind={need.kind} {...describeNeed(need)} />}
          </SidebarMenuItem>
        ))}
      </SidebarMenu>
      <NotificationSetting />
    </div>
  );
}

/** Stands in for the list while the sidebar is out of sight. */
export function NeedsYouCount({ list }: { list: NeedsYou[] }) {
  if (useSidebarInSight() || !list.length) return null;
  return <Badge>{list.length === 1 ? "1 needs you" : `${list.length} need you`}</Badge>;
}

function Question({ need }: { need: Extract<NeedsYou, { kind: "question" }> }) {
  const { data } = useLoaded<Message>(`/messages/${need.question}`, "");
  return <Need kind={need.kind} {...describeNeed(need, data)} />;
}

function Need({ kind, headline, details, link }: Described & { kind: NeedsYou["kind"] }) {
  const Icon = ICONS[kind];
  return (
    <SidebarLink href={link}>
      <Icon className={cn("self-start", kind === "failure" && "text-destructive")} />
      <div className="grid min-w-0 gap-0.5">
        <p className="font-medium">{headline}</p>
        {details && <p className="line-clamp-3 text-xs text-muted-foreground">{details}</p>}
      </div>
    </SidebarLink>
  );
}

function NotificationSetting() {
  const [permission, setPermission] = useState(Notification.permission);
  if (permission === "granted") return null;
  if (permission === "denied") {
    return <p className="px-2 text-xs text-muted-foreground">Your browser blocks notifications from the office. Its site settings can allow them.</p>;
  }
  return (
    <Button variant="outline" size="sm" className="mx-2" onClick={async () => setPermission(await Notification.requestPermission())}>
      <BellIcon /> Turn on notifications
    </Button>
  );
}

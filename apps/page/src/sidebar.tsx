import type { Signals } from "@tinycorp/shared/api";
import { type Conversation, keyOf } from "@tinycorp/shared/conversations";
import { BOSS, type Status } from "@tinycorp/shared/events";
import { needsYou } from "@tinycorp/shared/needs-you";
import type { OfficeState, Task } from "@tinycorp/shared/state";
import type { ComponentProps, ReactNode } from "react";
import { Badge } from "@/components/ui/badge";
import {
  Sidebar,
  SidebarContent,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuItem,
} from "@/components/ui/sidebar";
import { chatWith, linkTo, titleOf } from "./address.ts";
import { NeedsYouList } from "./needs-you.tsx";
import { NewChannel, NewChat } from "./new-conversation.tsx";
import { SidebarLink } from "./sidebar-link.tsx";
import { ConversationLabel } from "./signals.tsx";
import { useVisitStart } from "./visit.ts";

export function OfficeSidebar({ state, signals, open }: { state: OfficeState; signals: Signals; open: string }) {
  const conversations = Object.values(state.conversations);
  const chats = conversations
    .filter((conversation) => conversation.kind === "people")
    .sort((a, b) => (b.lastMessage ?? 0) - (a.lastMessage ?? 0));
  const employees = Object.keys(state.employees);
  const visitStart = useVisitStart();
  const finished = Object.entries(state.tasks).filter(([, { mergedAt }]) => mergedAt && mergedAt > visitStart);
  return (
    <Sidebar>
      <SidebarHeader>
        <h1 className="px-2 text-base font-semibold">TinyCorp</h1>
      </SidebarHeader>
      <SidebarContent role="navigation" aria-label="Office">
        <Section title="Needs you">
          <NeedsYouList list={needsYou(state)} />
        </Section>

        {finished.length > 0 && (
          <Section title="Finished since your last visit">
            <Tasks list={finished} />
          </Section>
        )}

        <Section title="Channels" action={<NewChannel employees={employees} />}>
          <Conversations list={conversations.filter((conversation) => conversation.kind === "channel")} signals={signals} open={open} />
        </Section>

        <Section title="Your chats" action={<NewChat employees={employees} />}>
          <Conversations list={chats.filter(({ people }) => people.includes(BOSS))} signals={signals} open={open} />
        </Section>

        <Section title="Between employees">
          <Conversations list={chats.filter(({ people }) => !people.includes(BOSS))} signals={signals} open={open} />
        </Section>

        <Section title="Employees">
          <SidebarMenu>
            {Object.entries(state.employees).map(([name, status]) => (
              <Employee key={name} name={name} status={status} />
            ))}
          </SidebarMenu>
        </Section>

        <Section title="Tasks">
          <Tasks list={Object.entries(state.tasks)} />
        </Section>
      </SidebarContent>
    </Sidebar>
  );
}

function Section({ title, action, children }: { title: string; action?: ReactNode; children: ReactNode }) {
  return (
    <SidebarGroup>
      <SidebarGroupLabel asChild>
        <h2>{title}</h2>
      </SidebarGroupLabel>
      {action}
      <SidebarGroupContent>{children}</SidebarGroupContent>
    </SidebarGroup>
  );
}

function Conversations({ list, signals, open }: { list: Conversation[]; signals: Signals; open: string }) {
  if (!list.length) return <p className="px-2 text-sm text-muted-foreground">None yet</p>;
  return (
    <SidebarMenu>
      {list.map((conversation) => {
        const key = keyOf(conversation);
        return (
          <SidebarMenuItem key={key}>
            <SidebarLink href={linkTo({ conversation: key })} isActive={key === open}>
              <ConversationLabel title={titleOf(conversation)} conversation={key} signals={signals} />
            </SidebarLink>
          </SidebarMenuItem>
        );
      })}
    </SidebarMenu>
  );
}

function Employee({ name, status }: { name: string; status: Status }) {
  const { label, details, variant } = describeStatus(status);
  return (
    <SidebarMenuItem>
      <SidebarLink href={linkTo({ conversation: chatWith([name]) })}>
        <div className="grid min-w-0 flex-1 gap-0.5">
          <div className="flex items-center justify-between gap-2">
            <span className="truncate">{name}</span>
            <Badge variant={variant}>{label}</Badge>
          </div>
          {details && <p className="text-xs text-muted-foreground">{details}</p>}
        </div>
      </SidebarLink>
    </SidebarMenuItem>
  );
}

function Tasks({ list }: { list: [id: string, task: Task][] }) {
  if (!list.length) return <p className="px-2 text-sm text-muted-foreground">None yet</p>;
  return (
    <ul className="grid gap-3 px-2 py-1 text-sm">
      {list.map(([id, { title, stage, assignee, parked, blocked }]) => (
        <li key={id} className="grid gap-1 wrap-anywhere">
          <p>
            <span className="text-muted-foreground">{id}</span> {title}
          </p>
          <div className="flex flex-wrap items-center gap-1">
            <Badge variant="outline">{STAGES[stage]}</Badge>
            {parked && <Badge variant="outline">parked</Badge>}
            {blocked && <Badge variant={blocked === "failed" ? "destructive" : "secondary"}>blocked: {BLOCK_REASONS[blocked]}</Badge>}
            {assignee && <span className="text-xs text-muted-foreground">{assignee}</span>}
          </div>
        </li>
      ))}
    </ul>
  );
}

type DescribedStatus = { label: string; details?: string; variant: ComponentProps<typeof Badge>["variant"] };

function describeStatus(status: Status): DescribedStatus {
  switch (status.kind) {
    case "working":
      return { label: "working", variant: "secondary" };
    case "talking":
      return { label: "talking", details: `With ${status.with.join(", ")}`, variant: "secondary" };
    case "inLine":
      return { label: "waiting for you", variant: "default" };
    case "noWork":
      return { label: "no work", variant: "outline" };
    case "onBreak":
      return { label: "on a break", variant: "outline" };
    case "failed":
      return { label: "ran into a problem", details: status.why, variant: "destructive" };
    case "usageLimit":
      return { label: "usage limit", details: `Back at ${new Date(status.resetsAt).toLocaleString()}`, variant: "outline" };
  }
}

const STAGES: Record<Task["stage"], string> = {
  toDo: "to do",
  building: "building",
  review: "in review",
  approval: "waiting for your approval",
  merged: "merged",
  cancelled: "cancelled",
};

const BLOCK_REASONS: Record<NonNullable<Task["blocked"]>, string> = {
  needsAnswer: "needs your answer",
  usageLimit: "until a usage limit resets",
  failed: "something failed",
};

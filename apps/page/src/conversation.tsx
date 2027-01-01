import type { ConversationPage, HaveRead, Signals } from "@tinycorp/shared/api";
import { type Conversation, peopleIn, placeFrom, splitMentions } from "@tinycorp/shared/conversations";
import { BOSS, type Message, type Recorded } from "@tinycorp/shared/events";
import { needsYou } from "@tinycorp/shared/needs-you";
import type { OfficeState } from "@tinycorp/shared/state";
import { cn } from "cn";
import { SendHorizontalIcon, XIcon, ZapIcon } from "lucide-react";
import { type KeyboardEvent, type ReactNode, useRef, useState } from "react";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { InputGroup, InputGroupAddon, InputGroupButton, InputGroupTextarea } from "@/components/ui/input-group";
import { SidebarTrigger } from "@/components/ui/sidebar";
import { linkTo, type Open, titleOf } from "./address.ts";
import { NeedsYouCount } from "./needs-you.tsx";
import { useReading } from "./reading.ts";
import { sendMessage, useLoaded } from "./requests.ts";
import { NewReplies, ReplyingHere, UnreadBadge, UnreadCount } from "./signals.tsx";

const MESSAGES_AT_A_TIME = 100;

type Shown = Open & {
  /** Without messages yet, a DM or group chat isn't known to the office. */
  known?: Conversation;
  signals: Signals;
  /** Changes whenever there may be something new to load. */
  version: string;
};

type Props = { state: OfficeState; signals: Signals; open: Open; connected: boolean };

export function OpenConversation({ state, signals, open, connected }: Props) {
  const { conversation, thread } = open;
  const known = state.conversations[conversation];
  const place = placeFrom(conversation);
  const exists = place.kind === "people" || known !== undefined;
  const shown: Shown = { ...open, known, signals, version: `${connected} ${known?.lastMessage}` };
  return (
    <div className="flex min-h-0 flex-1">
      {/* Without room for both, an open thread takes the place of its conversation. */}
      <section className={cn("flex min-w-0 flex-1 flex-col", thread !== undefined && "max-lg:hidden")}>
        <PanelHeader>
          <SidebarTrigger />
          <NeedsYouCount list={needsYou(state)} />
          <h2 className="truncate font-semibold">{titleOf(place)}</h2>
          {known?.kind === "channel" && (
            <p className="truncate text-sm text-muted-foreground">
              {known.members === "everyone" ? "Everyone" : peopleIn(known, []).join(", ")}
            </p>
          )}
          <UnreadCount unread={signals.unread} />
        </PanelHeader>
        {exists ? <Messages key={conversation} {...shown} /> : <p className="p-4">There is no channel {conversation}.</p>}
      </section>
      {exists && thread !== undefined && (
        <aside className="flex min-w-0 flex-1 flex-col lg:max-w-md lg:border-l" aria-label="Thread">
          <PanelHeader>
            <h2 className="flex-1 font-semibold">Thread</h2>
            <Button asChild variant="ghost" size="icon-sm">
              <a href={linkTo({ conversation })} aria-label="Close">
                <XIcon />
              </a>
            </Button>
          </PanelHeader>
          <Thread key={thread} {...shown} thread={thread} />
        </aside>
      )}
    </div>
  );
}

function PanelHeader({ children }: { children: ReactNode }) {
  return <header className="flex h-12 shrink-0 items-center gap-2 border-b px-3">{children}</header>;
}

function Messages({ conversation, thread, known, signals, version }: Shown) {
  const [limit, setLimit] = useState(MESSAGES_AT_A_TIME);
  const { data, error } = useLoaded<ConversationPage>(`/messages?${new URLSearchParams({ conversation, limit: `${limit}` })}`, version);
  const canWrite = canBossWrite(conversation);
  const unread = signals.unread[conversation];
  return (
    <>
      <MessageList error={error} conversation={conversation} upTo={data?.messages.at(-1)?.id}>
        {data?.hasOlder && (
          <Button variant="outline" size="sm" className="self-center" onClick={() => setLimit(limit + MESSAGES_AT_A_TIME)}>
            Show older messages
          </Button>
        )}
        {data?.messages.length === 0 && <p className="text-sm text-muted-foreground">No messages yet.</p>}
        {data?.messages.map((message) => (
          <MessageItem key={message.id} message={message}>
            {(message.replies > 0 || canWrite) && (
              <Button asChild variant="link" size="xs" className={cn("px-0", message.replies === 0 && "text-muted-foreground")}>
                <a href={linkTo({ conversation, thread: message.id })}>
                  {message.replies === 0 ? "Reply in thread" : message.replies === 1 ? "1 reply" : `${message.replies} replies`}
                </a>
              </Button>
            )}
            {unread?.threads[message.id] && <UnreadBadge className="ml-2">{unread.threads[message.id]} new</UnreadBadge>}
            <ReplyingHere replying={signals.replying} conversation={conversation} thread={message.id} />
          </MessageItem>
        ))}
        <ReplyingHere replying={signals.replying} conversation={conversation} />
      </MessageList>
      <NewReplies unread={unread} conversation={conversation} thread={thread} />
      <Composer conversation={conversation} known={known} />
    </>
  );
}

function Thread({ conversation, known, signals, thread, version }: Shown & { thread: number }) {
  const { data, error } = useLoaded<Recorded<Message>[]>(`/threads/${thread}`, version);
  return (
    <>
      <MessageList error={error} conversation={conversation} thread={thread} upTo={data?.at(-1)?.id}>
        {data?.map((message) => <MessageItem key={message.id} message={message} />)}
        <ReplyingHere replying={signals.replying} conversation={conversation} thread={thread} />
      </MessageList>
      <Composer conversation={conversation} known={known} thread={thread} />
    </>
  );
}

/** Stays at the newest message while you are there, and where you are when you scrolled up. */
function MessageList({ error, children, ...shown }: { error?: string; children: ReactNode } & Omit<HaveRead, "upTo"> & { upTo?: number }) {
  const end = useRef<HTMLDivElement>(null);
  useReading(end, shown);
  return (
    // Reversed, so the browser itself keeps the newest message in view.
    <div className="flex min-h-0 flex-1 flex-col-reverse overflow-y-auto">
      <div className="mb-auto flex flex-col gap-4 p-4">
        {children}
        {error && <ErrorText>{error}</ErrorText>}
        {/* Takes back the gap before it. The padding below it forgives being a few pixels short of the end. */}
        <div ref={end} className="-mt-4" />
      </div>
    </div>
  );
}

function ErrorText({ children }: { children: string }) {
  return (
    <p role="alert" className="text-sm text-destructive">
      {children}
    </p>
  );
}

function MessageItem({ message, children }: { message: Recorded<Message>; children?: ReactNode }) {
  const { from, to, at, task, text } = message;
  return (
    <article className="flex gap-3 text-sm">
      <Avatar aria-hidden>
        <AvatarFallback className={from === BOSS ? "bg-primary text-primary-foreground" : undefined}>{from.charAt(0).toUpperCase()}</AvatarFallback>
      </Avatar>
      <div className="min-w-0 flex-1 wrap-anywhere">
        <div className="flex flex-wrap items-center gap-x-2">
          <strong className="font-semibold">{from}</strong>
          <time dateTime={at} className="text-xs text-muted-foreground">
            {new Date(at).toLocaleString()}
          </time>
          {task && <Badge variant="outline">{task}</Badge>}
        </div>
        <p className="whitespace-pre-wrap">
          {splitMentions(text, to.kind === "channel" ? to.mentions : []).map((part, index) =>
            part.mentions ? (
              <mark key={index} className="rounded-sm bg-primary/10 px-0.5 font-medium text-foreground">
                {part.text}
              </mark>
            ) : (
              part.text
            ),
          )}
        </p>
        {children}
      </div>
    </article>
  );
}

function canBossWrite(conversation: string): boolean {
  const place = placeFrom(conversation);
  return place.kind === "channel" || place.people.includes(BOSS);
}

function Composer({ conversation, known, thread }: Omit<Shown, "signals" | "version">) {
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string>();
  if (!canBossWrite(conversation)) return <p className="border-t p-4 text-sm text-muted-foreground">You can read this conversation, but you aren't in it.</p>;

  async function send(interrupts?: true) {
    if (sending || !text.trim()) return;
    setSending(true);
    setError(undefined);
    try {
      await sendMessage({ conversation, thread, text: text.trimEnd(), interrupts });
      setText("");
    } catch (error) {
      setError((error as Error).message);
    } finally {
      setSending(false);
    }
  }

  function sendOnEnter(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key !== "Enter" || event.shiftKey || event.nativeEvent.isComposing) return;
    event.preventDefault();
    event.currentTarget.form!.requestSubmit();
  }

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        void send();
      }}
      className="grid gap-2 p-4 pt-0"
    >
      {error && <ErrorText>{error}</ErrorText>}
      <InputGroup>
        <InputGroupTextarea
          aria-label={thread === undefined ? "Message" : "Reply"}
          placeholder={known?.kind === "channel" ? "Write a message, and @name to get someone's attention" : "Write a message"}
          className="max-h-48"
          value={text}
          readOnly={sending}
          onChange={(event) => setText(event.target.value)}
          onKeyDown={sendOnEnter}
        />
        <InputGroupAddon align="block-end">
          <InputGroupButton
            size="sm"
            className="ml-auto"
            title="Reaches them now, even if they are busy"
            disabled={sending || !text.trim()}
            onClick={() => void send(true)}
          >
            Interrupt <ZapIcon />
          </InputGroupButton>
          <InputGroupButton type="submit" variant="default" size="sm" disabled={sending || !text.trim()}>
            Send <SendHorizontalIcon />
          </InputGroupButton>
        </InputGroupAddon>
      </InputGroup>
    </form>
  );
}

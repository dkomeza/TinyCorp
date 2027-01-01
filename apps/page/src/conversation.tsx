import type { ConversationPage } from "@tinycorp/shared/api";
import { type Conversation, peopleIn, placeFrom, splitMentions } from "@tinycorp/shared/conversations";
import { BOSS, type Message, type Place, type Recorded } from "@tinycorp/shared/events";
import type { OfficeState } from "@tinycorp/shared/state";
import { type KeyboardEvent, type ReactNode, type SubmitEvent, useState } from "react";
import { linkTo, type Open } from "./address.ts";
import { sendMessage, useLoaded } from "./requests.ts";

const MESSAGES_AT_A_TIME = 100;

export function titleOf(place: Place): string {
  return place.kind === "channel" ? `#${place.channel}` : place.people.filter((name) => name !== BOSS).join(", ");
}

type Shown = Open & {
  /** Without messages yet, a DM or group chat isn't known to the office. */
  known?: Conversation;
  /** Changes whenever there may be something new to load. */
  version: string;
};

export function OpenConversation({ state, open, connected }: { state: OfficeState; open: Open; connected: boolean }) {
  const { conversation, thread } = open;
  const known = state.conversations[conversation];
  const place = placeFrom(conversation);
  if (place.kind === "channel" && !known) return <main className="conversation">There is no channel {conversation}.</main>;

  const shown: Shown = { ...open, known, version: `${connected} ${known?.lastMessage}` };
  return (
    <>
      <main className="conversation">
        <header>
          <h2>{titleOf(place)}</h2>
          {known?.kind === "channel" && (
            <p className="quiet">{known.members === "everyone" ? "Everyone" : peopleIn(known, []).join(", ")}</p>
          )}
        </header>
        <Messages key={conversation} {...shown} />
      </main>
      {thread !== undefined && (
        <aside className="conversation" aria-label="Thread">
          <header>
            <h2>Thread</h2>
            <a href={linkTo({ conversation })}>Close</a>
          </header>
          <Thread key={thread} {...shown} thread={thread} />
        </aside>
      )}
    </>
  );
}

function Messages({ conversation, known, version }: Shown) {
  const [limit, setLimit] = useState(MESSAGES_AT_A_TIME);
  const { data, error } = useLoaded<ConversationPage>(`/messages?${new URLSearchParams({ conversation, limit: `${limit}` })}`, version);
  const canWrite = canBossWrite(conversation);
  return (
    <>
      <MessageList error={error}>
        {data?.hasOlder && <button onClick={() => setLimit(limit + MESSAGES_AT_A_TIME)}>Show older messages</button>}
        {data?.messages.length === 0 && <p className="quiet">No messages yet.</p>}
        {data?.messages.map((message) => (
          <MessageItem key={message.id} message={message}>
            {(message.replies > 0 || canWrite) && (
              <a href={linkTo({ conversation, thread: message.id })}>
                {message.replies === 0 ? "Reply in thread" : message.replies === 1 ? "1 reply" : `${message.replies} replies`}
              </a>
            )}
          </MessageItem>
        ))}
      </MessageList>
      <Composer conversation={conversation} known={known} />
    </>
  );
}

function Thread({ conversation, known, thread, version }: Shown & { thread: number }) {
  const { data, error } = useLoaded<Recorded<Message>[]>(`/threads/${thread}`, version);
  return (
    <>
      <MessageList error={error}>{data?.map((message) => <MessageItem key={message.id} message={message} />)}</MessageList>
      <Composer conversation={conversation} known={known} thread={thread} />
    </>
  );
}

/** Stays at the newest message while you are there, and where you are when you scrolled up. */
function MessageList({ error, children }: { error?: string; children: ReactNode }) {
  return (
    <div className="scroll-from-bottom">
      <div>
        {children}
        {error && <p role="alert">{error}</p>}
      </div>
    </div>
  );
}

function MessageItem({ message, children }: { message: Recorded<Message>; children?: ReactNode }) {
  const { from, to, at, task, text } = message;
  return (
    <article>
      <strong>{from}</strong>{" "}
      <span className="quiet">
        <time dateTime={at}>{new Date(at).toLocaleString()}</time>
        {task && `, about ${task}`}
      </span>
      <p className="message-text">
        {splitMentions(text, to.kind === "channel" ? to.mentions : []).map((part, index) =>
          part.mentions ? <mark key={index}>{part.text}</mark> : part.text,
        )}
      </p>
      {children}
    </article>
  );
}

function canBossWrite(conversation: string): boolean {
  const place = placeFrom(conversation);
  return place.kind === "channel" || place.people.includes(BOSS);
}

function Composer({ conversation, known, thread }: Omit<Shown, "version">) {
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string>();
  if (!canBossWrite(conversation)) return <p className="quiet">You can read this conversation, but you aren't in it.</p>;

  async function send(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (sending || !text.trim()) return;
    setSending(true);
    setError(undefined);
    try {
      await sendMessage({ conversation, thread, text: text.trimEnd() });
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
    <form onSubmit={send}>
      <textarea
        aria-label={thread === undefined ? "Message" : "Reply"}
        placeholder={known?.kind === "channel" ? "Write a message, and @name to get someone's attention" : "Write a message"}
        rows={2}
        value={text}
        readOnly={sending}
        onChange={(event) => setText(event.target.value)}
        onKeyDown={sendOnEnter}
      />
      <button disabled={sending || !text.trim()}>Send</button>
      {error && <p role="alert">{error}</p>}
    </form>
  );
}

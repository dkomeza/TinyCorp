import { type Conversation, keyOf } from "@tinycorp/shared/conversations";
import { BOSS, type Status } from "@tinycorp/shared/events";
import { needsYou } from "@tinycorp/shared/needs-you";
import type { OfficeState, Task } from "@tinycorp/shared/state";
import { type SubmitEvent, useState } from "react";
import { chatWith, linkTo } from "./address.ts";
import { titleOf } from "./conversation.tsx";
import { NeedsYouList } from "./needs-you.tsx";
import { createChannel } from "./requests.ts";
import { useVisitStart } from "./visit.ts";

export function Sidebar({ state, open }: { state: OfficeState; open: string }) {
  const conversations = Object.values(state.conversations);
  const chats = conversations
    .filter((conversation) => conversation.kind === "people")
    .sort((a, b) => (b.lastMessage ?? 0) - (a.lastMessage ?? 0));
  const employees = Object.keys(state.employees);
  const visitStart = useVisitStart();
  const finished = Object.entries(state.tasks).filter(([, { mergedAt }]) => mergedAt && mergedAt > visitStart);
  return (
    <nav>
      <h2>Needs you</h2>
      <NeedsYouList list={needsYou(state)} />

      {finished.length > 0 && (
        <>
          <h2>Finished since your last visit</h2>
          <ul>
            {finished.map(([id, task]) => (
              <li key={id}>
                <strong>{id}</strong> {task.title}
              </li>
            ))}
          </ul>
        </>
      )}

      <h2>Channels</h2>
      <Conversations list={conversations.filter((conversation) => conversation.kind === "channel")} open={open} />
      <details>
        <summary>New channel</summary>
        <NewChannel employees={employees} />
      </details>

      <h2>Your chats</h2>
      <Conversations list={chats.filter(({ people }) => people.includes(BOSS))} open={open} />
      <details>
        <summary>New chat</summary>
        <NewChat employees={employees} />
      </details>

      <h2>Between employees</h2>
      <Conversations list={chats.filter(({ people }) => !people.includes(BOSS))} open={open} />

      <h2>Employees</h2>
      <ul>
        {Object.entries(state.employees).map(([name, status]) => (
          <li key={name}>
            <a href={linkTo({ conversation: chatWith([name]) })}>{name}</a> <span className="quiet">{describeStatus(status)}</span>
          </li>
        ))}
      </ul>

      <h2>Tasks</h2>
      <ul>
        {Object.entries(state.tasks).map(([id, task]) => (
          <li key={id}>
            <strong>{id}</strong> {task.title} <span className="quiet">{describeTask(task)}</span>
          </li>
        ))}
      </ul>
    </nav>
  );
}

function Conversations({ list, open }: { list: Conversation[]; open: string }) {
  if (!list.length) return <p className="quiet">None yet</p>;
  return (
    <ul>
      {list.map((conversation) => {
        const key = keyOf(conversation);
        return (
          <li key={key}>
            <a href={linkTo({ conversation: key })} aria-current={key === open ? "page" : undefined}>
              {titleOf(conversation)}
            </a>
          </li>
        );
      })}
    </ul>
  );
}

function NewChat({ employees }: { employees: string[] }) {
  const [picked, setPicked] = useState<string[]>([]);
  function start(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    location.hash = linkTo({ conversation: chatWith(picked) });
    setPicked([]);
  }
  return (
    <form onSubmit={start}>
      <PickEmployees employees={employees} picked={picked} onPick={setPicked} />
      <button disabled={!picked.length}>Start</button>
    </form>
  );
}

function NewChannel({ employees }: { employees: string[] }) {
  const [name, setName] = useState("");
  const [forEveryone, setForEveryone] = useState(true);
  const [picked, setPicked] = useState<string[]>([]);
  const [error, setError] = useState<string>();

  async function create(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const channel = name.trim().toLowerCase().replaceAll(/\s+/g, "-");
    setError(undefined);
    try {
      await createChannel({ channel, members: forEveryone ? "everyone" : picked });
      location.hash = linkTo({ conversation: keyOf({ kind: "channel", channel }) });
      setName("");
      setPicked([]);
    } catch (error) {
      setError((error as Error).message);
    }
  }

  return (
    <form onSubmit={create}>
      <label>
        Name <input value={name} onChange={(event) => setName(event.target.value)} />
      </label>
      <label>
        <input type="checkbox" checked={forEveryone} onChange={(event) => setForEveryone(event.target.checked)} /> Everyone is in it, such
        as for a project
      </label>
      {!forEveryone && <PickEmployees employees={employees} picked={picked} onPick={setPicked} />}
      <button disabled={!name.trim() || (!forEveryone && !picked.length)}>Create</button>
      {error && <p role="alert">{error}</p>}
    </form>
  );
}

type Picking = { employees: string[]; picked: string[]; onPick: (picked: string[]) => void };

function PickEmployees({ employees, picked, onPick }: Picking) {
  if (!employees.length) return <p className="quiet">There are no employees yet.</p>;
  return (
    <fieldset>
      <legend>Who is in it, besides you</legend>
      {employees.map((name) => (
        <label key={name}>
          <input
            type="checkbox"
            checked={picked.includes(name)}
            onChange={(event) => onPick(event.target.checked ? [...picked, name] : picked.filter((other) => other !== name))}
          />{" "}
          {name}
        </label>
      ))}
    </fieldset>
  );
}

function describeStatus(status: Status): string {
  switch (status.kind) {
    case "working":
      return "is working";
    case "talking":
      return `is talking with ${status.with.join(", ")}`;
    case "inLine":
      return "is waiting for you";
    case "noWork":
      return "has no work";
    case "onBreak":
      return "is on a break";
    case "failed":
      return `ran into a problem: ${status.why}`;
    case "usageLimit":
      return `reached a usage limit, back at ${new Date(status.resetsAt).toLocaleString()}`;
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

function describeTask({ stage, assignee, parked, blocked }: Task): string {
  return [STAGES[stage], assignee, parked && "parked", blocked && `blocked: ${BLOCK_REASONS[blocked]}`].filter(Boolean).join(", ");
}

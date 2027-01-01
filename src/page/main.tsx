import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import type { Message, Recorded, Status } from "../events.ts";
import type { Task } from "../state.ts";
import { useOffice } from "./use-office.ts";

function Page() {
  const { state, connected } = useOffice();
  return (
    <>
      <h1>TinyCorp</h1>
      {!connected && (
        <p className="disconnected" role="status">
          Not connected to the office. {state && "This is how it was last."}
        </p>
      )}
      {state && (
        <>
          <h2>Employees</h2>
          <ul>
            {Object.entries(state.employees).map(([name, status]) => (
              <li key={name}>
                <strong>{name}</strong> {describeStatus(status)}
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
          <h2>Messages</h2>
          <ul>
            {state.messages.toReversed().map((message) => (
              <MessageItem key={message.id} message={message} />
            ))}
          </ul>
        </>
      )}
    </>
  );
}

function MessageItem({ message }: { message: Recorded<Message> }) {
  const { from, to, at, task, text } = message;
  const place = to.kind === "channel" ? `#${to.channel}` : to.people.filter((name) => name !== from).join(", ");
  return (
    <li>
      <strong>{from}</strong>{" "}
      <span className="quiet">
        to {place}
        {task && `, about ${task}`}, <time dateTime={at}>{new Date(at).toLocaleString()}</time>
      </span>
      <p className="message-text">{text}</p>
    </li>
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

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <Page />
  </StrictMode>,
);

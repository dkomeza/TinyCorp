import { keyOf } from "@tinycorp/shared/conversations";
import type { Message } from "@tinycorp/shared/events";
import type { NeedsYou } from "@tinycorp/shared/needs-you";
import { useState } from "react";
import { chatWith, linkTo } from "./address.ts";
import { useLoaded } from "./requests.ts";

type Described = { headline: string; details?: string; link?: string };

/** A question's own text is with the office, so `question` is missing until it is loaded. */
export function describeNeed(need: NeedsYou, question?: Message): Described {
  switch (need.kind) {
    case "question":
      return {
        headline: `${need.employee} is waiting for your answer`,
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

export function NeedsYouList({ list }: { list: NeedsYou[] }) {
  return (
    <>
      {list.length === 0 && <p className="quiet">Nothing right now</p>}
      <ul>
        {list.map((need) => (
          <li key={need.id}>{need.kind === "question" ? <Question need={need} /> : <Need {...describeNeed(need)} />}</li>
        ))}
      </ul>
      <NotificationSetting />
    </>
  );
}

function Question({ need }: { need: Extract<NeedsYou, { kind: "question" }> }) {
  const { data } = useLoaded<Message>(`/messages/${need.question}`, "");
  return <Need {...describeNeed(need, data)} />;
}

function Need({ headline, details, link }: Described) {
  return (
    <>
      {link ? <a href={link}>{headline}</a> : headline}
      {details && <p className="details quiet">{details}</p>}
    </>
  );
}

function NotificationSetting() {
  const [permission, setPermission] = useState(Notification.permission);
  if (permission === "granted") return null;
  if (permission === "denied") return <p className="quiet">Your browser blocks notifications from the office. Its site settings can allow them.</p>;
  return <button onClick={async () => setPermission(await Notification.requestPermission())}>Turn on notifications</button>;
}

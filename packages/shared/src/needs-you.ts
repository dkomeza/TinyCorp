// What is waiting for the boss. The list on the page and the notifications both come from here, so they always agree.
import type { OfficeState } from "./state.ts";

/** `id` stays the same for as long as it is waiting. */
export type NeedsYou = { id: string } & (
  | { kind: "question"; employee: string; question: number }
  | { kind: "approval"; task: string; title: string; assignee?: string }
  | { kind: "failure"; employee: string; why: string }
);

/** The line at your door with whoever came first in front, then what failed, then the pile on your desk. */
export function needsYou({ employees, tasks }: OfficeState): NeedsYou[] {
  const questions: Extract<NeedsYou, { kind: "question" }>[] = [];
  const failures: NeedsYou[] = [];
  for (const [employee, status] of Object.entries(employees)) {
    if (status.kind === "inLine") {
      questions.push({ id: `question ${status.question}`, kind: "question", employee, question: status.question });
    }
    // A task blocked by a failure isn't listed as well, because that would be the same failure twice.
    if (status.kind === "failed") {
      failures.push({ id: `failure ${employee} ${status.why}`, kind: "failure", employee, why: status.why });
    }
  }
  const approvals = Object.entries(tasks)
    .filter(([, { stage }]) => stage === "approval")
    .map(([task, { title, assignee }]): NeedsYou => ({ id: `approval ${task}`, kind: "approval", task, title, assignee }));
  return [...questions.sort((a, b) => a.question - b.question), ...failures, ...approvals];
}

/** What wasn't waiting before. This is what deserves a notification. */
export function newlyWaiting(before: NeedsYou[], now: NeedsYou[]): NeedsYou[] {
  return now.filter(({ id }) => !before.some((known) => known.id === id));
}

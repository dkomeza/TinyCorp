import assert from "node:assert/strict";
import { test } from "node:test";
import { type Visit, visitAt } from "./visit.ts";

/** Is on the page at each of these times, and returns from when on things count as finished since the last visit. */
function sinceAfter(...times: string[]): string | undefined {
  let visit: Visit | undefined;
  for (const time of times) visit = visitAt(`2027-01-01T${time}:00.000Z`, visit);
  return visit?.since.slice(11, 16);
}

test("coming back after a while shows what happened since you were last here", () => {
  assert.equal(sinceAfter("09:00", "09:20", "12:00"), "09:20");
});

test("a refresh or a short look elsewhere doesn't start a new visit", () => {
  assert.equal(sinceAfter("09:00", "12:00", "12:01", "12:25"), "09:00");
});

test("on the very first visit, nothing finished before it", () => {
  assert.equal(sinceAfter("09:00", "09:10"), "09:00");
});

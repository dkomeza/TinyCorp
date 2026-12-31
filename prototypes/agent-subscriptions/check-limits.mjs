// Can the office tell a usage limit from a failure, and does an employee carry on once it resets?
// Claude: runs the real CLI against a fake API with a made-up login, so it uses no plan quota.
// Antigravity: only checks our reading of its quota report. What its CLI does at a real limit hasn't been seen.
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { outcomeOfError } from "./antigravity.mjs";
import { startClaude } from "./claude.mjs";
import { startFakeApi } from "./fake-claude-api.mjs";

const secondsUntilReset = 10;

async function askWhile(situation, { waitForReset = false } = {}) {
  const resetsAt = Math.floor(Date.now() / 1000) + secondsUntilReset;
  const api = await startFakeApi(() => situation(Date.now() / 1000 >= resetsAt), resetsAt);
  const cwd = mkdtempSync(join(tmpdir(), "employee-"));
  let toldToWaitUntil;
  const employee = startClaude({
    cwd,
    tools: [],
    env: {
      ANTHROPIC_BASE_URL: api.url,
      CLAUDE_CODE_OAUTH_TOKEN: "made-up",
      CLAUDE_CONFIG_DIR: join(cwd, ".config"),
      CLAUDE_CODE_MAX_RETRIES: "1",
      ...(waitForReset ? { CLAUDE_CODE_RETRY_WATCHDOG: "1" } : {}),
    },
    onEvent(event) {
      if (event.subtype === "api_retry" && event.usage_limit) toldToWaitUntil = event.usage_limit.resets_at;
    },
  });
  const outcome = await employee.say("Hello");
  employee.close();
  api.stop();
  return { outcome, resetsAt, toldToWaitUntil };
}

const checks = {
  async limitIsNotAFailure() {
    const { outcome, resetsAt } = await askWhile(() => "limit");
    return { pass: outcome.kind === "limited" && outcome.resetsAt.getTime() === resetsAt * 1000, outcome };
  },
  async carriesOnAfterReset() {
    const { outcome, resetsAt, toldToWaitUntil } = await askWhile((hasReset) => (hasReset ? "works" : "limit"), { waitForReset: true });
    return { pass: outcome.text === "Carried on." && toldToWaitUntil === resetsAt, outcome };
  },
  async outageIsAFailure() {
    const { outcome } = await askWhile(() => "outage");
    return { pass: outcome.kind === "failed", outcome };
  },
  async expiredLoginIsAFailure() {
    const { outcome } = await askWhile(() => "expiredLogin");
    return { pass: outcome.kind === "failed" && /authenticate/.test(outcome.reason), outcome };
  },
  async antigravityLimitIsNotAFailure() {
    const resetsAt = new Date("2027-01-01T05:00:00Z");
    const quota = [{ limit: "weekly", left: 0.5, resetsAt: new Date("2027-01-02T00:00:00Z") }, { limit: "5h", left: 0, resetsAt }];
    const outcome = outcomeOfError(new Error("Refused"), quota);
    return { pass: outcome.kind === "limited" && outcome.limit === "5h" && outcome.resetsAt === resetsAt, outcome };
  },
  async antigravityErrorWithQuotaLeftIsAFailure() {
    const outcome = outcomeOfError(new Error("Refused"), [{ limit: "5h", left: 0.01, resetsAt: new Date() }]);
    return { pass: outcome.kind === "failed", outcome };
  },
};

const results = await Promise.all(Object.entries(checks).map(async ([name, check]) => ({ name, ...(await check()) })));
for (const { name, pass, outcome } of results) console.log(`${pass ? "PASS" : "FAIL"} ${name}\n    ${JSON.stringify(outcome)}`);
process.exit(results.every(({ pass }) => pass) ? 0 : 1);

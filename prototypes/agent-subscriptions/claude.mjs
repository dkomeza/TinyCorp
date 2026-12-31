// An employee running on Claude Code, through the official Agent SDK and the installed `claude` CLI.
import { execFileSync } from "node:child_process";
import { query } from "@anthropic-ai/claude-agent-sdk";

const claudePath = execFileSync("which", ["claude"], { encoding: "utf8" }).trim();

/** Keeps this machine's API keys and any surrounding Claude session out of the experiment. */
export function planLoginEnv(extra = {}) {
  const { HOME, PATH, USER, LANG } = process.env;
  return { HOME, PATH, USER, LANG, ...extra };
}

export function startClaude({ cwd, resume, onEvent, model = "opus", tools = ["Read", "Edit", "Write", "Bash"], env = {}, laptop }) {
  const inbox = makeInbox();
  const session = query({
    prompt: inbox.messages(),
    options: {
      cwd, resume, model, tools,
      pathToClaudeCodeExecutable: claudePath,
      env: planLoginEnv(env),
      // On a laptop Claude finds its own home folder and login, so only the extra variables go along.
      spawnClaudeCodeProcess: laptop ? ({ args }) => laptop.spawn("claude", args, env) : undefined,
      settingSources: [],
      settingsDelivery: "initialize",
      strictMcpConfig: true,
      mcpServers: laptop?.officeUrl ? { office: { type: "http", url: laptop.officeUrl } } : {},
      permissionMode: "dontAsk",
      allowedTools: [...tools, "mcp__office__*"],
      systemPrompt: { type: "preset", preset: "claude_code" },
    },
  });

  let finishTurn;
  let interrupted = false;
  let lastLimit;
  let sessionId;

  (async () => {
    for await (const message of session) {
      sessionId = message.session_id ?? sessionId;
      if (message.type === "rate_limit_event") lastLimit = message.rate_limit_info;
      onEvent(message);
      if (message.type === "result") finishTurn(outcomeOf(message, { interrupted, lastLimit }));
    }
  })().catch((error) => finishTurn({ kind: "failed", reason: error.message }));

  return {
    get sessionId() { return sessionId; },
    say(text) {
      interrupted = false;
      const turn = new Promise((resolve) => { finishTurn = resolve; });
      inbox.push(text);
      return turn;
    },
    async interrupt() {
      interrupted = true;
      await session.interrupt();
    },
    close() { session.close(); },
  };
}

/** Reaching a limit and failing both arrive as an error, so the limit report has to be read alongside it. */
export function outcomeOf(result, { interrupted, lastLimit }) {
  if (interrupted) return { kind: "interrupted", costUsd: result.total_cost_usd };
  if (!result.is_error) return { kind: "done", text: result.result, costUsd: result.total_cost_usd };
  if (lastLimit?.status === "rejected") {
    return { kind: "limited", limit: lastLimit.rateLimitType, resetsAt: new Date(lastLimit.resetsAt * 1000) };
  }
  return { kind: "failed", reason: result.result ?? result.errors?.join("; ") };
}

function makeInbox() {
  const waiting = [];
  let wake = () => {};
  return {
    push(text) {
      waiting.push({ type: "user", message: { role: "user", content: text }, parent_tool_use_id: null });
      wake();
    },
    async *messages() {
      for (;;) {
        while (waiting.length) yield waiting.shift();
        await new Promise((resolve) => { wake = resolve; });
      }
    },
  };
}

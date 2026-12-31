// An employee running on Antigravity, through the unmodified `agy` CLI and its Agent Client Protocol (ACP) server.
import { execFile, spawn } from "node:child_process";
import { createInterface } from "node:readline";
import { promisify } from "node:util";
import { antigravityHome } from "./laptop.mjs";

const env = { HOME: antigravityHome, PATH: process.env.PATH, LANG: process.env.LANG };

export function startAntigravity({ cwd, resume, officeServer, onEvent, laptop }) {
  if (laptop) cwd = laptop.workFolder;
  const cli = laptop ? laptop.spawn("agy", ["acp"]) : spawn("agy", ["acp"], { cwd, env, stdio: ["pipe", "pipe", "ignore"] });
  const rpc = connect(cli, { onEvent });

  let sessionId = resume;
  let spoken = "";
  rpc.onUpdate = (update) => {
    if (update.sessionUpdate === "agent_message_chunk") spoken += update.content.text ?? "";
  };

  const ready = (async () => {
    await rpc.request("initialize", { protocolVersion: 1, clientCapabilities: {} });
    const mcpServers = officeServer ? [{ name: "office", command: officeServer.command, args: officeServer.args, env: Object.entries(officeServer.env).map(([name, value]) => ({ name, value })) }] : [];
    if (resume) await rpc.request("session/resume", { sessionId: resume, cwd, mcpServers });
    else ({ sessionId } = await rpc.request("session/new", { cwd, mcpServers }));
  })();
  ready.catch(() => {}); // Reported by the first say().

  return {
    get sessionId() { return sessionId; },
    async say(text) {
      spoken = "";
      try {
        await ready;
        const { stopReason } = await rpc.request("session/prompt", { sessionId, prompt: [{ type: "text", text }] });
        if (stopReason === "cancelled") return { kind: "interrupted" };
        return { kind: "done", text: spoken };
      } catch (error) {
        return outcomeOfError(error, await readQuota());
      }
    },
    async interrupt() {
      rpc.notify("session/cancel", { sessionId });
    },
    close() { cli.stdin.end(); },
  };
}

/** How much of the plan's Gemini limits is left, for every employee on this login together. */
export async function readQuota() {
  const { stdout } = await promisify(execFile)("agy", ["usage", "--json"], { env });
  const gemini = JSON.parse(stdout).command.data.groups.find(({ name }) => name === "Gemini Models");
  return gemini.buckets.map((bucket) => ({ limit: bucket.window, left: bucket.remaining_fraction, resetsAt: new Date(bucket.reset_time) }));
}

/** The quota says whether an error was a limit. That doesn't depend on how Antigravity words its errors. */
export function outcomeOfError(error, quota) {
  const usedUp = quota.filter(({ left }) => left <= 0).sort((a, b) => b.resetsAt - a.resetsAt)[0];
  if (usedUp) return { kind: "limited", limit: usedUp.limit, resetsAt: usedUp.resetsAt };
  return { kind: "failed", reason: error.message };
}

/** Newline-delimited JSON-RPC. The agent also asks us things, such as whether it may use a tool. */
function connect(cli, { onEvent }) {
  const pending = new Map();
  let nextId = 1;
  const write = (message) => cli.stdin.write(JSON.stringify({ jsonrpc: "2.0", ...message }) + "\n");
  const rpc = {
    onUpdate() {},
    notify: (method, params) => write({ method, params }),
    request: (method, params) =>
      new Promise((resolve, reject) => {
        pending.set(nextId, { resolve, reject });
        write({ id: nextId++, method, params });
      }),
  };

  createInterface({ input: cli.stdout }).on("line", (line) => {
    const message = JSON.parse(line);
    onEvent(message);
    if (message.method === "session/update") rpc.onUpdate(message.params.update);
    else if (message.method === "session/request_permission") {
      const allow = message.params.options.find((option) => option.kind === "allow_once");
      write({ id: message.id, result: { outcome: allow ? { outcome: "selected", optionId: allow.optionId } : { outcome: "cancelled" } } });
    } else if (message.method && message.id !== undefined) {
      write({ id: message.id, error: { code: -32601, message: "Not supported" } });
    } else if (pending.has(message.id)) {
      const { resolve, reject } = pending.get(message.id);
      pending.delete(message.id);
      if (message.error) reject(new Error(`${message.error.message} (${message.error.code})`));
      else resolve(message.result);
    }
  });
  cli.on("exit", (code) => {
    for (const { reject } of pending.values()) reject(new Error(`agy exited with ${code}`));
  });
  return rpc;
}

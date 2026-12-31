// Can this vendor hold a conversation, resume it, be interrupted, show progress and act in the office?
// Usage: node check-basics.mjs claude|antigravity
import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { startAntigravity } from "./antigravity.mjs";
import { startClaude } from "./claude.mjs";

const start = { claude: startClaude, antigravity: startAntigravity }[process.argv[2]];
if (!start) throw new Error("Usage: node check-basics.mjs claude|antigravity");

const workspace = () => mkdtempSync(join(tmpdir(), "employee-"));
const seconds = (from) => ((performance.now() - from) / 1000).toFixed(1) + "s";

async function resumesAConversation() {
  const cwd = workspace();
  const first = start({ cwd, onEvent() {} });
  await first.say("The project codeword is PINEAPPLE. Reply with just OK.");
  const { sessionId } = first;
  first.close();

  const second = start({ cwd, resume: sessionId, onEvent() {} });
  const reply = await second.say("What is the project codeword? One word.");
  second.close();
  return { pass: /pineapple/i.test(reply.text), detail: `new process answered ${JSON.stringify(reply)}` };
}

async function canBeInterrupted() {
  const cwd = workspace();
  const marker = `300.${process.pid}`; // five minutes, with a fraction that makes it findable in the process list
  let sawTool;
  const toolStarted = new Promise((resolve) => { sawTool = resolve; });
  const employee = start({ cwd, onEvent: (event) => describe(event)?.includes("uses ") && sawTool() });

  const turn = employee.say(`Run exactly this in the foreground: sleep ${marker}`);
  const endedEarly = await Promise.race([toolStarted, turn]);
  if (endedEarly) return { pass: false, detail: `never started the command: ${JSON.stringify(endedEarly)}` };
  await new Promise((resolve) => setTimeout(resolve, 2000));
  const wasRunning = processExists(`sleep ${marker}`);
  const from = performance.now();
  await employee.interrupt();
  const outcome = await turn;
  const took = seconds(from);
  const stillRunning = processExists(`sleep ${marker}`);

  const reply = await employee.say("Change of plan, forget that. What command had I asked for? Reply with the command only.");
  employee.close();
  return {
    pass: outcome.kind === "interrupted" && wasRunning && !stillRunning && reply.text?.includes(marker),
    detail: `stopped in ${took}, command ${stillRunning ? "STILL RUNNING" : "killed"}, then answered "${reply.text}"`,
  };
}

async function showsProgressLive() {
  const cwd = workspace();
  const from = performance.now();
  const seen = [];
  const employee = start({ cwd, onEvent: (event) => seen.push({ at: seconds(from), what: describe(event) }) });
  await employee.say("Create notes.txt containing 'hello', then run `sleep 3; cat notes.txt`, then tell me in one sentence what you did.");
  employee.close();
  const steps = seen.filter((event) => event.what);
  return {
    pass: steps.length >= 3 && existsSync(join(cwd, "notes.txt")),
    detail: steps.map((step) => `${step.at} ${step.what}`).join("\n    "),
  };
}

async function actsInTheOffice() {
  const cwd = workspace();
  const log = join(cwd, "office.jsonl");
  writeFileSync(log, "");
  const officeServer = { command: process.execPath, args: [join(import.meta.dirname, "office-tools.mjs")], env: { OFFICE_LOG: log } };
  const employee = start({ cwd, officeServer, onEvent() {} });
  await employee.say("You are the PM of a small startup. The owner wants a dark mode for the settings page. Hand a clear, small task to the developer.");
  employee.close();
  const [handOff] = readFileSync(log, "utf8").split("\n").filter(Boolean).map(JSON.parse);
  return { pass: handOff?.to === "developer", detail: `office received: ${JSON.stringify(handOff)?.slice(0, 200)}` };
}

function processExists(commandLine) {
  try {
    execFileSync("pgrep", ["-fx", commandLine]);
    return true;
  } catch {
    return false;
  }
}

/** What an event would look like in the office, or undefined if it isn't worth showing. */
function describe(event) {
  const acpUpdate = event.params?.update;
  if (acpUpdate?.sessionUpdate === "tool_call") return `uses ${acpUpdate.title}`;
  if (acpUpdate?.sessionUpdate === "agent_message_chunk") return `says "${acpUpdate.content.text?.slice(0, 80)}"`;
  if (event.type !== "assistant") return undefined;
  return event.message.content
    .map((block) => (block.type === "tool_use" ? `uses ${block.name}` : block.type === "text" ? `says "${block.text.slice(0, 80)}"` : undefined))
    .filter(Boolean)
    .join(", ");
}

const checks = { resumesAConversation, canBeInterrupted, showsProgressLive, actsInTheOffice };
const results = await Promise.all(
  Object.entries(checks).map(async ([name, check]) => [name, await check().catch((error) => ({ pass: false, detail: error.stack }))]),
);
for (const [name, { pass, detail }] of results) console.log(`${pass ? "PASS" : "FAIL"} ${name}\n    ${detail}`);
process.exit(results.every(([, result]) => result.pass) ? 0 : 1);

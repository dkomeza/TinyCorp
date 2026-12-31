// How much of a plan do developers use when they do real work at the same time, each on their own laptop?
// Uses real plan quota. Nothing else should run on the plan meanwhile, or it gets counted too.
// Usage: node check-usage.mjs claude|antigravity [number of developers, 1 to 3]
import { execFileSync } from "node:child_process";
import { readQuota, startAntigravity } from "./antigravity.mjs";
import { startClaude } from "./claude.mjs";
import { buildLaptopImage, handOutLaptop } from "./laptop.mjs";

const [vendor, developers = "3"] = process.argv.slice(2);
const start = { claude: startClaude, antigravity: startAntigravity }[vendor];
if (!start) throw new Error("Usage: node check-usage.mjs claude|antigravity [1-3]");

const longestTurnMs = 5 * 60_000;
const repository = execFileSync("git", ["rev-parse", "--show-toplevel"], { encoding: "utf8" }).trim();
const tasks = [
  "In prototypes/office-look, add a small library area to the office plan (two bookcases and one armchair spot where an idle employee can read), following how the existing areas are written. Run the checks and fix what breaks.",
  "In prototypes/office-look, people walk through each other. Make a walking employee wait when someone is standing in their way, keep it simple, and extend check-day.mjs to prove it. Run the checks.",
  "In prototypes/office-look, more agents than beds or couch seats leaves people without a place. Make the rest space and play space grow with the number of people, and extend the checks to prove it. Run the checks.",
].slice(0, Number(developers));

const claudeReadings = [];

async function doTask(task, index) {
  const laptop = handOutLaptop({ employee: `check-${vendor}-${index + 1}`, role: "developer", vendor });
  try {
    laptop.putProject(repository);
    const { passed: installed } = await laptop.inspect("cd prototypes/office-look && npm ci --no-audit --no-fund && npm run check");
    if (!installed) throw new Error("The project's checks don't pass on a new laptop");
    const employee = start({
      laptop,
      onEvent(event) {
        if (event.type === "rate_limit_event" && event.rate_limit_info.unifiedWindows) claudeReadings.push(event.rate_limit_info.unifiedWindows);
      },
    });
    const started = Date.now();
    const stop = setTimeout(() => employee.interrupt(), longestTurnMs);
    const outcome = await employee.say(task);
    clearTimeout(stop);
    employee.close();
    const minutes = ((Date.now() - started) / 60_000).toFixed(1);
    const { output: changes } = await laptop.inspect("git add --all --intent-to-add && git diff --shortstat");
    const { passed } = await laptop.inspect("cd prototypes/office-look && npm run check");
    console.log(`${outcome.kind} in ${minutes} min, ${changes || "no changes"}, project checks ${passed ? "pass" : "FAIL"}${outcome.reason ? `, ${outcome.reason}` : ""}`);
  } finally {
    laptop.takeBack();
  }
}

buildLaptopImage();
const before = vendor === "antigravity" ? await readQuota() : undefined;
await Promise.all(tasks.map(doTask));
if (vendor === "antigravity") {
  const after = await readQuota();
  before.forEach(({ limit, left }, index) => console.log(`${limit} limit used: ${((left - after[index].left) * 100).toFixed(1)} points`));
} else {
  for (const window of ["five_hour", "seven_day"]) {
    const used = claudeReadings.map((reading) => reading[window]?.utilization).filter((share) => share !== undefined);
    console.log(`${window} limit: ${Math.min(...used)} -> ${Math.max(...used)}`);
  }
}
process.exit();

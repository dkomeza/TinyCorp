// Can employees on their own laptops, from different vendors, talk to each other and to the boss?
import { execFileSync, spawn } from "node:child_process";
import { startAntigravity } from "./antigravity.mjs";
import { startClaude } from "./claude.mjs";
import { buildLaptopImage, handOutLaptop } from "./laptop.mjs";
import { openOffice, wakeForMessages } from "./office.mjs";

const failures = [];
const report = (ok, what) => {
  console.log(`${ok ? "PASS" : "FAIL"} ${what}`);
  if (!ok) failures.push(what);
};

const record = [];
const office = openOffice({
  onMessage(message) {
    record.push(message);
    console.log(`     ${message.from} -> ${message.to.join(", ")}: ${message.text.replaceAll("\n", " ")}`);
  },
});

/** Calls the office the way the vendors' programs do, from wherever `spawn` runs it. */
function callOffice(spawn, url, message) {
  const script = `fetch(${JSON.stringify(url)}, { method: "POST", signal: AbortSignal.timeout(5000),
    headers: { "content-type": "application/json", accept: "application/json, text/event-stream" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: "send_message", arguments: ${JSON.stringify(message)} } }),
  }).then((answer) => answer.text()).then(console.log)`;
  const child = spawn("node", ["-e", script]);
  child.stdin.end();
  let output = "";
  child.stdout.on("data", (chunk) => (output += chunk));
  return new Promise((resolve) => child.on("close", () => resolve(output)));
}

/** Uses no quota. */
async function checkDoors(pm, developer) {
  await callOffice(pm.spawn, pm.officeUrl, { from: "developer", to: ["boss"], text: "I am the developer, honest" });
  report(record.length === 1 && record[0].from === "pm", "the PM can send a message from the laptop, but not in someone else's name");

  const { IPAddress: firewallAddress } = JSON.parse(
    execFileSync("docker", ["inspect", "--format", "{{json .NetworkSettings.Networks.bridge}}", "tinycorp-check-office-pm-firewall"], { encoding: "utf8" }),
  );
  const pmDoor = `http://${firewallAddress}:3128/office`;
  const before = record.length;
  await callOffice(developer.spawn, pmDoor, { to: ["boss"], text: "From the developer's laptop through the PM's door" });
  await callOffice(spawn, pmDoor, { to: ["boss"], text: "From outside the laptop's network through the PM's door" });
  report(record.length === before, "nobody else can use the PM's door");
}

/** Only the developer knows the estimate, so the boss can only get the right total if both talk to each other. */
async function checkConversation(pm, developer) {
  const estimate = 11 + Math.floor(Math.random() * 60);
  const outcomes = [];
  const start = (employee, name, job) =>
    office.join(name, wakeForMessages(employee, {
      introduction: `You are the ${name} at a small startup. You have a laptop and colleagues, and the owner is called "boss". ${job}`,
      onOutcome: (outcome) => outcomes.push({ name, ...outcome }),
    }));
  start(pm, "pm", "You plan the work and never guess estimates.");
  start(developer, "developer", `You build the product. You worked out that the export feature takes ${estimate} days.`);

  const before = record.length;
  const total = new Promise((resolve) => office.join("boss", resolve));
  const tooLate = new Promise((resolve) => setTimeout(resolve, 75_000));
  office.send({ from: "boss", to: ["pm"], text: "How many days until export is ready? Get the developer's estimate, add 2 days for testing, and tell me and the developer the total in one message." });
  const answer = await Promise.race([total, tooLate]);

  const talk = record.slice(before);
  const said = (from, to) => talk.some((message) => message.from === from && message.to.includes(to));
  report(said("pm", "developer") && said("developer", "pm"), "the PM and the developer talk to each other, and the boss can read it");
  report(answer?.from === "pm" && answer.text.includes(String(estimate + 2)), `the boss gets the right total, ${estimate + 2}`);
  report(answer?.to.includes("developer"), "one message can go to several people");
  const problems = outcomes.filter(({ kind }) => kind !== "done");
  report(problems.length === 0, `nobody failed or hit a limit ${problems.map((problem) => JSON.stringify(problem))}`);
}

buildLaptopImage();
const hire = async (role, vendor) => handOutLaptop({ employee: `check-office-${role}`, role, vendor, officeDoor: await office.openDoor(role) });
office.join("boss", () => {});
const laptops = [await hire("pm", "claude"), await hire("developer", "antigravity")];
const [pmLaptop, developerLaptop] = laptops;
try {
  await checkDoors(pmLaptop, developerLaptop);
  const pm = startClaude({ laptop: pmLaptop, onEvent() {} });
  const developer = startAntigravity({ laptop: developerLaptop, onEvent() {} });
  await checkConversation(pm, developer);
  pm.close();
  developer.close();
} finally {
  for (const laptop of laptops) laptop.takeBack();
  office.close();
}
process.exit(failures.length ? 1 : 0);

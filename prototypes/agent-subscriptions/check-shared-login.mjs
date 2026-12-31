// Can several laptops work at the same time on one sign-in per vendor?
import { startAntigravity } from "./antigravity.mjs";
import { startClaude } from "./claude.mjs";
import { buildLaptopImage, handOutLaptop } from "./laptop.mjs";

const start = { claude: startClaude, antigravity: startAntigravity };
const newHires = [
  { employee: "check-c1", role: "pm", vendor: "claude" },
  { employee: "check-c2", role: "developer", vendor: "claude" },
  { employee: "check-a1", role: "pm", vendor: "antigravity" },
  { employee: "check-a2", role: "developer", vendor: "antigravity" },
];

async function firstDay(hire) {
  const laptop = handOutLaptop(hire);
  try {
    const employee = start[hire.vendor]({ laptop, onEvent() {} });
    const outcome = await employee.say("Write the text 'here' to hello.txt in your current folder, then run `cat hello.txt; hostname` and reply with only its output.");
    employee.close();
    const pass = outcome.kind === "done" && outcome.text.includes(`${hire.employee}-laptop`);
    const blocked = laptop.firewallLog().split("\n").filter((line) => line.startsWith("blocked"));
    return { pass, detail: `${JSON.stringify(outcome)} ${[...new Set(blocked)].join(", ")}` };
  } finally {
    laptop.takeBack();
  }
}

buildLaptopImage();
const results = await Promise.all(newHires.map(firstDay));
results.forEach(({ pass, detail }, index) => console.log(`${pass ? "PASS" : "FAIL"} ${newHires[index].vendor} ${newHires[index].role}: ${detail}`));
process.exit(results.every(({ pass }) => pass) ? 0 : 1);

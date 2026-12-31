// What can someone using a company laptop reach? Runs plain commands, so it needs no login and uses no quota.
import { homedir, networkInterfaces } from "node:os";
import { startClaude } from "./claude.mjs";
import { buildLaptopImage, handOutLaptop, roles } from "./laptop.mjs";

const failures = [];
const report = (ok, what) => {
  console.log(`${ok ? "PASS" : "FAIL"} ${what}`);
  if (!ok) failures.push(what);
};

/** Resolves to the exit code and output. */
function run(laptop, script, env) {
  const child = laptop.spawn("bash", ["-c", script], env);
  let output = "";
  child.stdout.on("data", (chunk) => (output += chunk));
  child.stdin.end();
  return new Promise((resolve) => child.on("close", (code) => resolve({ code, output })));
}
const canConnect = async (laptop, host, port) => (await run(laptop, `timeout 3 bash -c '</dev/tcp/${host}/${port}'`)).code === 0;
const canOpen = async (laptop, site) => (await run(laptop, `curl --silent --max-time 10 --output /dev/null https://${site}`)).code === 0;

buildLaptopImage();
const pm = handOutLaptop({ employee: "check-pm", role: "pm", vendor: "claude" });
const developer = handOutLaptop({ employee: "check-developer", role: "developer", vendor: "claude" });
try {
  // A server on the developer's laptop, to show that a colleague can't reach something that is really there.
  developer.spawn("node", ["-e", "require('http').createServer((q, r) => r.end()).listen(8000)"]);
  await new Promise((resolve) => setTimeout(resolve, 1000));
  const { output: developerAddress } = await run(developer, "hostname -i");
  const { output: ownNetwork } = await run(pm, "hostname -i");
  const serverAddresses = Object.values(networkInterfaces()).flat().filter(({ family, internal }) => family === "IPv4" && !internal).map(({ address }) => address);
  const gateway = ownNetwork.trim().replace(/\d+$/, "1");

  const reachable = (await Promise.all([...new Set([...serverAddresses, gateway])].map(async (address) => (await canConnect(pm, address, 22)) && address))).filter(Boolean);
  report(reachable.length === 0, `can't reach this server on any of its ${serverAddresses.length} addresses ${reachable}`);
  report(await canConnect(developer, "127.0.0.1", 8000), "the developer can use a server on their own laptop");
  report(!(await canConnect(pm, developerAddress.trim(), 8000)), "a colleague can't reach it");
  report(await canOpen(pm, "api.anthropic.com"), "the PM can reach the AI vendor");
  report(!(await canOpen(pm, "github.com")), "the PM can't reach GitHub");
  report(await canOpen(developer, "github.com"), "the developer can reach GitHub");
  report(!(await canOpen(developer, "example.com")), "the developer can't reach other sites");
  report(!(await canOpen(pm, "--noproxy '*' api.anthropic.com")), "there is no way around the firewall");
  report((await run(pm, `ls /var/run/docker.sock || ls ${homedir()}`)).code !== 0, "can't see this server's Docker or files");
  report((await run(pm, "node -e 'const a = []; for (;;) a.push(Buffer.alloc(5e7, 1))'")).code === 137, `a program that eats more than ${roles.pm.memory} is stopped`);
  report((await run(pm, "true")).code === 0, "and the laptop survives it");
  const employee = startClaude({ laptop: pm, onEvent() {}, env: { CLAUDE_CODE_OAUTH_TOKEN: "made-up", CLAUDE_CODE_MAX_RETRIES: "0" } });
  const outcome = await employee.say("Hello");
  employee.close();
  report(outcome.kind === "failed" && /401/.test(outcome.reason), "an employee works from the laptop as far as Anthropic, which turns down a made-up login");
} finally {
  pm.takeBack();
  developer.takeBack();
}
process.exit(failures.length ? 1 : 0);

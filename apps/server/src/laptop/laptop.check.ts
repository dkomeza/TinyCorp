// What can someone reach from a laptop? Needs Docker and the internet, so it isn't part of `npm test`, which employees
// run on their own laptops. Uses a made-up Claude login, and none of the AI plan.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { once } from "node:events";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { homedir, networkInterfaces, tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, test } from "node:test";
import { buildLaptopImage, handOutLaptop, type Laptop, takeBackLaptop } from "./laptop.ts";

const handOut = (employee: string) => handOutLaptop({ employee, role: "developer", claudeLogin: "made-up" });
let ada: Laptop;
let colleague: Laptop;

before(async () => {
  await buildLaptopImage();
  [ada, colleague] = await Promise.all([handOut("check-ada"), handOut("check-colleague")]);
});
after(() => Promise.all([takeBackLaptop("check-ada"), takeBackLaptop("check-colleague")]));

/** Runs a script on a laptop and waits for it to finish. */
function on(laptop: Laptop, script: string) {
  const child = laptop.spawn("bash", ["-c", script]);
  let output = "";
  child.stdout?.on("data", (chunk) => (output += chunk));
  child.stderr?.on("data", (chunk) => (output += chunk));
  child.stdin?.end();
  return new Promise<{ code: number | null; output: string }>((resolve) =>
    child.on("close", (code) => resolve({ code, output: output.trim() })));
}
const canConnect = async (laptop: Laptop, host: string, port: number) =>
  (await on(laptop, `timeout 3 bash -c '</dev/tcp/${host}/${port}'`)).code === 0;
/** The status a website answers with, or "000" when there is no way to it. */
const statusOf = async (laptop: Laptop, request: string) =>
  (await on(laptop, `curl --silent --max-time 10 --output /dev/null --write-out '%{http_code}' ${request}`)).output;

test("a laptop can't reach this server on any of its addresses", async () => {
  const server = createServer((_, response) => response.end("hello"));
  await new Promise<void>((resolve) => server.listen(0, "0.0.0.0", resolve));
  try {
    const { port } = server.address() as AddressInfo;
    const ownAddress = (await on(ada, "hostname -i")).output;
    const addresses = Object.values(networkInterfaces()).flat()
      .flatMap((address) => (address?.family === "IPv4" && !address.internal ? [address.address] : []));
    assert.ok(addresses.length > 0);
    for (const address of addresses) assert.equal((await fetch(`http://${address}:${port}`)).status, 200);

    const gateway = ownAddress.replace(/\d+$/, "1");
    const reachable = await Promise.all([...addresses, gateway].map((address) => canConnect(ada, address, port)));
    assert.deepEqual(reachable.filter(Boolean), []);
  } finally {
    server.close();
  }
});

test("a laptop can't see this server's files or its Docker", async () => {
  assert.notEqual((await on(ada, "ls /var/run/docker.sock")).code, 0);
  assert.notEqual((await on(ada, `ls ${homedir()}`)).code, 0);
});

test("a colleague can't reach a laptop or its firewall", async () => {
  const program = ada.spawn("node", ["-e", "require('http').createServer((q, r) => r.end()).listen(8000)"]);
  try {
    assert.equal(await statusOf(ada, "--retry 5 --retry-connrefused http://localhost:8000"), "200");
    const laptop = (await on(ada, "hostname -i")).output;
    const firewall = (await on(ada, "getent hosts firewall")).output.split(" ")[0] ?? "";
    assert.ok(await canConnect(ada, firewall, 3128));

    assert.equal(await canConnect(colleague, laptop, 8000), false);
    assert.equal(await canConnect(colleague, firewall, 3128), false);
  } finally {
    program.kill();
  }
});

test("only Anthropic can be reached, and only through the firewall", async () => {
  assert.equal(await statusOf(ada, "https://api.anthropic.com/v1/models"), "401");

  for (const site of ["https://example.com", "https://github.com", "https://registry.npmjs.org"]) {
    assert.equal(await statusOf(ada, site), "000", site);
  }
  assert.equal(await statusOf(ada, "--proxy http://firewall:3128 http://example.com"), "403");
  assert.equal(await statusOf(ada, "--noproxy '*' https://1.1.1.1"), "000");
  // Looking up a name is enough to send something out, because the name itself can carry it.
  assert.notEqual((await on(ada, "getent hosts example.com")).code, 0);
});

test("an extra site can be approved and taken back while the laptop is running", async () => {
  await ada.approveExtraSites(["example.com"]);
  assert.equal(await statusOf(ada, "https://example.com"), "200");
  assert.equal(await statusOf(ada, "https://www.example.com"), "000");
  assert.equal(await statusOf(ada, "https://api.anthropic.com/v1/models"), "401");

  // Stays open until the other side closes it, and gives up with an error if that takes more than 5 seconds.
  const open = ada.spawn("bash", ["-c", `exec 3<>/dev/tcp/firewall/3128
    printf 'CONNECT example.com:443 HTTP/1.1\\r\\n\\r\\n' >&3; head --lines 1 <&3; timeout 5 cat <&3`]);
  const closed = once(open, "close");
  assert.match(String((await once(open.stdout!, "data"))[0]), /200 OK/);
  await ada.approveExtraSites([]);
  assert.deepEqual((await closed)[0], 0);
  assert.equal(await statusOf(ada, "https://example.com"), "000");
  assert.equal(await statusOf(ada, "https://api.anthropic.com/v1/models"), "401");
});

test("an approved site can't be used to reach another one at the same address", async () => {
  // Both are on Cloudflare, which answers for whichever site is named inside the connection.
  await ada.approveExtraSites(["registry.npmjs.org"]);
  const elsewhere = "--connect-to discord.com:443:registry.npmjs.org:443 https://discord.com";
  assert.equal(await statusOf(ada, "https://registry.npmjs.org"), "200");
  assert.equal(await statusOf(ada, elsewhere), "000");
  assert.equal(await statusOf(ada, `--header 'Host: discord.com' https://registry.npmjs.org`), "403");
  await ada.approveExtraSites([]);
});

test("approving a name doesn't open addresses that aren't on the internet", async () => {
  // The firewall can look up containers by name, so this one leads to an address inside this server.
  const name = "tinycorp-check-ada-firewall";
  await ada.approveExtraSites([name]);
  const { output } = await on(ada, `curl --silent --write-out '%{http_connect}' https://${name}`);
  assert.equal(output, "403");
  await ada.approveExtraSites([]);
});

test("npm packages can be downloaded but not published", async () => {
  assert.equal((await on(ada, "mkdir -p /tmp/app && cd /tmp/app && npm init -y && npm install is-number")).code, 0);
  assert.equal(await statusOf(ada, "--request PUT --data '{}' http://firewall:4873/is-number"), "403");
});

test("a program that uses too much memory is stopped, and the laptop carries on", async () => {
  const greedy = await on(ada, "node -e 'const a = []; for (;;) a.push(Buffer.alloc(5e7, 1))'");
  assert.equal(greedy.code, 137);
  assert.equal((await on(ada, "true")).code, 0);
});

test("Claude runs on a laptop with the login it was given", async () => {
  const { output } = await on(ada, "CLAUDE_CODE_MAX_RETRIES=0 claude --print hello");
  assert.match(output, /401/);
});

test("a new laptop keeps the files, and unfinished work isn't overwritten", async () => {
  const from = mkdtempSync(join(tmpdir(), "tinycorp-check-"));
  const git = (...args: string[]) =>
    execFileSync("git", ["-C", from, "-c", "user.name=Check", "-c", "user.email=check@example.com", ...args]);
  const commit = (content: string) => {
    writeFileSync(join(from, "file.txt"), content);
    git("add", ".");
    git("commit", "--quiet", "--message", content);
  };
  try {
    // The history format that isn't Git's default, as in TinyCorp itself.
    git("init", "--quiet", "--object-format", "sha256", "--initial-branch", "main");
    commit("published");
    git("update-ref", "refs/remotes/origin/main", "HEAD");
    commit("only on the boss's computer");

    const repository = { name: "app", from, branch: "main" };
    const folder = await colleague.putRepository(repository);
    assert.equal((await on(colleague, `cd ${folder} && git status --porcelain && cat file.txt`)).output, "published");
    assert.equal((await on(colleague, `cd ${folder} && git log --all --format=%s`)).output, "published");

    await on(colleague, `echo unfinished > ${folder}/file.txt`);
    colleague = await handOut("check-colleague");
    await colleague.putRepository(repository);
    assert.equal((await on(colleague, `cat ${folder}/file.txt`)).output, "unfinished");
  } finally {
    rmSync(from, { recursive: true });
  }
});

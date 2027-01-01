// The only way out of a laptop. Runs in a container of its own, next to the laptop, so the employee can't change it.
import { lookup } from "node:dns/promises";
import { createServer } from "node:http";
import { get } from "node:https";
import { BlockList, connect, type Socket } from "node:net";
import type { Duplex } from "node:stream";
import { pipeline } from "node:stream";
import { text } from "node:stream/consumers";
import { readGreeting } from "./server-name.ts";

let approvedSites = new Set<string>();
/** Each open connection with the site it is for, so taking back a site also ends what is still open. */
const openConnections = new Map<Duplex, string>();

// Addresses that aren't on the internet: this server, other containers and the home network. The name of an approved
// site could point to one of them.
const notOnTheInternet = new BlockList();
for (const range of ["0.0.0.0/8", "10.0.0.0/8", "100.64.0.0/10", "127.0.0.0/8", "169.254.0.0/16", "172.16.0.0/12",
  "192.0.0.0/24", "192.168.0.0/16", "198.18.0.0/15", "224.0.0.0/3"]) {
  const [address = "", bits] = range.split("/");
  notOnTheInternet.addSubnet(address, Number(bits));
}

const tunnel = createServer((request, response) => {
  console.log(`blocked ${request.method} ${request.url}`);
  response.writeHead(403).end();
});
tunnel.on("connect", async (request, laptop, firstBytes) => {
  laptop.on("error", () => laptop.destroy());
  const refuse = (status: string) => {
    console.log(`blocked ${request.url}: ${status}`);
    laptop.end(`HTTP/1.1 ${status}\r\n\r\n`);
  };
  const [site, port] = (request.url ?? "").split(":");
  if (!site || !approvedSites.has(site) || port !== "443") return refuse("403 Not approved");
  openConnections.set(laptop, site);
  laptop.once("close", () => openConnections.delete(laptop));

  const address = await lookup(site, 4).then((found) => found.address, () => undefined);
  if (!address) return refuse("502 Not found");
  if (notOnTheInternet.check(address)) return refuse("403 Not on the internet");

  const website = connect(443, address);
  const unreachable = () => refuse("502 Unreachable");
  website.once("error", unreachable);
  website.once("connect", () => {
    website.off("error", unreachable);
    laptop.write("HTTP/1.1 200 OK\r\n\r\n");
    passOn({ site, laptop, website, firstBytes });
  });
  laptop.once("close", () => website.destroy());
});

/**
 * Connects both sides once the laptop has named the approved site inside the connection too. Many sites share an
 * address, so without this, approving npm's registry would also open every other site on Cloudflare. What follows is
 * encrypted, so an approved site can still be sent anything.
 */
function passOn({ site, laptop, website, firstBytes }: {
  site: string;
  laptop: Duplex;
  website: Socket;
  firstBytes: Buffer;
}) {
  website.on("error", () => laptop.destroy());
  let greeting = firstBytes;
  const read = (bytes: Buffer) => {
    greeting = Buffer.concat([greeting, bytes]);
    const found = readGreeting(greeting);
    if (found.kind === "incomplete") return;
    laptop.off("data", read);
    laptop.pause();
    if (found.kind === "unclear" || found.site !== site) {
      console.log(`blocked ${found.kind === "unclear" ? "an unnamed site" : found.site} behind ${site}`);
      laptop.destroy();
      return;
    }
    website.write(greeting);
    pipeline(laptop, website, laptop, () => {});
  };
  laptop.on("data", read);
}

// Downloads only, without the laptop's own headers. Publishing a package would be a way to send out the Claude login.
const packages = createServer((request, response) => {
  if (request.method !== "GET") {
    console.log(`blocked ${request.method} ${request.url} on npm`);
    response.writeHead(403).end();
    return;
  }
  const { accept = "*/*" } = request.headers;
  const download = get({ host: "registry.npmjs.org", path: request.url, headers: { accept } }, (answer) => {
    response.writeHead(answer.statusCode ?? 502, answer.headers);
    pipeline(answer, response, () => {});
  });
  download.on("error", () => (response.headersSent ? response.destroy() : response.writeHead(502).end()));
});

// Takes the whole new list of approved sites, separated by commas.
const office = createServer(async (request, response) => {
  approvedSites = new Set((await text(request)).split(","));
  for (const [connection, site] of openConnections) if (!approvedSites.has(site)) connection.destroy();
  response.end();
});

// Only on the laptop's own network: other containers on this server could otherwise use it as if they were the employee.
tunnel.listen(3128, "firewall");
packages.listen(4873, "firewall");
// Only inside this container, which the office can enter and the laptop can't.
office.listen(8000, "127.0.0.1");

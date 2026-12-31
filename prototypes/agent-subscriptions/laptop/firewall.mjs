// The company firewall: the only way out of a laptop. It lets through connections to approved sites, still encrypted.
import { createServer } from "node:http";
import { connect } from "node:net";

const approvedSites = new Set(process.env.APPROVED_SITES.split(","));

const server = createServer((request, response) => response.writeHead(403).end());
server.on("connect", (request, laptop, firstBytes) => {
  laptop.on("error", () => {});
  const [site, port] = request.url.split(":");
  if (!approvedSites.has(site) || port !== "443") {
    console.log(`blocked ${request.url}`);
    laptop.end("HTTP/1.1 403 Forbidden\r\n\r\n");
    return;
  }
  const website = connect(port, site, () => {
    laptop.write("HTTP/1.1 200 OK\r\n\r\n");
    website.write(firstBytes);
    website.pipe(laptop);
    laptop.pipe(website);
  });
  website.on("error", () => laptop.end());
});
server.listen(3128);

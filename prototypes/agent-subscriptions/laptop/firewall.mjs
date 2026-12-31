// The only way out of a laptop. It lets through connections to approved sites, still encrypted, and to the office.
import { createServer, request as httpRequest } from "node:http";
import { connect } from "node:net";

const approvedSites = new Set(process.env.APPROVED_SITES.split(","));

const server = createServer((request, response) => {
  if (request.url !== "/office") {
    console.log(`blocked ${request.method} ${request.url}`);
    return response.writeHead(403).end();
  }
  const { method, headers } = request;
  const office = httpRequest({ socketPath: "/office/door.sock", path: "/", method, headers }, (answer) => {
    response.writeHead(answer.statusCode, answer.headers);
    answer.pipe(response);
  });
  office.on("error", () => (response.headersSent ? response.destroy() : response.writeHead(502).end()));
  request.pipe(office);
});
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
// Only on the laptop's own network: other containers on this server could otherwise walk in as this employee.
server.listen(3128, "firewall");

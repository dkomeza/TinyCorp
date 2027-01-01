import assert from "node:assert/strict";
import { once } from "node:events";
import { createServer, type AddressInfo } from "node:net";
import { test } from "node:test";
import { connect } from "node:tls";
import { readGreeting } from "./server-name.ts";

/** What a real program sends first when it opens a connection to a site. */
async function greetingFor(servername: string) {
  const server = createServer().listen(0, "127.0.0.1");
  await once(server, "listening");
  const client = connect({ port: (server.address() as AddressInfo).port, host: "127.0.0.1", servername });
  client.on("error", () => {});
  const [socket] = await once(server, "connection");
  const [bytes] = (await once(socket, "data")) as [Buffer];
  client.destroy();
  socket.destroy();
  server.close();
  return bytes;
}

/** Adds an extension at the end and corrects the three lengths around it. */
function withExtension(hello: Buffer, type: number, content: Buffer) {
  const header = Buffer.alloc(4);
  header.writeUInt16BE(type, 0);
  header.writeUInt16BE(content.length, 2);
  const changed = Buffer.concat([hello, header, content]);
  const added = header.length + content.length;
  changed.writeUInt16BE(hello.readUInt16BE(3) + added, 3);
  changed.writeUIntBE(hello.readUIntBE(6, 3) + added, 6, 3);
  let extensions = 5 + 4 + 2 + 32;
  extensions += 1 + hello.readUInt8(extensions);
  extensions += 2 + hello.readUInt16BE(extensions);
  extensions += 1 + hello.readUInt8(extensions);
  changed.writeUInt16BE(hello.readUInt16BE(extensions) + added, extensions);
  return changed;
}

test("names the site a program connects to", async () => {
  assert.deepEqual(readGreeting(await greetingFor("Docs.Example.com")), { kind: "names", site: "docs.example.com" });
});

test("waits for the rest when it arrives in pieces", async () => {
  const hello = await greetingFor("example.com");
  for (let length = 0; length < hello.length; length++) {
    assert.deepEqual(readGreeting(hello.subarray(0, length)), { kind: "incomplete" });
  }
});

test("an extra extension changes nothing, but one that hides the real site makes it unclear", async () => {
  const hello = await greetingFor("example.com");
  assert.deepEqual(readGreeting(withExtension(hello, 0xaaaa, Buffer.alloc(8))), { kind: "names", site: "example.com" });
  assert.deepEqual(readGreeting(withExtension(hello, 0xfe0d, Buffer.alloc(8))), { kind: "unclear" });
});

test("a second name makes it unclear", async () => {
  const other = Buffer.from("\0\x0c\0\0\x09other.com", "latin1");
  assert.deepEqual(readGreeting(withExtension(await greetingFor("example.com"), 0, other)), { kind: "unclear" });
});

test("anything that isn't a complete, well-formed greeting is unclear", async () => {
  const hello = await greetingFor("example.com");
  assert.deepEqual(readGreeting(Buffer.from("GET / HTTP/1.1\r\n\r\n")), { kind: "unclear" });
  assert.deepEqual(readGreeting(await greetingFor("")), { kind: "unclear" });
  // Every possible damaged byte either leaves it readable or is turned down, but never throws.
  for (let at = 0; at < hello.length; at++) {
    const damaged = Buffer.from(hello);
    damaged[at] = 0xff;
    readGreeting(damaged);
  }
});

/** What the first bytes of an encrypted connection say about the site it is for. */
export type Greeting =
  | { kind: "incomplete" }
  | { kind: "names"; site: string }
  /** It isn't TLS, hides its site or doesn't name one. */
  | { kind: "unclear" };

const HANDSHAKE = 22;
const CLIENT_HELLO = 1;
const SERVER_NAME = 0;
const ENCRYPTED_CLIENT_HELLO = 0xfe0d;

/**
 * Reads the site's name from a TLS ClientHello (RFC 8446 section 4.1.2, RFC 6066 section 3), the only part of a
 * connection that isn't encrypted. Anything unusual is "unclear", so that it gets refused instead of guessed at.
 */
export function readGreeting(bytes: Buffer): Greeting {
  if (bytes.length > 0 && bytes[0] !== HANDSHAKE) return { kind: "unclear" };
  if (bytes.length < 5) return { kind: "incomplete" };
  const end = 5 + bytes.readUInt16BE(3);
  if (bytes.length < end) return { kind: "incomplete" };
  try {
    const site = siteIn(bytes.subarray(5, end));
    return site === undefined ? { kind: "unclear" } : { kind: "names", site };
  } catch (error) {
    // A length inside it points past its end.
    if (error instanceof RangeError) return { kind: "unclear" };
    throw error;
  }
}

function siteIn(hello: Buffer): string | undefined {
  // Split over several records, which no ordinary program does.
  if (hello.readUInt8(0) !== CLIENT_HELLO || hello.readUIntBE(1, 3) !== hello.length - 4) return;
  let at = 4 + 2 + 32; // type and length, version, random
  at += 1 + hello.readUInt8(at); // session id
  at += 2 + hello.readUInt16BE(at); // cipher suites
  at += 1 + hello.readUInt8(at); // compression methods
  if (at + 2 + hello.readUInt16BE(at) !== hello.length) return;
  at += 2;

  let site: string | undefined;
  while (at < hello.length) {
    const type = hello.readUInt16BE(at);
    const content = hello.subarray(at + 4, at + 4 + hello.readUInt16BE(at + 2));
    at += 4 + content.length;
    // The name we can see wouldn't be the real one.
    if (type === ENCRYPTED_CLIENT_HELLO) return;
    if (type !== SERVER_NAME) continue;
    // A list, but with room for only one name: list length, name type, name length, name.
    if (site !== undefined || content.readUInt16BE(3) !== content.length - 5) return;
    site = content.toString("latin1", 5).toLowerCase();
  }
  return site;
}

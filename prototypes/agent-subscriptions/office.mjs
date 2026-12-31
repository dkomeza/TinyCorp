// The office server's side of every conversation. All messages go through here, so the boss can read all of them.
import { chmodSync, mkdtempSync, rmSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import { z } from "zod";

/** `onMessage` sees every message, including the ones employees send each other. */
export function openOffice({ onMessage }) {
  const receivers = new Map();
  const doors = [];

  function send(message) {
    onMessage(message);
    for (const name of message.to) receivers.get(name)(message);
  }

  function officeToolsFor(employee) {
    const server = new McpServer({ name: "office", version: "0.0.0" });
    const others = [...receivers.keys()].filter((name) => name !== employee);
    server.registerTool(
      "send_message",
      {
        description:
          "Send a message to one or more people in the company. This is the only way to be heard: nobody sees what you write anywhere else. " +
          "Answers arrive later as new messages, so finish your turn instead of waiting for them. Don't reply when there is nothing to add.",
        inputSchema: { to: z.array(z.enum(others)).min(1), text: z.string() },
      },
      async ({ to, text }) => {
        send({ from: employee, to: [...new Set(to)], text });
        return { content: [{ type: "text", text: "Sent." }] };
      },
    );
    return server;
  }

  return {
    send,
    /** `receive` is called with each message sent to this person. */
    join(name, receive) {
      receivers.set(name, receive);
    },
    /**
     * Opens an employee's private way in and returns the folder it is in. Whoever comes through this door is that
     * employee, so they need no password and can't send messages as someone else.
     */
    async openDoor(employee) {
      const folder = mkdtempSync(join(tmpdir(), "office-door-"));
      const door = createServer(async (request, response) => {
        const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true });
        const tools = officeToolsFor(employee);
        response.on("close", () => tools.close());
        await tools.connect(transport);
        await transport.handleRequest(request, response);
      });
      const socket = join(folder, "door.sock");
      await new Promise((resolve, reject) => door.once("error", reject).listen(socket, resolve));
      chmodSync(socket, 0o600);
      doors.push({ door, folder });
      return folder;
    },
    close() {
      for (const { door, folder } of doors) {
        door.close();
        door.closeAllConnections();
        rmSync(folder, { recursive: true });
      }
    },
  };
}

/** Wakes an employee for new messages. What arrives while they are busy waits, and is then read in one go. */
export function wakeForMessages(employee, { introduction, onOutcome }) {
  const unread = [];
  let busy = false;
  let greeting = `${introduction}\n\n`;

  return async function receive(message) {
    unread.push(message);
    if (busy) return;
    busy = true;
    while (unread.length) {
      const news = unread.splice(0).map(({ from, to, text }) => `Message from ${from} to ${to.join(", ")}:\n${text}`);
      const outcome = await employee.say(greeting + news.join("\n\n"));
      greeting = "";
      onOutcome(outcome);
    }
    busy = false;
  };
}

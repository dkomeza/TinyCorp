// The office's side of the conversation: an MCP server both vendors' agents can call.
// Every call is appended to OFFICE_LOG, where the office would pick it up.
import { appendFileSync } from "node:fs";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";

const server = new McpServer({ name: "office", version: "0.0.0" });

server.registerTool(
  "hand_off",
  {
    description: "Hand a task to a colleague. They start on it straight away.",
    inputSchema: { to: z.enum(["pm", "developer"]), request: z.string() },
  },
  async ({ to, request }) => {
    appendFileSync(process.env.OFFICE_LOG, JSON.stringify({ to, request }) + "\n");
    return { content: [{ type: "text", text: `Handed to the ${to}.` }] };
  },
);

await server.connect(new StdioServerTransport());

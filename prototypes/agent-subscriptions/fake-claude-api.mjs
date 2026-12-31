// Stands in for Anthropic's API so a usage limit, outage or expired login can be seen without causing one.
import { createServer } from "node:http";

const error = (response, status, type, message, headers = {}) => {
  response.writeHead(status, { "content-type": "application/json", ...headers });
  response.end(JSON.stringify({ type: "error", error: { type, message } }));
};

const answers = {
  limit: (response, resetsAt) =>
    error(response, 429, "rate_limit_error", "This request would exceed your account's rate limit.", {
      "anthropic-ratelimit-unified-status": "rejected",
      "anthropic-ratelimit-unified-representative-claim": "five_hour",
      "anthropic-ratelimit-unified-reset": String(resetsAt),
      "anthropic-ratelimit-unified-5h-status": "rejected",
      "anthropic-ratelimit-unified-5h-reset": String(resetsAt),
      "anthropic-ratelimit-unified-5h-utilization": "1",
      "anthropic-ratelimit-unified-overage-status": "rejected",
      "anthropic-ratelimit-unified-overage-disabled-reason": "org_level_disabled",
    }),
  outage: (response) => error(response, 500, "api_error", "Internal server error", { "x-should-retry": "false" }),
  expiredLogin: (response) => error(response, 401, "authentication_error", "OAuth token has expired."),
  works: (response) => {
    response.writeHead(200, { "content-type": "text/event-stream" });
    const send = (type, data) => response.write(`event: ${type}\ndata: ${JSON.stringify({ type, ...data })}\n\n`);
    const usage = { input_tokens: 1, output_tokens: 1 };
    send("message_start", { message: { id: "msg_fake", type: "message", role: "assistant", model: "claude-opus-5-6", content: [], stop_reason: null, stop_sequence: null, usage } });
    send("content_block_start", { index: 0, content_block: { type: "text", text: "" } });
    send("content_block_delta", { index: 0, delta: { type: "text_delta", text: "Carried on." } });
    send("content_block_stop", { index: 0 });
    send("message_delta", { delta: { stop_reason: "end_turn", stop_sequence: null }, usage });
    send("message_stop", {});
    response.end();
  },
};

/** `answer()` is asked on every request, so a limit can lift while the employee is waiting. */
export async function startFakeApi(answer, resetsAt) {
  const server = createServer((request, response) => {
    request.resume();
    request.on("end", () => {
      if (!request.url.startsWith("/v1/messages") || request.url.includes("count_tokens")) return error(response, 404, "not_found_error", "Not faked");
      answers[answer()](response, resetsAt);
    });
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  return { url: `http://127.0.0.1:${server.address().port}`, stop: () => server.close() };
}

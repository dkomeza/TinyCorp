import { mkdirSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { parseArgs } from "node:util";
import { serve } from "@hono/node-server";
import { openOffice } from "./office.ts";
import { answerTheBoss, playScriptedDay } from "./scripted.ts";
import { webFor } from "./web.ts";

const { scripted } = parseArgs({ options: { scripted: { type: "boolean", default: false } } }).values;
const port = Number(process.env.PORT ?? 4600);

// Outside the repo, so the history survives a fresh checkout and can't be committed by accident.
const folder = join(homedir(), ".local/share/tinycorp");
mkdirSync(folder, { recursive: true, mode: 0o700 });
// Scripted employees get their own history, because the real one is kept forever.
const office = openOffice(join(folder, scripted ? "scripted.db" : "office.db"));

// Only this computer can connect, because there is no login yet (TIN-10).
serve({ fetch: webFor(office).fetch, hostname: "127.0.0.1", port }, () => {
  console.log(`The office is open at http://localhost:${port}`);
  if (!scripted) return;
  answerTheBoss(office, 1000);
  playScriptedDay(office, 1500);
});

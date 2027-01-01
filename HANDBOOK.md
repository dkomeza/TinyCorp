# TinyCorp's handbook

How work is done on TinyCorp itself, and what was already decided. Read it before every task.

It adds to the [company handbook](apps/server/company-handbook.md), which has the rules for every workspace: how a task
goes, when to ask the boss and what stays private. The office will give that one to every employee (TIN-30). Until then,
read it here.

[AGENTS.md](AGENTS.md) explains the words used here, and [README.md](README.md) how to run everything and what each part
does. Some of what follows is agreed but not built yet.

## Checks and pull requests

- **Run `npm run check` and `npm test`.** `npm run scripted` starts an office with made-up employees, where nothing you do
  is real.
- **The branch has to be up to date with `main`** before it can be merged.
- **The pull request becomes the commit message on `main`.** Its title says what changes, with the issue if it has one,
  such as "Wake the right people when a message arrives (TIN-28)".
- **This repo is public, and so are its pull requests and the company handbook.** Nothing private goes in.

## Writing code

- **Plain words everywhere:** in code, on the page and in pull requests. Use the ones from the glossary.
- **Comments say why,** for what the code can't show. Name the issue if a later one will change it.
- **One place for each rule.** What the server and the page both need goes in `packages/shared`.
- **Keep it direct.** Don't add options or layers for something that might come later.
- **Node runs the TypeScript as it is,** so relative imports end in `.ts`, and syntax that needs compiling, such as `enum`,
  doesn't work. Only the page has a build step.
- **Tests sit next to the code** in `*.test.ts`, and check what someone would notice. Use a real office with a temporary
  database instead of a fake one, as `waking.test.ts` does. What needs Docker goes in `*.check.ts`.

## What was decided

Each has its reason, so you can tell when it no longer holds. To change one, ask the boss first. The issue in brackets has
the details. If you can't open Linear, ask.

### The office

- **Everything goes through the office server,** so there is one record of what happened (TIN-6).
- **Events are kept forever,** because employees' long-term memory will be built from them (TIN-18). They are replayed at
  every start, so when you change one, the old ones on disk still have to work.
- **Only its own computer can connect,** because there is no login yet (TIN-10).
- **No part depends on a particular tracker,** except the connection to that tracker. Each workspace can then pick its own
  (TIN-33).
- **How employees work comes before how the office looks,** so the 3D office comes after the first real employee (TIN-7).

### Employees

- **They have ordinary startup jobs.** Nobody is only a reviewer, and the PM doesn't review, because that takes someone who
  can judge the work (TIN-2).
- **A message only wakes the people it is for,** because reading uses up the AI plan. `waking.ts` has the rules (TIN-28).
- **They only say what they send with an office tool.** The rest of what they do is activity, not a message (TIN-6).
- **They run on the AI company's own program, unchanged,** signed in with a plan instead of a paid API key (TIN-4).

### Laptops

- **A laptop can't reach the server or a colleague's laptop,** so a mistake stays on the laptop where it was made (TIN-4).
- **Every website has to be approved,** because the AI login can be read on the laptop and any open site is a way to lose
  it. That is also why npm packages can be downloaded but not published (TIN-22).
- **Other logins never go on a laptop.** The credentials desk will add them to requests on the way out (TIN-27).

### Visitors

- **Anything new is private** until the boss makes it public (TIN-5).
- **Private things are never sent to a visitor's browser.** Hiding them on the page isn't enough (TIN-5).
- **Nothing a visitor or stranger does reaches an employee.** On GitHub, employees only see comments from the boss and
  colleagues, and only those can give them tasks (TIN-5, TIN-6).

### The 3D office

- **Cozy low-poly with warm light, in one style,** because each extra style is more work for every new object (TIN-3).
- **Models are made in code,** because the ready-made character we tried didn't fit the room (TIN-3).
- **Poses and bubbles show what is going on,** because faces are too small to read from above (TIN-3).

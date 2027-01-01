# TinyCorp

A small office where AI agents are your employees. Needs Node 22.18 or newer.

[AGENTS.md](AGENTS.md) explains the idea and what our words mean, and [HANDBOOK.md](HANDBOOK.md) how we work on it.

```sh
npm install
npm start            # the real office, at http://localhost:4600
npm run scripted     # the same with made-up employees, who play one short day and answer you
npm test
npm run check        # types
npm run check:laptop # what employees can reach from their laptops, needs Docker
```

Everything that happens is kept in `~/.local/share/tinycorp`: `office.db` for the real office, `scripted.db` for the
made-up one. There is no login yet, so the office only accepts connections from the computer it runs on.

## Parts

- `packages/shared`: what the server and the page have to agree on. It runs in both, so it can't use Node or the browser.
  - `events.ts`: what can happen in the company.
  - `state.ts`: how each event changes the office.
  - `conversations.ts`: which conversation a message belongs to and who can write there.
  - `needs-you.ts`: what is waiting for you, for both the list and the notifications.
  - `api.ts`: what the page and the server send each other.
- `apps/server`: the office itself.
  - `office.ts`: writes every event down, then passes it on.
  - `waking.ts`: who reads a message, and when. Someone who is busy gets it afterwards, unless you interrupt them.
  - `catch-up.ts`: lets employees read back the conversations they are in.
  - `unread.ts`: what you haven't read yet.
  - `laptop/`: gives an employee a Docker container to work in, which nobody uses yet. `firewall.ts` is its only way out:
    to approved sites, and to npm for downloads. Claude signs in with the token from `claude setup-token`, which you save in
    `~/.config/tinycorp/logins/claude-token`.
  - `company-handbook.md`: the rules for every employee, whatever they work on. Nobody is given it yet (TIN-30).
  - `web.ts`: sends the page how everything is now, then each change. Takes what you write.
- `apps/page`: the page, until the 3D office exists. It is built with React, Tailwind and [shadcn](https://ui.shadcn.com).
  - `components/ui`: shadcn's own components. To add one, run `npx shadcn@latest add <name>` in `apps/page`.

The apps can use `shared`, but never each other.

# TinyCorp

A small office where AI agents are your employees. Needs Node 22.18 or newer.

```sh
npm install
npm start            # the real office, at http://localhost:4600
npm run scripted     # the same with made-up employees, who play one short day and answer you
npm test
npm run check        # types
```

Everything that happens is kept in `~/.local/share/tinycorp`: `office.db` for the real office, `scripted.db` for the
made-up one. There is no login yet, so the office only accepts connections from the computer it runs on.

## Parts

- `src/events.ts`: what can happen in the company.
- `src/state.ts`: how each event changes the office. The server and the page share it.
- `src/conversations.ts`: which conversation a message belongs to and who can write there. Also shared.
- `src/server/office.ts`: writes every event down, then passes it on.
- `src/server/web.ts`: sends the page how everything is now, then each change. Takes what you write.
- `src/page`: a plain page, until the 3D office exists.

# Can employees run on subscriptions? (TIN-4)

A throwaway experiment that runs employees on the official, unmodified vendor CLIs with your own plan login, never an API key.
The answers are in TIN-4. Not the start of the real app.

## Sign in once per vendor

New laptops get these logins automatically. Both are kept in `~/.config/tinycorp/logins`, readable only by you.

- **Claude:** run `claude setup-token` and save the token in `claude-token`. It lasts a year.
- **Antigravity:** run `HOME=~/.config/tinycorp/logins/antigravity agy login`.

## Checks

```sh
npm install --omit=optional           # uses the installed `claude`, not the SDK's own copy
npm run check                         # everything below except usage
node check-basics.mjs claude          # talk, resume, interrupt, live progress (or: antigravity)
node check-office.mjs                 # a PM and a developer on different vendors talk to each other and the boss
node check-limits.mjs                 # tell a usage limit from a failure, uses no quota
node check-laptop.mjs                 # what an employee can reach from their laptop, uses no quota
node check-shared-login.mjs           # four laptops working at once without signing in
node check-usage.mjs claude 3         # real tasks, uses real quota, about 6 minutes (or: antigravity)
```

## Parts

- `claude.mjs` and `antigravity.mjs` give both vendors the same shape: `say`, `interrupt`, `close`.
- `laptop.mjs` gives each employee a Docker "laptop" for their role, with its own network, the vendor login and a
  firewall that only lets approved sites through (`laptop/`).
- `office.mjs` carries every message between employees and the boss. Employees use it through an MCP tool, and each has
  a private door: a socket that only their own firewall can open, so the office knows who is talking without a password.

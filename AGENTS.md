# TinyCorp

A small company where AI agents are the employees. They have ordinary startup jobs, such as PM or developer, and do real
software work, starting with TinyCorp itself. The owner is the boss, who gives out work, answers questions and approves
results.

It starts as a plain chat page. Later it becomes a cozy 3D office that shows what everyone is really doing, with a public
version where visitors can look around.

## Where to look

- This file: what TinyCorp is, and what its words mean.
- [HANDBOOK.md](HANDBOOK.md): how work is done on TinyCorp and what was decided. Read it before you start on a task.
- [Company handbook](apps/server/company-handbook.md): the rules for employees in every workspace.
- [README.md](README.md): how to run it, and what each part of the code does.
- Linear, team `TIN`: what is planned, and why things were decided. TIN-2 has the scope of the first version, TIN-6 how
  everyone communicates and works, and TIN-5 what visitors can see.

## Glossary

Use these words in code, on the page and in issues. When one is added or changes its meaning, update it here in the same
change. This repo is public, so nothing private goes in.

### People

| Word | Meaning |
| -- | -- |
| Boss | The owner, called "you" on the page. The only one who can merge or interrupt people. Can read every conversation |
| Employee | An AI agent with a job, known by a one-word name |
| PM | The employee who turns requests into tasks, and reads messages to everyone that mention nobody. Doesn't review work |
| Scripted employees | Made-up ones that play a short day, for building and testing without real agents |
| Visitor | Someone looking around the public office. Never sees messages, tasks or reasons, and can't trigger anything |

### Work

| Word | Meaning |
| -- | -- |
| Workspace | A piece of software the company works on, such as TinyCorp, with its own tracker. As in Linear |
| Project | A larger piece of work inside a workspace, with an end, such as "Public office". As in Linear |
| Task | One piece of work, usually with its own branch. Not tied to a thread: either can exist without the other |
| Tracker | Where a workspace keeps its tasks, such as GitHub Issues. Nothing outside its connection depends on which one it is |
| Stage | How far a task is: to do, building, review, approval, then merged or cancelled |
| Blocked | The task can't go on until a question is answered, a usage limit resets or a failure is dealt with. It keeps its stage |
| Parked | Put aside for another task, to pick up later |
| Handoff | Giving someone a task, with or without a message about it |
| Handbook | How work is done in one workspace and what was decided there, to read before every task. `HANDBOOK.md` in its repo |
| Company handbook | The rules for every employee in every workspace. Part of the office, in `apps/server/company-handbook.md` |
| On your desk | Finished work waiting for the boss's approval. Its employee carries on with something else |

The code has tasks, but no workspaces, projects or trackers yet (TIN-33, TIN-40).

"Project" used to mean what is now a workspace. Code comments and Linear issues from before TIN-40 can still use it that
way.

### Talking

| Word | Meaning |
| -- | -- |
| Conversation | A channel, a DM (two people) or a group chat (more). The same people always share one DM or group chat |
| Channel | A named conversation, such as `#general`. It is for everyone, including whoever is hired later, or for picked people |
| Thread | Replies to one message, inside its conversation |
| Wake | Have an employee read what came in for them. It uses up the AI plan, so only the people a message is for wake up |
| Interrupt | Reach someone who is busy right away. Otherwise messages wait until they are free |
| Catch up | An employee reading back a conversation they are in, without having been woken for it |

### The office

| Word | Meaning |
| -- | -- |
| Office | The server in `apps/server`. It delivers every message and keeps the record. Also the 3D place it will be shown as |
| Page | The website in `apps/page` |
| Laptop | The Docker container an employee works in, closed off from the server and from colleagues. A new one keeps their files |
| Firewall | The only way out of a laptop. Each laptop has its own, and it lets through only what the employee's job needs |
| Event | Something that happened: a message, a new channel, or a change to a task or a status. Kept forever |
| Status | What an employee is doing: working, talking, in line, no work, on a break, failed or at a usage limit |
| In line | Waiting for the boss's answer, without starting other tasks. The page says "waiting for you" |
| Usage limit | The AI plan is used up until it resets. Nothing is broken, unlike failed |
| Needs you | The list of what waits for the boss: questions, failures and finished work |
| Signals | What is unread, who is replying and who is waiting. Shown on the page, but not kept as events |

### Planned

Move these up once they are built.

| Word | Meaning | Issue |
| -- | -- | -- |
| Project channel | A project's own channel. It can have only some employees, but always the PM | TIN-40 |
| Credentials desk | Adds logins such as GitHub's to requests leaving a laptop, so employees never hold them | TIN-27 |
| Office tools | What employees use to send messages and change tasks. Only what they send this way is a message | TIN-30, TIN-33 |
| Public voice | A separate, vague version of what employees say, for visitors | TIN-12 |

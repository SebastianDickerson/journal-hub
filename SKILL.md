---
name: journal-hub
description: Conflict-free multi-agent coordination via the journal pattern. Every agent gets its own files; HUB.md is a generated rollup. Use when the project has a /hub directory, when initializing such a directory, or when spawning or operating as one of multiple parallel agents on a shared codebase. Covers claiming work, logging decisions, asking questions, messaging other agents, updating component status, running numbered build waves via the /wave slash command, and regenerating HUB.md. Consult before any file edit when /hub exists.
---

# Journal Hub — Multi-Agent Coordination

The journal pattern eliminates write conflicts by giving each agent its own files. No two agents ever write to the same file. `HUB.md` is a generated, read-only rollup — never edited by hand.

## Quick start

**First time on this project (no `/hub` exists yet):**

```bash
node ~/.claude/skills/journal-hub/scripts/init-hub.mjs
```

Scaffolds `/hub/` at project root, seeds state files, copies `rebuild-hub.mjs` into `hub/`, scaffolds `hub/prompts/` and the `/wave` slash command at `.claude/commands/wave.md`, and runs `rebuild-hub.mjs` once. Adds one-line pointer to `CLAUDE.md`.

**`/hub` already exists:**

```bash
node hub/rebuild-hub.mjs    # always start by refreshing
cat hub/HUB.md              # read full current state
```

Then follow the rules below.

## Before any work

1. Run `node hub/rebuild-hub.mjs`, read `HUB.md` fully.
2. Check `hub/claims/` for active claim on component you'll touch. If fresh claim (<60 min) exists, pick different work or send inbox message to owner.
3. Pick stable agent ID (lowercase, hyphenated) for this session.

## Claiming work

Write `hub/claims/<your-agent-id>.md`:

```
component: <component-id from components.json>
started: <ISO-8601 UTC timestamp>
intent: <one sentence>
```

You write only to `claims/<your-agent-id>.md`. Never touch another agent's claim. Delete your claim when paused or done.

Template: `templates/claim.md`.

## Updating component status

`hub/state/components.json` is the ONE shared mutable file. Rules:

- Read, modify only your claimed component's row, write back.
- Never modify a row you haven't claimed.
- If clean update impossible, log inbox message instead.
- Valid states: `todo`, `in_progress`, `blocked`, `review`, `done`.
- Bump `updated` field to current ISO timestamp.

## Decisions (append-only)

Create `hub/decisions/<NNNN>-<ISO>-<agent-id>.md` where NNNN = next unused 4-digit number. Never edit or delete existing decision files. To reverse, write new decision referencing old number.

Template: `templates/decision.md`.

## Questions

Create `hub/questions/Q<NNNN>-<slug>.md`. To answer, edit the Answer block only — never the question text. Never delete.

Template: `templates/question.md`.

## Inbox messages

Create `hub/inbox/<ISO>-<from>-<to>.md`. One message per file. Never edit after writing. To correct, send new message.

Template: `templates/inbox.md`.

## Build waves

Multi-agent builds run in numbered "waves" — each wave is one or more
agents working in parallel against a frozen set of decisions. Each wave
has a self-contained kickoff prompt at `hub/prompts/wave-<id>.md`.

A fresh `claude` session starts the wave with the project slash command
`/wave <id>` (e.g. `/wave 0`, `/wave 1a`, `/wave 2`). The command body
is a single inline reference to `hub/prompts/wave-$ARGUMENTS.md`, so the
matching prompt file becomes the agent's first message.

Typical layout:

- **Wave 0** — scaffold. Run alone first; sets up shared infra.
- **Wave 1** — components in parallel terminals. Each agent claims one
  or more component rows, builds, releases the claim, leaves the row
  at `state: "review"`.
- **Wave 2** — integration. Single agent wires the Wave 1 components,
  runs end-to-end, flips rows to `state: "done"`.

Coordinator sessions (whether a human or a dedicated agent) watch
`hub/questions/`, `hub/inbox/`, `hub/claims/`, and `hub/state/components.json`
between waves — they do not write component code themselves.

Prompt-file conventions and templates:

- `hub/prompts/README.md` — project-local wave-order doc, scaffolded
  from `templates/prompts-README.md`.
- `.claude/commands/wave.md` — slash-command body, scaffolded from
  `templates/wave-command.md`.

If your project already had a `/wave` command before running
`init-hub.mjs`, the scaffolder leaves it alone — overwrite only by
explicit user request.

## After every change

```bash
node hub/rebuild-hub.mjs
```

HUB.md is the human's view. Keep it current.

## Hard rules

Write only to:
- `claims/<your-id>.md`
- new files in `decisions/`, `inbox/`, `questions/`
- Answer block of existing question files
- single row you own in `components.json`

Never write to:
- another agent's claim file
- any existing decision
- any existing inbox message
- question text (only Answer block)
- `state/north-star.md` (human-edited)
- `HUB.md` (generated)

All timestamps ISO 8601 UTC. Agent IDs lowercase, hyphenated, stable across session.

## See also

- `scripts/init-hub.mjs` — scaffolds `/hub`, `hub/prompts/`, and `.claude/commands/wave.md`
- `scripts/rebuild-hub.mjs` — source for `hub/rebuild-hub.mjs`
- `templates/` — copy-paste starting points (`claim.md`, `decision.md`,
  `inbox.md`, `question.md`, `wave-command.md`, `prompts-README.md`)

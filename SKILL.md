---
name: journal-hub
description: Conflict-free multi-agent coordination via the journal pattern. Every agent gets its own files; HUB.md is a generated rollup. Use when the project has a /hub directory, when initializing such a directory, or when spawning or operating as one of multiple parallel agents on a shared codebase. Covers claiming work, logging decisions, asking questions, messaging other agents, updating component status, running numbered build waves via the /wave slash command, and regenerating HUB.md. Consult before any file edit when /hub exists.
---

# Journal Hub — Multi-Agent Coordination

The journal pattern eliminates write conflicts by giving each agent its own files. No two agents ever write to the same file. `HUB.md` is a generated, read-only rollup — never edited by hand.

For terminology, see [CONTEXT.md](CONTEXT.md). For the design rationale behind these choices, see [docs/adr/](docs/adr/).

## Quick start

**First time on this project (no `/hub` exists yet):**

```bash
node ~/.claude/skills/journal-hub/scripts/init-hub.mjs
```

Scaffolds `/hub/` atomically (staged + renamed), seeds state files, copies `rebuild-hub.mjs` and `lib/journal-format.mjs` into `hub/`, scaffolds `hub/prompts/` and the `/wave` slash command at `.claude/commands/wave.md`, and runs `rebuild-hub.mjs` once. Adds one-line pointer to `CLAUDE.md`.

**`/hub` already exists:**

```bash
node hub/rebuild-hub.mjs    # always start by refreshing
cat hub/HUB.md              # read full current state
```

Then follow the rules below.

## Before any work

1. Run `node hub/rebuild-hub.mjs`, read `HUB.md` fully — including the **Schema Warnings** section (drift in journal files surfaces there).
2. Check `hub/claims/` for an active **claim** on the **component** you'll touch. If a fresh claim (heartbeat <60 min) exists, pick different work or send an inbox message to the owner.
3. Pick a stable **agent ID** (lowercase, hyphenated) for this session.
4. **Bump your claim's `heartbeat:`** to the current ISO timestamp at the start of every turn before doing anything else (only applies once you've claimed something).

## Claiming work

Write `hub/claims/<your-agent-id>.md` from [templates/claim.md](templates/claim.md). Required header fields: `component`, `started`, `heartbeat`, `intent`.

You write only to `claims/<your-agent-id>.md`. Never touch another agent's claim. Delete your claim when paused or done.

## Updating component status

`hub/state/components.json` is the ONE shared mutable file. Rules:

- Read, modify only your claimed component's row, write back.
- Never modify a row you haven't claimed.
- If a clean update is impossible, log an inbox message instead.
- Valid states: `todo`, `in_progress`, `blocked`, `review`, `done`.
- Bump `updated` field to current ISO timestamp.

## Decisions (append-only)

Create `hub/decisions/<NNNN>-<ISO>-<agent-id>.md` where NNNN = next unused 4-digit number. Never edit or delete existing decision files. To reverse, write a new decision referencing the old number.

Copy [templates/decision.md](templates/decision.md). Required header fields: `date`, `author`, `status` (enum: `proposed | accepted | rejected | superseded`). Optional `affects:` — comma-separated component IDs the decision binds. Omit `affects:` for project-wide decisions.

## Questions

Create `hub/questions/Q<NNNN>-<slug>.md` from [templates/question.md](templates/question.md). Required header: `asked-by`, `asked-at`, `status` (enum: `open | answered`).

To answer: fill the `## Answer` body section AND change `status: open` → `status: answered`. Never edit the question text or the header fields other than `status`. Never delete a question file.

Questions are **slug-addressed** so other journal files can cite them (e.g. a decision referencing `Q0042-postgres-choice`). See [ADR-0001](docs/adr/0001-keep-question-and-inbox-separate.md).

## Inbox messages

Create `hub/inbox/<ISO>-<from>-<to>.md` from [templates/inbox.md](templates/inbox.md). One message per file. Never edit after writing — send a new message to correct.

Required header: `from`, `to`. Optional `re:` — filename (without `.md`) of the message being replied to. Threaded replies render grouped in HUB.md.

## Schema warnings

Every rollup, `rebuild-hub.mjs` validates each journal file against its schema. Drift surfaces in the **Schema Warnings** section of `HUB.md`:

- `missing required field: heartbeat` — claim file is incomplete; the claiming agent should fix.
- `field status="???" not in ["open","answered"]` — typo or enum drift.
- `affects references unknown component(s): foo` — decision points at a component ID not in `components.json`.
- `unknown field: bar` — header has a field not in the schema; likely typo.

Validation is **detection-only**. It does not gate writes. See [ADR-0003](docs/adr/0003-strict-schema-parsing-detection-only.md).

## Build waves

Multi-agent builds run in numbered "waves" — each wave is one or more agents working in parallel against a frozen set of decisions. Each wave has a self-contained kickoff prompt at `hub/prompts/wave-<id>.md`.

A fresh `claude` session starts the wave with the project slash command `/wave <id>` (e.g. `/wave 0`, `/wave 1a`, `/wave 2`). The command body is a single inline reference to `hub/prompts/wave-$ARGUMENTS.md`, so the matching prompt file becomes the agent's first message.

Typical layout:

- **Wave 0** — scaffold. Run alone first; sets up shared infra.
- **Wave 1** — components in parallel terminals. Each agent claims one or more component rows, builds, releases the claim, leaves the row at `state: "review"`.
- **Wave 2** — integration. Single agent wires the Wave 1 components, runs end-to-end, flips rows to `state: "done"`.

Wave kickoff prompts also carry the **wave contract** — what each wave's agent must hand off to peers or downstream waves. Contracts live in wave prompts, not in `components.json`. See [ADR-0002](docs/adr/0002-wave-contracts-in-wave-prompts.md).

Coordinator sessions (whether a human or a dedicated agent) watch `hub/questions/`, `hub/inbox/`, `hub/claims/`, and `hub/state/components.json` between waves — they do not write component code themselves.

Prompt-file conventions and templates:

- `hub/prompts/README.md` — project-local wave-order doc, scaffolded from `templates/prompts-README.md`.
- `.claude/commands/wave.md` — slash-command body, scaffolded from `templates/wave-command.md`.

If your project already had a `/wave` command before running `init-hub.mjs`, the scaffolder leaves it alone — overwrite only by explicit user request.

## After every change

```bash
node hub/rebuild-hub.mjs
```

`HUB.md` is the human's view. Keep it current.

## Hard rules

Write only to:
- `claims/<your-id>.md` (including bumping your own `heartbeat:`)
- new files in `decisions/`, `inbox/`, `questions/`
- the `## Answer` body of an existing question (and its `status:` field)
- the single row you own in `components.json`

Never write to:
- another agent's claim file
- any existing decision (append a new one to reverse)
- any existing inbox message (send a new one to correct)
- question text or non-`status` header fields
- `state/north-star.md` (human-edited)
- `HUB.md` (generated)

All timestamps ISO 8601 UTC. Agent IDs lowercase, hyphenated, stable across session. Header keys lowercase-hyphenated; one `key: value` per line.

## See also

- [CONTEXT.md](CONTEXT.md) — domain glossary, relationships, ambiguities resolved.
- [docs/adr/](docs/adr/) — architecture decision records for the journal pattern.
- [templates/README.md](templates/README.md) — index of all journal-file templates with required fields.
- `scripts/init-hub.mjs` — scaffolds `/hub`, `hub/prompts/`, `hub/lib/`, and `.claude/commands/wave.md`. Iterates `HUB_LAYOUT` from `lib/hub-structure.mjs`.
- `scripts/rebuild-hub.mjs` — source for `hub/rebuild-hub.mjs`. Thin orchestrator: load state, render markdown, write file.
- `scripts/lib/journal-format.mjs` — parses and validates journal files. Schemas-as-data. (Tests: `journal-format.test.mjs`, 32 cases.)
- `scripts/lib/hub-structure.mjs` — `HUB_LAYOUT` constant defining dirs / seeds / file copies. Init-only; not copied into project hub/. (Tests: `hub-structure.test.mjs`, 7 cases.)
- `scripts/lib/hub-state.mjs` — loads `/hub` from disk into a single enriched state object. All filesystem I/O for rollup lives here.
- `scripts/lib/hub-render.mjs` — pure `state → markdown` transform. `SECTIONS` table is local; adding a section is one renderer + one entry. (Tests: `hub-render.test.mjs`, 19 cases.)

# Kickoff prompts

Paste-and-go prompts for each agent in this project's build. Run via
`/wave <id>` in a fresh `claude` session, which inlines the matching
`wave-<id>.md` file.

## Order

Edit this list to reflect your project's wave plan. Typical pattern:

1. **Wave 0 — scaffold.** Run alone first. Sets up shared infra all
   downstream agents depend on.
2. **Wave 1 — components in parallel.** One terminal per agent. All must
   finish (rows at `state: "review"`, claims released) before integration.
3. **Wave 2 — integration.** Single agent wires the components together.

Add files as `wave-<id>.md` (e.g. `wave-0-scaffold.md`,
`wave-1a-name.md`, `wave-2-integration.md`). The `/wave` command inlines
whatever filename matches `wave-<arg>.md`.

## How to use one

```bash
cd <project-root>
claude
```

Then in the new session: `/wave 0` (or `1a`, `2`, etc.). The prompt is
loaded as your first message — no need to paste.

## Prompt-file conventions

Each `wave-<id>.md` should be self-contained — it must tell the agent:

- What to read first (typically the decisions file capturing scope).
- Which component(s) to claim (one row per `components.json` entry, OR a
  multi-row claim when components are tightly coupled).
- What to build (files in scope), and what NOT to touch (file ownership
  boundaries with peer waves).
- Output contract (function signatures, data shapes, named exports peers
  rely on).
- How to hand off (write a decision file, release the claim, flip the
  component row to `state: "review"`).

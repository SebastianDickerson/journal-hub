# Journal-file templates

Each template is a **canonical parseable example** of one journal-file type.
Copy, fill in your values, drop in the right directory. The header format
(lowercase-hyphenated keys, one per line) is enforced at rollup time by
`hub/rebuild-hub.mjs` — drift surfaces as a warning in `HUB.md`.

See ADR-0003 for why these are detection-checked schemas rather than loose
prose.

## Files

| Template | Used by | Lives in | Required header | Optional header |
|---|---|---|---|---|
| [claim.md](claim.md) | An agent claiming work | `hub/claims/<agent-id>.md` | `component`, `started`, `heartbeat`, `intent` | — |
| [decision.md](decision.md) | An agent recording a binding choice | `hub/decisions/<NNNN>-<ISO>-<agent-id>.md` | `date`, `author`, `status` | `affects` |
| [question.md](question.md) | An agent asking for input | `hub/questions/Q<NNNN>-<slug>.md` | `asked-by`, `asked-at`, `status` | — |
| [inbox.md](inbox.md) | An agent messaging a peer or all | `hub/inbox/<ISO>-<from>-<to>.md` | `from`, `to` | `re` |

## Conventions

- All timestamps **ISO-8601 UTC** (e.g. `2026-05-28T12:00:00Z`).
- All agent IDs **lowercase-hyphenated**, stable across the agent's session.
- Header keys are **lowercase-hyphenated** (`asked-by`, not `Asked by`).
- Header values are **single-line**; multi-line content goes in the body.
- `status` enums: decisions = `proposed | accepted | rejected | superseded`;
  questions = `open | answered`.
- `affects` value is a **comma-separated list of component IDs** from
  `state/components.json`. Omit the field entirely if the decision binds
  all components.
- `re` value is the **filename of the message being replied to**, without
  the `.md` extension.

## Heartbeat ritual

Every turn an agent makes, it bumps its claim's `heartbeat:` to the current
ISO timestamp before doing anything else. Stale claims (>60 min since
heartbeat) render with a ⚠ marker in HUB.md so peers can take over.

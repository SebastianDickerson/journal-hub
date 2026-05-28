// Pure transform: state → HUB.md markdown string. No filesystem access.
// State loaded by lib/hub-state.mjs; see that file for shape.
//
// Section order is the SECTIONS table below. Adding a section = add a
// renderer function and append to the table.

import { isStale } from "./journal-format.mjs";

export function renderHub(state) {
  const out = [];
  out.push("# HUB\n");
  out.push("> Generated file. Do not edit by hand. Run `node hub/rebuild-hub.mjs` to refresh.\n");
  for (const section of SECTIONS) {
    out.push(...section(state));
  }
  out.push(`---\nGenerated ${state.nowISO}. Do not edit by hand. Run \`node hub/rebuild-hub.mjs\` to refresh.\n`);
  return out.join("\n");
}

const SECTIONS = [
  renderNorthStar,
  renderOpenQuestions,
  renderComponents,
  renderActiveClaims,
  renderDecisions,
  renderAnsweredQuestions,
  renderInbox,
  renderDriftWarnings,
];

// ─── Section renderers ─────────────────────────────────────────────────────

function renderNorthStar(state) {
  return ["## North Star\n", state.northStar + "\n"];
}

function renderOpenQuestions(state) {
  const open = state.journals.question
    .filter(q => q.header.status === "open")
    .sort((a, b) => a.filename.localeCompare(b.filename)); // oldest first
  return renderJournalSection("Open Questions", open);
}

function renderAnsweredQuestions(state) {
  const answered = state.journals.question.filter(q => q.header.status !== "open");
  return renderJournalSection("Answered Questions", answered);
}

function renderComponents(state) {
  const lines = ["## Component Status\n"];
  if (state.components.error) {
    lines.push(`_(components.json parse error: ${state.components.error})_\n`);
    return lines;
  }
  const items = state.components.items;
  if (items.length === 0) {
    lines.push("_(no components)_\n");
    return lines;
  }
  lines.push("| ID | Name | State | Owner | Updated | Notes |");
  lines.push("|---|---|---|---|---|---|");
  for (const c of items) {
    lines.push(`| ${c.id} | ${c.name} | ${c.state} | ${c.owner ?? "—"} | ${c.updated ?? "—"} | ${(c.notes ?? "").replace(/\n/g, " ")} |`);
  }
  lines.push("");
  return lines;
}

function renderActiveClaims(state) {
  const lines = ["## Active Claims\n"];
  if (state.journals.claim.length === 0) {
    lines.push("_(none)_\n");
    return lines;
  }
  for (const c of state.journals.claim) {
    // Missing heartbeat counts as stale — an unmonitored claim is effectively dead.
    const stale = !c.header.heartbeat || isStale(c.header.heartbeat, state.nowMs);
    const marker = stale ? " ⚠ stale" : "";
    lines.push(`### ${c.filename}${marker}`);
    lines.push("```");
    lines.push(formatHeader(c.header));
    lines.push("```\n");
  }
  return lines;
}

function renderDecisions(state) {
  const lines = ["## Decision Log\n"];
  if (state.journals.decision.length === 0) {
    lines.push("_(none)_\n");
    return lines;
  }
  for (const d of state.journals.decision) {
    const scope = d.header.affects ? ` _(affects: ${d.header.affects})_` : "";
    lines.push(`### ${d.filename}${scope}`);
    lines.push("```");
    lines.push(formatHeader(d.header));
    lines.push("```");
    if (d.body.trim()) lines.push(demoteHeadings(d.body.trim()));
    lines.push("");
  }
  return lines;
}

function renderInbox(state) {
  const lines = [`## Recent Inbox (${Math.min(state.journals.inbox.length, 20)})\n`];
  const recent = state.journals.inbox.slice(-20).reverse();
  if (recent.length === 0) {
    lines.push("_(none)_\n");
    return lines;
  }
  for (const m of recent) {
    const thread = m.header.re ? ` _(re: ${m.header.re})_` : "";
    lines.push(`### ${m.filename}${thread}`);
    lines.push("```");
    lines.push(formatHeader(m.header));
    lines.push("```");
    if (m.body.trim()) lines.push(demoteHeadings(m.body.trim()));
    lines.push("");
  }
  return lines;
}

function renderDriftWarnings(state) {
  const all = [];
  for (const [type, records] of Object.entries(state.journals)) {
    for (const r of records) {
      if (r.issues.length > 0) all.push({ type, filename: r.filename, issues: r.issues });
    }
  }
  if (all.length === 0) {
    return ["## Schema Warnings\n", "_(none — all journal files valid)_\n"];
  }
  const lines = ["## Schema Warnings\n"];
  for (const w of all) {
    lines.push(`- **${w.type}/${w.filename}** — ${w.issues.join("; ")}`);
  }
  lines.push("");
  return lines;
}

// ─── Helpers ────────────────────────────────────────────────────────────────

function renderJournalSection(title, records) {
  const lines = [`## ${title}\n`];
  if (records.length === 0) {
    lines.push("_(none)_\n");
    return lines;
  }
  for (const r of records) {
    lines.push(`### ${r.filename}`);
    lines.push("```");
    lines.push(formatHeader(r.header));
    lines.push("```");
    if (r.body.trim()) lines.push(demoteHeadings(r.body.trim()));
    lines.push("");
  }
  return lines;
}

function formatHeader(header) {
  return Object.entries(header).map(([k, v]) => `${k}: ${v}`).join("\n");
}

// Demote markdown headings (#..##### → ##..######) so journal-file body
// headings don't collide with HUB.md's own structural H2 sections.
function demoteHeadings(text) {
  return text.replace(/^(#{1,5}) /gm, "#$1 ");
}

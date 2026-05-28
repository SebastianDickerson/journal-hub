// Unit tests for hub-render.mjs. Pure function, hand-built state fixtures.
// Run with: node scripts/lib/hub-render.test.mjs

import { test } from "node:test";
import assert from "node:assert/strict";
import { renderHub } from "./hub-render.mjs";

function makeState(overrides = {}) {
  return {
    nowISO: "2026-05-28T00:00:00Z",
    nowMs: Date.parse("2026-05-28T00:00:00Z"),
    northStar: "_(missing)_",
    components: { items: [], error: null },
    journals: { claim: [], decision: [], question: [], inbox: [] },
    ...overrides,
  };
}

// ─── Structural ────────────────────────────────────────────────────────────

test("renderHub: empty state has all expected H2 sections", () => {
  const out = renderHub(makeState());
  for (const heading of [
    "## North Star",
    "## Open Questions",
    "## Component Status",
    "## Active Claims",
    "## Decision Log",
    "## Answered Questions",
    "## Recent Inbox",
    "## Schema Warnings",
  ]) {
    assert.match(out, new RegExp(heading.replace(/[()]/g, ".")));
  }
});

test("renderHub: footer includes nowISO", () => {
  const out = renderHub(makeState({ nowISO: "2026-05-28T12:34:56Z" }));
  assert.match(out, /Generated 2026-05-28T12:34:56Z/);
});

test("renderHub: open questions appear BEFORE components", () => {
  const out = renderHub(makeState());
  assert.ok(out.indexOf("## Open Questions") < out.indexOf("## Component Status"));
});

// ─── Questions ─────────────────────────────────────────────────────────────

test("renderHub: open questions sorted oldest first by filename", () => {
  const out = renderHub(makeState({
    journals: {
      claim: [], decision: [], inbox: [],
      question: [
        { filename: "Q0002-zeta.md", header: { status: "open" }, body: "", issues: [] },
        { filename: "Q0001-alpha.md", header: { status: "open" }, body: "", issues: [] },
      ],
    },
  }));
  const i1 = out.indexOf("Q0001-alpha.md");
  const i2 = out.indexOf("Q0002-zeta.md");
  assert.ok(i1 > 0 && i2 > i1, "Q0001 should appear before Q0002");
});

test("renderHub: answered questions in separate section", () => {
  const out = renderHub(makeState({
    journals: {
      claim: [], decision: [], inbox: [],
      question: [
        { filename: "Q0001-x.md", header: { status: "answered" }, body: "ans", issues: [] },
      ],
    },
  }));
  // Split on H2 boundaries so we can inspect section contents independently.
  const sections = out.split(/^## /m);
  const open = sections.find(s => s.startsWith("Open Questions"));
  const answered = sections.find(s => s.startsWith("Answered Questions"));
  assert.ok(!open.includes("Q0001-x.md"), "open section should not contain answered Q");
  assert.ok(answered.includes("Q0001-x.md"), "answered section should contain Q");
});

// ─── Claims ────────────────────────────────────────────────────────────────

test("renderHub: stale claim gets marker", () => {
  const out = renderHub(makeState({
    nowMs: Date.parse("2026-05-28T05:00:00Z"),
    journals: {
      claim: [
        { filename: "alice.md", header: { heartbeat: "2026-05-28T01:00:00Z" }, body: "", issues: [] },
      ],
      decision: [], question: [], inbox: [],
    },
  }));
  assert.match(out, /alice\.md ⚠ stale/);
});

test("renderHub: missing heartbeat = stale", () => {
  const out = renderHub(makeState({
    journals: {
      claim: [{ filename: "ghost.md", header: {}, body: "", issues: [] }],
      decision: [], question: [], inbox: [],
    },
  }));
  assert.match(out, /ghost\.md ⚠ stale/);
});

test("renderHub: fresh claim not marked stale", () => {
  const out = renderHub(makeState({
    nowMs: Date.parse("2026-05-28T05:00:00Z"),
    journals: {
      claim: [
        { filename: "alice.md", header: { heartbeat: "2026-05-28T04:55:00Z" }, body: "", issues: [] },
      ],
      decision: [], question: [], inbox: [],
    },
  }));
  assert.doesNotMatch(out, /alice\.md ⚠ stale/);
});

// ─── Decisions ─────────────────────────────────────────────────────────────

test("renderHub: decision affects renders as scope tag in heading", () => {
  const out = renderHub(makeState({
    journals: {
      decision: [{ filename: "d.md", header: { affects: "a, b" }, body: "", issues: [] }],
      claim: [], question: [], inbox: [],
    },
  }));
  assert.match(out, /d\.md _\(affects: a, b\)_/);
});

test("renderHub: decision without affects has no scope tag", () => {
  const out = renderHub(makeState({
    journals: {
      decision: [{ filename: "d.md", header: { status: "accepted" }, body: "", issues: [] }],
      claim: [], question: [], inbox: [],
    },
  }));
  assert.doesNotMatch(out, /d\.md _\(affects/);
});

// ─── Inbox ─────────────────────────────────────────────────────────────────

test("renderHub: inbox re renders as thread tag", () => {
  const out = renderHub(makeState({
    journals: {
      inbox: [{ filename: "msg.md", header: { re: "earlier" }, body: "", issues: [] }],
      claim: [], decision: [], question: [],
    },
  }));
  assert.match(out, /msg\.md _\(re: earlier\)_/);
});

test("renderHub: inbox count reflects journal length", () => {
  const out = renderHub(makeState({
    journals: {
      inbox: [
        { filename: "a.md", header: {}, body: "", issues: [] },
        { filename: "b.md", header: {}, body: "", issues: [] },
      ],
      claim: [], decision: [], question: [],
    },
  }));
  assert.match(out, /Recent Inbox \(2\)/);
});

test("renderHub: inbox count capped at 20 even for more entries", () => {
  const many = Array.from({ length: 25 }, (_, i) => ({
    filename: `${String(i).padStart(2, "0")}.md`, header: {}, body: "", issues: [],
  }));
  const out = renderHub(makeState({
    journals: { inbox: many, claim: [], decision: [], question: [] },
  }));
  assert.match(out, /Recent Inbox \(20\)/);
});

// ─── Components ────────────────────────────────────────────────────────────

test("renderHub: components parse error rendered", () => {
  const out = renderHub(makeState({
    components: { items: [], error: "Unexpected token" },
  }));
  assert.match(out, /components\.json parse error: Unexpected token/);
});

test("renderHub: components table renders rows", () => {
  const out = renderHub(makeState({
    components: {
      items: [{ id: "auth", name: "Auth", state: "todo", owner: null, updated: "x", notes: "n" }],
      error: null,
    },
  }));
  assert.match(out, /\| auth \| Auth \| todo \| — \| x \| n \|/);
});

// ─── Drift warnings ────────────────────────────────────────────────────────

test("renderHub: drift warnings list issues", () => {
  const out = renderHub(makeState({
    journals: {
      claim: [
        { filename: "broken.md", header: {}, body: "",
          issues: ["missing required field: component", "missing required field: heartbeat"] },
      ],
      decision: [], question: [], inbox: [],
    },
  }));
  assert.match(out, /claim\/broken\.md/);
  assert.match(out, /missing required field: component/);
  assert.match(out, /missing required field: heartbeat/);
});

test("renderHub: no warnings = explicit none message", () => {
  const out = renderHub(makeState());
  assert.match(out, /_\(none — all journal files valid\)_/);
});

// ─── Body heading demotion ─────────────────────────────────────────────────

test("renderHub: body H2 headings demoted to H3", () => {
  const out = renderHub(makeState({
    journals: {
      decision: [
        { filename: "d.md", header: {}, body: "## Context\nsome text", issues: [] },
      ],
      claim: [], question: [], inbox: [],
    },
  }));
  assert.match(out, /### Context/);
  // Body's H2 should NOT appear as a standalone H2 (would collide with HUB structure).
  assert.doesNotMatch(out, /^## Context$/m);
});

test("renderHub: body H1 headings demoted to H2", () => {
  // H1 in a body is unusual but should still demote — outcome lands at H2
  // which is the section-heading level. Acceptable; bodies shouldn't use H1.
  const out = renderHub(makeState({
    journals: {
      inbox: [{ filename: "m.md", header: {}, body: "# Big\ntext", issues: [] }],
      claim: [], decision: [], question: [],
    },
  }));
  assert.match(out, /## Big/);
});

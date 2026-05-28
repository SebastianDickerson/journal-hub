// Unit tests for hub-state.mjs. Uses temp fixture directories so the loader
// runs against real filesystem state — same way it'll run in production.
// Run with: node scripts/lib/hub-state.test.mjs

import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync, mkdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { loadState } from "./hub-state.mjs";

// Build a minimal hub fixture with standard dirs created. Caller adds files
// via the `setup(root)` callback. Returns the fixture root path.
function makeFixture(setup = () => {}) {
  const root = mkdtempSync(join(tmpdir(), "jh-state-"));
  for (const dir of ["state", "claims", "decisions", "questions", "inbox"]) {
    mkdirSync(join(root, dir), { recursive: true });
  }
  setup(root);
  return root;
}

function cleanup(root) {
  rmSync(root, { recursive: true, force: true });
}

// ─── Top-level shape ───────────────────────────────────────────────────────

test("loadState: returns expected shape with empty hub", () => {
  const root = makeFixture();
  try {
    const state = loadState(root);
    assert.ok(state.nowISO);
    assert.equal(typeof state.nowMs, "number");
    assert.equal(state.northStar, "_(missing state/north-star.md)_");
    assert.deepEqual(state.components, { items: [], error: null });
    assert.deepEqual(state.journals, { claim: [], decision: [], question: [], inbox: [] });
  } finally { cleanup(root); }
});

test("loadState: nowISO and nowMs derive from provided Date", () => {
  const root = makeFixture();
  try {
    const fixedNow = new Date("2026-05-28T12:34:56Z");
    const state = loadState(root, fixedNow);
    assert.equal(state.nowISO, "2026-05-28T12:34:56.000Z");
    assert.equal(state.nowMs, fixedNow.getTime());
  } finally { cleanup(root); }
});

// ─── North star ────────────────────────────────────────────────────────────

test("loadState: reads existing north-star.md", () => {
  const root = makeFixture(r => {
    writeFileSync(join(r, "state/north-star.md"), "Build the thing.\n");
  });
  try {
    const state = loadState(root);
    assert.match(state.northStar, /Build the thing/);
  } finally { cleanup(root); }
});

test("loadState: missing north-star.md falls back to placeholder", () => {
  const root = makeFixture();
  try {
    assert.match(loadState(root).northStar, /missing state\/north-star\.md/);
  } finally { cleanup(root); }
});

// ─── Components ────────────────────────────────────────────────────────────

test("loadState: parses components.json into items", () => {
  const root = makeFixture(r => {
    writeFileSync(join(r, "state/components.json"),
      JSON.stringify([{ id: "auth", name: "Auth", state: "todo" }]));
  });
  try {
    const state = loadState(root);
    assert.equal(state.components.error, null);
    assert.equal(state.components.items.length, 1);
    assert.equal(state.components.items[0].id, "auth");
  } finally { cleanup(root); }
});

test("loadState: malformed components.json captures error, items empty", () => {
  const root = makeFixture(r => {
    writeFileSync(join(r, "state/components.json"), "{ not valid json");
  });
  try {
    const state = loadState(root);
    assert.deepEqual(state.components.items, []);
    assert.ok(state.components.error);
    assert.match(state.components.error, /JSON/i);
  } finally { cleanup(root); }
});

test("loadState: missing components.json defaults to empty items", () => {
  const root = makeFixture();
  try {
    const state = loadState(root);
    assert.deepEqual(state.components, { items: [], error: null });
  } finally { cleanup(root); }
});

// ─── Journals ──────────────────────────────────────────────────────────────

test("loadState: claim file parsed with header, body, no issues", () => {
  const root = makeFixture(r => {
    writeFileSync(join(r, "claims/alice.md"),
      "component: auth\nstarted: 2026-05-28T00:00:00Z\nheartbeat: 2026-05-28T00:00:00Z\nintent: build it\n");
  });
  try {
    const state = loadState(root);
    assert.equal(state.journals.claim.length, 1);
    const c = state.journals.claim[0];
    assert.equal(c.filename, "alice.md");
    assert.equal(c.header.component, "auth");
    assert.equal(c.header.intent, "build it");
    assert.deepEqual(c.issues, []);
  } finally { cleanup(root); }
});

test("loadState: claim missing required field surfaces in issues", () => {
  const root = makeFixture(r => {
    writeFileSync(join(r, "claims/broken.md"),
      "component: auth\nintent: missing heartbeat and started\n");
  });
  try {
    const state = loadState(root);
    const c = state.journals.claim[0];
    assert.ok(c.issues.some(i => i.includes("missing required field: started")));
    assert.ok(c.issues.some(i => i.includes("missing required field: heartbeat")));
  } finally { cleanup(root); }
});

test("loadState: journal files sorted alphabetically", () => {
  const root = makeFixture(r => {
    writeFileSync(join(r, "claims/zelda.md"), "component: a\nstarted: x\nheartbeat: y\nintent: z\n");
    writeFileSync(join(r, "claims/alice.md"), "component: a\nstarted: x\nheartbeat: y\nintent: z\n");
  });
  try {
    const names = loadState(root).journals.claim.map(c => c.filename);
    assert.deepEqual(names, ["alice.md", "zelda.md"]);
  } finally { cleanup(root); }
});

test("loadState: non-.md files in journal dir are ignored", () => {
  const root = makeFixture(r => {
    writeFileSync(join(r, "claims/.gitkeep"), "");
    writeFileSync(join(r, "claims/notes.txt"), "ignore me");
  });
  try {
    assert.deepEqual(loadState(root).journals.claim, []);
  } finally { cleanup(root); }
});

test("loadState: missing journal subdir treated as empty", () => {
  const root = mkdtempSync(join(tmpdir(), "jh-state-")); // no subdirs created
  try {
    const state = loadState(root);
    assert.deepEqual(state.journals.claim, []);
    assert.deepEqual(state.journals.decision, []);
    assert.deepEqual(state.journals.question, []);
    assert.deepEqual(state.journals.inbox, []);
  } finally { cleanup(root); }
});

test("loadState: all four journal types loaded", () => {
  const root = makeFixture(r => {
    writeFileSync(join(r, "claims/c.md"), "component: a\nstarted: x\nheartbeat: y\nintent: z\n");
    writeFileSync(join(r, "decisions/d.md"), "date: x\nauthor: y\nstatus: accepted\n");
    writeFileSync(join(r, "questions/q.md"), "asked-by: a\nasked-at: x\nstatus: open\n");
    writeFileSync(join(r, "inbox/i.md"), "from: a\nto: b\n");
  });
  try {
    const j = loadState(root).journals;
    assert.equal(j.claim.length, 1);
    assert.equal(j.decision.length, 1);
    assert.equal(j.question.length, 1);
    assert.equal(j.inbox.length, 1);
  } finally { cleanup(root); }
});

// ─── affects-scope enrichment (tested indirectly via loadState) ────────────

test("loadState: decision with affects=unknown gets drift issue", () => {
  const root = makeFixture(r => {
    writeFileSync(join(r, "state/components.json"),
      JSON.stringify([{ id: "auth" }]));
    writeFileSync(join(r, "decisions/d.md"),
      "date: x\nauthor: y\nstatus: accepted\naffects: auth, ghost\n");
  });
  try {
    const d = loadState(root).journals.decision[0];
    assert.ok(d.issues.some(i => i.includes("affects references unknown component(s): ghost")));
  } finally { cleanup(root); }
});

test("loadState: decision with affects=known has no drift issue", () => {
  const root = makeFixture(r => {
    writeFileSync(join(r, "state/components.json"),
      JSON.stringify([{ id: "auth" }, { id: "billing" }]));
    writeFileSync(join(r, "decisions/d.md"),
      "date: x\nauthor: y\nstatus: accepted\naffects: auth, billing\n");
  });
  try {
    const d = loadState(root).journals.decision[0];
    assert.equal(d.issues.filter(i => i.includes("affects")).length, 0);
  } finally { cleanup(root); }
});

test("loadState: decision without affects field skipped by enrichment", () => {
  const root = makeFixture(r => {
    writeFileSync(join(r, "state/components.json"), JSON.stringify([]));
    writeFileSync(join(r, "decisions/d.md"),
      "date: x\nauthor: y\nstatus: accepted\n");
  });
  try {
    const d = loadState(root).journals.decision[0];
    assert.equal(d.issues.filter(i => i.includes("affects")).length, 0);
  } finally { cleanup(root); }
});

test("loadState: affects value trims whitespace around component IDs", () => {
  const root = makeFixture(r => {
    writeFileSync(join(r, "state/components.json"),
      JSON.stringify([{ id: "auth" }]));
    writeFileSync(join(r, "decisions/d.md"),
      "date: x\nauthor: y\nstatus: accepted\naffects:   auth  ,   ghost  \n");
  });
  try {
    const d = loadState(root).journals.decision[0];
    const driftMsg = d.issues.find(i => i.includes("affects references unknown"));
    assert.ok(driftMsg);
    assert.match(driftMsg, /ghost/);
    assert.doesNotMatch(driftMsg, /auth/);
  } finally { cleanup(root); }
});

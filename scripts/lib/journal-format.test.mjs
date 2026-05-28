// Unit tests for journal-format.mjs. No external deps — uses node:test (built-in).
//
// Run with:    node scripts/lib/journal-format.test.mjs
// (Node 18+ also: node --test scripts/lib/journal-format.test.mjs)
// Node 16's --test flag wraps the file as a single test; direct invocation
// expands subtests in TAP output.

import { test } from "node:test";
import assert from "node:assert/strict";
import { parseJournal, validate, render, isStale, SCHEMAS } from "./journal-format.mjs";

// ─── parseJournal ──────────────────────────────────────────────────────────

test("parseJournal: empty input", () => {
  const { header, body } = parseJournal("");
  assert.deepEqual(header, {});
  assert.equal(body, "");
});

test("parseJournal: header only, no body", () => {
  const { header, body } = parseJournal("foo: bar\nbaz: qux");
  assert.deepEqual(header, { foo: "bar", baz: "qux" });
  assert.equal(body, "");
});

test("parseJournal: header + blank line + body", () => {
  const { header, body } = parseJournal("foo: bar\n\nbody starts here");
  assert.deepEqual(header, { foo: "bar" });
  assert.match(body, /body starts here/);
});

test("parseJournal: header + --- separator + body", () => {
  const { header, body } = parseJournal("from: a\nto: b\n---\nmessage");
  assert.deepEqual(header, { from: "a", to: "b" });
  assert.match(body, /^---\nmessage/);
});

test("parseJournal: leading # heading and blank lines skipped", () => {
  const text = "# Decision: title\n\ndate: 2026-05-28\nauthor: alice";
  const { header } = parseJournal(text);
  assert.deepEqual(header, { date: "2026-05-28", author: "alice" });
});

test("parseJournal: ## section heading ends header collection", () => {
  const { header, body } = parseJournal("foo: bar\n## Body\ncontent");
  assert.deepEqual(header, { foo: "bar" });
  assert.match(body, /## Body/);
});

test("parseJournal: uppercase key not matched, terminates header", () => {
  const { header, body } = parseJournal("foo: bar\nBaz: qux");
  assert.deepEqual(header, { foo: "bar" });
  assert.match(body, /Baz: qux/);
});

test("parseJournal: hyphenated keys accepted", () => {
  const { header } = parseJournal("asked-by: alice\nasked-at: 2026-05-28");
  assert.deepEqual(header, { "asked-by": "alice", "asked-at": "2026-05-28" });
});

test("parseJournal: value with colons preserved", () => {
  const { header } = parseJournal("started: 2026-05-28T12:00:00Z");
  assert.equal(header.started, "2026-05-28T12:00:00Z");
});

test("parseJournal: value trimmed of surrounding whitespace", () => {
  const { header } = parseJournal("intent:   build it   ");
  assert.equal(header.intent, "build it");
});

// ─── validate ──────────────────────────────────────────────────────────────

test("validate: clean claim returns no issues", () => {
  const issues = validate("claim", {
    component: "auth",
    started: "2026-05-28T00:00:00Z",
    heartbeat: "2026-05-28T00:00:00Z",
    intent: "build it",
  });
  assert.deepEqual(issues, []);
});

test("validate: claim missing heartbeat flagged", () => {
  const issues = validate("claim", {
    component: "auth",
    started: "2026-05-28T00:00:00Z",
    intent: "build it",
  });
  assert.deepEqual(issues, ["missing required field: heartbeat"]);
});

test("validate: empty string treated as missing", () => {
  const issues = validate("claim", {
    component: "auth",
    started: "x",
    heartbeat: "x",
    intent: "",
  });
  assert.deepEqual(issues, ["missing required field: intent"]);
});

test("validate: unknown field flagged", () => {
  const issues = validate("claim", {
    component: "auth", started: "x", heartbeat: "x", intent: "y",
    bogus: "z",
  });
  assert.deepEqual(issues, ["unknown field: bogus"]);
});

test("validate: question bad status enum value", () => {
  const issues = validate("question", {
    "asked-by": "alice",
    "asked-at": "x",
    status: "pending",
  });
  assert.equal(issues.length, 1);
  assert.match(issues[0], /status="pending" not in/);
});

test("validate: decision with optional affects accepted", () => {
  const issues = validate("decision", {
    date: "x", author: "y", status: "accepted", affects: "a, b",
  });
  assert.deepEqual(issues, []);
});

test("validate: decision without optional affects accepted", () => {
  const issues = validate("decision", {
    date: "x", author: "y", status: "accepted",
  });
  assert.deepEqual(issues, []);
});

test("validate: inbox optional re accepted", () => {
  const issues = validate("inbox", { from: "a", to: "b", re: "x" });
  assert.deepEqual(issues, []);
});

test("validate: unknown journal type", () => {
  const issues = validate("nonsense", {});
  assert.deepEqual(issues, ["unknown journal type: nonsense"]);
});

test("validate: multiple issues accumulated", () => {
  const issues = validate("question", {
    "asked-by": "alice",
    status: "weird",
    bonus: "x",
  });
  assert.equal(issues.length, 3); // missing asked-at, bad enum, unknown field
});

// ─── render ────────────────────────────────────────────────────────────────

test("render: roundtrips through parseJournal", () => {
  const original = {
    component: "auth",
    started: "2026-05-28T00:00:00Z",
    heartbeat: "2026-05-28T00:00:00Z",
    intent: "build it",
  };
  const { header } = parseJournal(render("claim", original));
  assert.deepEqual(header, original);
});

test("render: with body emits --- separator", () => {
  const text = render("inbox", { from: "a", to: "b" }, "hello");
  assert.match(text, /from: a\nto: b\n---\nhello\n/);
});

test("render: empty body skips separator", () => {
  const text = render("claim", {
    component: "x", started: "y", heartbeat: "z", intent: "w",
  }, "");
  assert.equal(text.includes("---"), false);
});

test("render: unknown type throws", () => {
  assert.throws(() => render("nonsense", {}));
});

test("render: skips fields not in schema", () => {
  const text = render("claim", {
    component: "x", started: "y", heartbeat: "z", intent: "w",
    bogus: "ignored",
  });
  assert.equal(text.includes("bogus"), false);
});

test("render: emits fields in schema-defined order", () => {
  // header passed with keys in reverse order; render should output in schema order.
  const text = render("claim", {
    intent: "w", heartbeat: "z", started: "y", component: "x",
  });
  const lines = text.trim().split("\n");
  assert.equal(lines[0], "component: x");
  assert.equal(lines[1], "started: y");
  assert.equal(lines[2], "heartbeat: z");
  assert.equal(lines[3], "intent: w");
});

// ─── isStale ───────────────────────────────────────────────────────────────

test("isStale: recent timestamp not stale", () => {
  const recent = new Date(Date.now() - 60_000).toISOString();
  assert.equal(isStale(recent), false);
});

test("isStale: old timestamp stale", () => {
  const old = new Date(Date.now() - 2 * 60 * 60 * 1000).toISOString();
  assert.equal(isStale(old), true);
});

test("isStale: unparseable string treated as stale", () => {
  assert.equal(isStale("not-a-date"), true);
});

test("isStale: explicit now arg", () => {
  const now = Date.parse("2026-05-28T05:00:00Z");
  assert.equal(isStale("2026-05-28T03:00:00Z", now), true);  // 2h before
  assert.equal(isStale("2026-05-28T04:30:00Z", now), false); // 30min before
});

test("isStale: exactly at 60-min threshold is not stale", () => {
  const now = Date.parse("2026-05-28T05:00:00Z");
  const exact = new Date(now - 60 * 60 * 1000).toISOString();
  assert.equal(isStale(exact, now), false); // > threshold, not >=
});

// ─── SCHEMAS sanity ────────────────────────────────────────────────────────

test("SCHEMAS: all four journal types defined", () => {
  assert.ok(SCHEMAS.claim);
  assert.ok(SCHEMAS.decision);
  assert.ok(SCHEMAS.question);
  assert.ok(SCHEMAS.inbox);
});

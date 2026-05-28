// Unit tests for hub-structure.mjs.
// Run with: node scripts/lib/hub-structure.test.mjs

import { test } from "node:test";
import assert from "node:assert/strict";
import { HUB_LAYOUT, resolveDynamicSeed } from "./hub-structure.mjs";

test("HUB_LAYOUT.dirs includes all expected directories", () => {
  for (const d of ["state", "claims", "decisions", "questions", "inbox", "prompts", "lib"]) {
    assert.ok(HUB_LAYOUT.dirs.includes(d), `missing dir: ${d}`);
  }
});

test("HUB_LAYOUT.gitkeepDirs are a subset of dirs", () => {
  for (const d of HUB_LAYOUT.gitkeepDirs) {
    assert.ok(HUB_LAYOUT.dirs.includes(d), `gitkeep dir ${d} not in dirs`);
  }
});

test("HUB_LAYOUT.seeds each have path and (content or dynamic)", () => {
  for (const s of HUB_LAYOUT.seeds) {
    assert.ok(s.path, "seed missing path");
    assert.ok(s.content !== undefined || s.dynamic !== undefined,
      `seed ${s.path} has neither content nor dynamic`);
  }
});

test("HUB_LAYOUT.copies each have from and to", () => {
  for (const c of HUB_LAYOUT.copies) {
    assert.ok(c.from, "copy missing from");
    assert.ok(c.to, "copy missing to");
  }
});

test("resolveDynamicSeed: components-seed produces parseable JSON", () => {
  const text = resolveDynamicSeed("components-seed", { now: "2026-05-28T00:00:00Z" });
  const data = JSON.parse(text);
  assert.ok(Array.isArray(data));
  assert.equal(data[0].id, "example-component");
  assert.equal(data[0].updated, "2026-05-28T00:00:00Z");
});

test("resolveDynamicSeed: unknown key throws", () => {
  assert.throws(() => resolveDynamicSeed("nonsense", {}), /unknown dynamic seed key/);
});

test("resolveDynamicSeed: every dynamic seed in HUB_LAYOUT resolves", () => {
  // Catches drift where a seed declares `dynamic: "foo"` but the dispatcher
  // doesn't know "foo".
  const ctx = { now: "2026-05-28T00:00:00Z" };
  for (const s of HUB_LAYOUT.seeds) {
    if (s.dynamic) {
      assert.doesNotThrow(() => resolveDynamicSeed(s.dynamic, ctx),
        `dynamic seed key "${s.dynamic}" (used by ${s.path}) does not resolve`);
    }
  }
});

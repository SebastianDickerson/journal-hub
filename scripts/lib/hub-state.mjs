// Load and enrich the hub's on-disk state into a single object suitable for
// pure rendering. All filesystem I/O lives here; nothing in hub-render.mjs
// touches disk.
//
// State shape (returned by loadState):
//   {
//     nowISO:     "2026-05-28T...",
//     nowMs:      <number>,
//     northStar:  "<markdown>",
//     components: { items: [...], error: null | "<parse error>" },
//     journals:   { claim: [...], decision: [...], question: [...], inbox: [...] },
//   }
// Each journal record: { filename, header, body, issues }.

import { readFileSync, readdirSync, existsSync } from "node:fs";
import { join } from "node:path";
import { parseJournal, validate } from "./journal-format.mjs";

const JOURNAL_DIRS = {
  claim: "claims",
  decision: "decisions",
  question: "questions",
  inbox: "inbox",
};

export function loadState(hubDir = "hub", now = new Date()) {
  const state = {
    nowISO: now.toISOString(),
    nowMs: now.getTime(),
    northStar: readSafe(join(hubDir, "state/north-star.md"), "_(missing state/north-star.md)_"),
    components: loadComponents(hubDir),
    journals: {},
  };
  for (const [type, subdir] of Object.entries(JOURNAL_DIRS)) {
    state.journals[type] = loadJournals(hubDir, subdir, type);
  }
  enrichDecisionsAffectsScope(state);
  return state;
}

function loadComponents(hubDir) {
  const text = readSafe(join(hubDir, "state/components.json"), "[]");
  try {
    return { items: JSON.parse(text), error: null };
  } catch (e) {
    return { items: [], error: e.message };
  }
}

function loadJournals(hubDir, subdir, type) {
  const dir = join(hubDir, subdir);
  if (!existsSync(dir)) return [];
  const files = readdirSync(dir)
    .filter(f => f.endsWith(".md") && !f.startsWith("."))
    .sort();
  return files.map(f => {
    const text = readSafe(join(dir, f));
    const { header, body } = parseJournal(text);
    const issues = validate(type, header);
    return { filename: f, header, body, issues };
  });
}

// Decisions may declare `affects: <id>, <id>`. Check each ID exists in
// components.json; flag unknowns as drift. Mutation is contained to this
// loader — render never modifies state.
function enrichDecisionsAffectsScope(state) {
  const componentIds = new Set(state.components.items.map(c => c.id));
  for (const d of state.journals.decision) {
    if (!d.header.affects) continue;
    const ids = d.header.affects.split(",").map(s => s.trim()).filter(Boolean);
    const unknown = ids.filter(id => !componentIds.has(id));
    if (unknown.length > 0) {
      d.issues.push(`affects references unknown component(s): ${unknown.join(", ")}`);
    }
  }
}

function readSafe(p, fallback = "") {
  try { return readFileSync(p, "utf8"); } catch { return fallback; }
}

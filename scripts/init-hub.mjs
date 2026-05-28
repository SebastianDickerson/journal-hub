#!/usr/bin/env node
// Scaffolds /hub at the current working directory.
// Run from project root: node ~/.claude/skills/journal-hub/scripts/init-hub.mjs
//
// Init is atomic for hub/: everything is staged in a sibling directory then
// renamed into place. If any staging step fails, staging is removed and no
// partial hub/ is left behind. Side effects outside hub/ (slash command,
// CLAUDE.md pointer) are idempotent and run after the rename succeeds.
//
// The shape of a hub on disk lives in lib/hub-structure.mjs (data, not code).

import {
  mkdirSync, writeFileSync, existsSync, copyFileSync, readFileSync,
  appendFileSync, renameSync, rmSync,
} from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { execSync } from "node:child_process";
import { HUB_LAYOUT, resolveDynamicSeed } from "./lib/hub-structure.mjs";

const __dirname = dirname(fileURLToPath(import.meta.url));
const HUB = "hub";
const now = new Date().toISOString();

if (existsSync(HUB)) {
  console.error(`Refusing to overwrite existing ${HUB}/. Delete it first if you really want a clean init.`);
  process.exit(1);
}

// 1. Idempotent slash command write (outside hub/, no rollback needed).
ensureWaveSlashCommand();

// 2. Stage hub/ atomically.
const staging = `.hub-staging-${process.pid}-${Date.now()}`;
try {
  scaffoldInto(staging);
  renameSync(staging, HUB);
} catch (e) {
  rmSync(staging, { recursive: true, force: true });
  console.error(`init failed during hub/ staging: ${e.message}`);
  process.exit(1);
}

// 3. CLAUDE.md pointer (only runs after hub/ exists).
appendClaudeMdPointer();

// 4. First rebuild. If it fails, hub/ still exists — print recovery hint.
try {
  execSync("node hub/rebuild-hub.mjs", { stdio: "inherit" });
} catch (e) {
  console.error(`\nhub/ scaffolded but first rebuild failed: ${e.message}`);
  console.error(`Fix the issue and run \`node hub/rebuild-hub.mjs\` to generate HUB.md.`);
  process.exit(1);
}

console.log(`\nHub initialized at ${HUB}/. Read hub/HUB.md.`);
console.log(`Wave kickoff: drop prompts into hub/prompts/wave-<id>.md and run \`/wave <id>\` in a fresh claude session.`);
console.log("Next agent handoff:");
console.log('  "Read the journal-hub skill before doing anything else. Claim your work in claims/<your_id>.md. Regenerate HUB.md after every change."');


// ─── Scaffold steps ─────────────────────────────────────────────────────────

function scaffoldInto(root) {
  // 1. Directories.
  mkdirSync(root);
  for (const d of HUB_LAYOUT.dirs) mkdirSync(join(root, d));

  // 2. .gitkeep for empty journal dirs.
  for (const sub of HUB_LAYOUT.gitkeepDirs) {
    writeFileSync(join(root, sub, ".gitkeep"), "");
  }

  // 3. Seeded files (static or dynamic).
  for (const seed of HUB_LAYOUT.seeds) {
    const content = seed.content ?? resolveDynamicSeed(seed.dynamic, { now });
    writeFileSync(join(root, seed.path), content);
  }

  // 4. Files copied from skill source.
  for (const copy of HUB_LAYOUT.copies) {
    copyFileSync(join(__dirname, copy.from), join(root, copy.to));
  }
}

function ensureWaveSlashCommand() {
  // Idempotent: only write if the project does not already have a /wave command.
  const commandsDir = join(".claude", "commands");
  const waveCommandPath = join(commandsDir, "wave.md");
  if (existsSync(waveCommandPath)) return;
  mkdirSync(commandsDir, { recursive: true });
  copyFileSync(
    join(__dirname, "..", "templates", "wave-command.md"),
    waveCommandPath
  );
}

function appendClaudeMdPointer() {
  const pointer = "This project uses the journal-hub skill for multi-agent coordination.\nBefore editing files or spawning subagents, consult that skill and follow\nits claim/decision/inbox conventions.\n";
  try {
    if (existsSync("CLAUDE.md")) {
      const body = readFileSync("CLAUDE.md", "utf8");
      if (!body.includes("journal-hub")) {
        appendFileSync("CLAUDE.md", `\n\n## Multi-agent coordination\n\n${pointer}`);
      }
    } else {
      writeFileSync("CLAUDE.md", `# Project notes\n\n## Multi-agent coordination\n\n${pointer}`);
    }
  } catch (e) {
    console.error(`\nhub/ scaffolded but CLAUDE.md pointer update failed: ${e.message}`);
    console.error(`Add this to CLAUDE.md manually:\n\n## Multi-agent coordination\n\n${pointer}`);
  }
}

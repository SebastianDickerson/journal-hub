#!/usr/bin/env node
// Scaffolds /hub at the current working directory.
// Run from project root: node ~/.claude/skills/journal-hub/scripts/init-hub.mjs

import { mkdirSync, writeFileSync, existsSync, copyFileSync, readFileSync, appendFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { execSync } from "node:child_process";

const __dirname = dirname(fileURLToPath(import.meta.url));
const HUB = "hub";
const now = new Date().toISOString();

if (existsSync(HUB)) {
  console.error(`Refusing to overwrite existing ${HUB}/. Delete it first if you really want a clean init.`);
  process.exit(1);
}

const dirs = [
  HUB,
  join(HUB, "state"),
  join(HUB, "claims"),
  join(HUB, "decisions"),
  join(HUB, "questions"),
  join(HUB, "inbox"),
  join(HUB, "prompts"),
];
for (const d of dirs) mkdirSync(d, { recursive: true });
for (const sub of ["claims", "decisions", "questions", "inbox"]) {
  writeFileSync(join(HUB, sub, ".gitkeep"), "");
}

// hub/prompts/README.md — convention doc for wave kickoff prompts.
copyFileSync(
  join(__dirname, "..", "templates", "prompts-README.md"),
  join(HUB, "prompts", "README.md")
);

// .claude/commands/wave.md — project slash command that inlines hub/prompts/wave-<arg>.md.
// Idempotent: only write if the project does not already have a /wave command.
const commandsDir = join(".claude", "commands");
const waveCommandPath = join(commandsDir, "wave.md");
if (!existsSync(waveCommandPath)) {
  mkdirSync(commandsDir, { recursive: true });
  copyFileSync(
    join(__dirname, "..", "templates", "wave-command.md"),
    waveCommandPath
  );
}

writeFileSync(
  join(HUB, "state/north-star.md"),
  "_(One paragraph from the project scope describing the goal. Human-edited only.)_\n"
);

writeFileSync(
  join(HUB, "state/components.json"),
  JSON.stringify(
    [
      {
        id: "example-component",
        name: "Example component — replace me",
        state: "todo",
        owner: null,
        updated: now,
        notes: "Edit state/components.json to list your real components.",
      },
    ],
    null,
    2
  ) + "\n"
);

writeFileSync(
  join(HUB, `decisions/0001-${now}-coordinator.md`),
  `# Decision: Hub initialized\nDate: ${now}\nAuthor: coordinator\nStatus: accepted\n\n## Context\nProject opted into the journal-hub coordination pattern.\n\n## Decision\nAdopt journal pattern: per-agent claims, append-only decisions, inbox messages, generated HUB.md.\n\n## Consequences\nAll agents must consult the journal-hub skill before editing files. Conflicts on shared state minimized to components.json row-level edits.\n`
);

copyFileSync(join(__dirname, "rebuild-hub.mjs"), join(HUB, "rebuild-hub.mjs"));

writeFileSync(
  join(HUB, "README.md"),
  `# Hub\n\nMulti-agent coordination via the journal pattern. See the \`journal-hub\` skill for the full ruleset.\n\nQuick reminder:\n- Run \`node hub/rebuild-hub.mjs\` before reading state and after every change.\n- Write only to your own claim file, new files in decisions/inbox/questions, the Answer block of an existing question, and your claimed row of components.json.\n- Never edit HUB.md (generated) or state/north-star.md (human-only).\n`
);

const pointer = "This project uses the journal-hub skill for multi-agent coordination.\nBefore editing files or spawning subagents, consult that skill and follow\nits claim/decision/inbox conventions.\n";
if (existsSync("CLAUDE.md")) {
  const body = readFileSync("CLAUDE.md", "utf8");
  if (!body.includes("journal-hub")) {
    appendFileSync("CLAUDE.md", `\n\n## Multi-agent coordination\n\n${pointer}`);
  }
} else {
  writeFileSync("CLAUDE.md", `# Project notes\n\n## Multi-agent coordination\n\n${pointer}`);
}

execSync("node hub/rebuild-hub.mjs", { stdio: "inherit" });

console.log(`\nHub initialized at ${HUB}/. Read hub/HUB.md.`);
console.log(
  `Wave kickoff: drop prompts into hub/prompts/wave-<id>.md and run \`/wave <id>\` in a fresh claude session.`
);
console.log("Next agent handoff:");
console.log(
  '  "Read the journal-hub skill before doing anything else. Claim your work in claims/<your_id>.md. Regenerate HUB.md after every change."'
);

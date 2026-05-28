// What a hub is on disk, as data. Consumed by scripts/init-hub.mjs.
//
// Init-only — not copied into project hub/ at scaffold time. If a future
// tool needs runtime access to this layout (e.g. `hub doctor` to verify an
// existing hub), promote to a copy in hub/lib/ then.
//
// Deletion test: pull this module and "what is a hub on disk" reappears
// scattered across init's dirs list, gitkeep list, copyFileSync calls, and
// inline writeFileSync seeds. That's the seam this earns.

export const HUB_LAYOUT = {
  // Directories created at init, in order (parents before children).
  // `lib/` holds runtime helpers copied in via `copies` below.
  dirs: ["state", "claims", "decisions", "questions", "inbox", "prompts", "lib"],

  // Subdirs that need a .gitkeep so they survive `git add` while empty.
  // Journal dirs only — state/, prompts/, lib/ get seeded with real files.
  gitkeepDirs: ["claims", "decisions", "questions", "inbox"],

  // Files written with inline static content. Path is relative to hub root.
  // For content that needs init-time data (timestamps, computed values),
  // use `dynamic: "<key>"` instead of `content:`; init binds it via a
  // small dispatcher.
  seeds: [
    {
      path: "state/north-star.md",
      content: "_(One paragraph from the project scope describing the goal. Human-edited only.)_\n",
    },
    {
      path: "state/components.json",
      dynamic: "components-seed",
    },
    {
      path: "README.md",
      content: `# Hub

Multi-agent coordination via the journal pattern. See the \`journal-hub\` skill for the full ruleset.

Quick reminder:
- Run \`node hub/rebuild-hub.mjs\` before reading state and after every change.
- Write only to your own claim file, new files in decisions/inbox/questions, the Answer block of an existing question, and your claimed row of components.json.
- Never edit HUB.md (generated) or state/north-star.md (human-only).
`,
    },
  ],

  // Files copied from skill source into hub root.
  // `from` is relative to the directory of init-hub.mjs (i.e. scripts/).
  // `to` is relative to hub root.
  copies: [
    { from: "rebuild-hub.mjs", to: "rebuild-hub.mjs" },
    { from: "lib/journal-format.mjs", to: "lib/journal-format.mjs" },
    { from: "lib/hub-state.mjs", to: "lib/hub-state.mjs" },
    { from: "lib/hub-render.mjs", to: "lib/hub-render.mjs" },
    { from: "../templates/prompts-README.md", to: "prompts/README.md" },
  ],
};

// Resolve a `dynamic:` seed key into its content string. Called by init-hub
// with the init-time context (e.g. `now` timestamp). Throws on unknown key
// so a typo in HUB_LAYOUT fails loud instead of writing empty content.
export function resolveDynamicSeed(key, ctx) {
  switch (key) {
    case "components-seed":
      return JSON.stringify(
        [
          {
            id: "example-component",
            name: "Example component — replace me",
            state: "todo",
            owner: null,
            updated: ctx.now,
            notes: "Edit state/components.json to list your real components.",
          },
        ],
        null,
        2
      ) + "\n";
    default:
      throw new Error(`unknown dynamic seed key: ${key}`);
  }
}

#!/usr/bin/env node
// Regenerates hub/HUB.md from journal state. No npm deps.
// Run from project root: node hub/rebuild-hub.mjs
//
// Thin orchestrator. State loading lives in lib/hub-state.mjs (I/O);
// rendering lives in lib/hub-render.mjs (pure transform). Both are
// independently unit-testable.

import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { loadState } from "./lib/hub-state.mjs";
import { renderHub } from "./lib/hub-render.mjs";

const HUB = "hub";
const state = loadState(HUB);
const output = renderHub(state);
writeFileSync(join(HUB, "HUB.md"), output);
console.log(`Wrote ${join(HUB, "HUB.md")} at ${state.nowISO}`);

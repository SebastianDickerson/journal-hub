// Parse and validate journal files. Detection-only — does not gate writes.
// Agents hand-craft files by copying from templates/. See ADR-0003.
//
// Header format:
//   - Leading `# heading` lines and blank lines are skipped.
//   - Header lines are `lowercase-hyphenated-key: value` on one line.
//   - Header ends at the first blank line, `---`, `##` subheading, or any
//     line that doesn't match the key pattern.
//   - Body is everything after the header.

export const SCHEMAS = {
  claim: {
    required: ["component", "started", "heartbeat", "intent"],
    optional: [],
  },
  decision: {
    required: ["date", "author", "status"],
    optional: ["affects"],
    enums: { status: ["proposed", "accepted", "rejected", "superseded"] },
  },
  question: {
    required: ["asked-by", "asked-at", "status"],
    optional: [],
    enums: { status: ["open", "answered"] },
  },
  inbox: {
    required: ["from", "to"],
    optional: ["re"],
  },
};

const KEY_RE = /^([a-z][a-z0-9-]*):\s*(.*)$/;
const HEADING_RE = /^#\s/;
const SECTION_RE = /^##\s/;
const SEPARATOR_RE = /^---\s*$/;

export function parseJournal(text) {
  const lines = text.split("\n");
  const header = {};
  let i = 0;

  // Skip leading `#`-heading and blank lines.
  while (i < lines.length) {
    const line = lines[i];
    if (line.trim() === "" || HEADING_RE.test(line)) {
      i++;
      continue;
    }
    break;
  }

  // Collect contiguous key:value lines.
  while (i < lines.length) {
    const line = lines[i];
    if (SEPARATOR_RE.test(line) || SECTION_RE.test(line) || line.trim() === "") break;
    const m = line.match(KEY_RE);
    if (!m) break;
    header[m[1]] = m[2].trim();
    i++;
  }

  const body = lines.slice(i).join("\n");
  return { header, body };
}

// Validate a parsed header. Returns issue strings; empty = clean.
export function validate(type, header) {
  const schema = SCHEMAS[type];
  if (!schema) return [`unknown journal type: ${type}`];

  const issues = [];
  const known = new Set([...schema.required, ...(schema.optional || [])]);

  for (const key of schema.required) {
    if (!(key in header) || header[key] === "") {
      issues.push(`missing required field: ${key}`);
    }
  }

  if (schema.enums) {
    for (const [key, allowed] of Object.entries(schema.enums)) {
      if (header[key] && !allowed.includes(header[key])) {
        issues.push(`field ${key}=${JSON.stringify(header[key])} not in ${JSON.stringify(allowed)}`);
      }
    }
  }

  for (const key of Object.keys(header)) {
    if (!known.has(key)) {
      issues.push(`unknown field: ${key}`);
    }
  }

  return issues;
}

// Render canonical journal file from data. Used by tools and tests.
// Agents hand-craft from templates instead (ADR-0003).
export function render(type, header, body = "") {
  const schema = SCHEMAS[type];
  if (!schema) throw new Error(`unknown journal type: ${type}`);

  const order = [...schema.required, ...(schema.optional || [])];
  const lines = [];
  for (const key of order) {
    if (key in header) lines.push(`${key}: ${header[key]}`);
  }
  if (body) {
    lines.push("---");
    lines.push(body.trimEnd());
  }
  return lines.join("\n") + "\n";
}

// Heartbeat staleness threshold for claims. 60 minutes matches existing
// SKILL.md convention; see grilling Q5/S1.
export const STALE_CLAIM_MS = 60 * 60 * 1000;

export function isStale(heartbeat, now = Date.now()) {
  const t = Date.parse(heartbeat);
  if (Number.isNaN(t)) return true; // unparseable = treat as stale
  return now - t > STALE_CLAIM_MS;
}

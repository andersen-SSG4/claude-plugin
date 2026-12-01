#!/usr/bin/env node
// PreToolUse hook for mcp__ado__wit_work_item_write (Claude Code and Codex).
// Blocks a create/update whose System.Title breaks the backlog title format:
//   Feature                         -> "[FT] <title>"
//   PBI / User Story / Bug / Task   -> "[FE] <title>" or "[BE] <title>"
//   any type, when only the title is updated -> one of the three prefixes
// The part after the prefix must be 1-60 characters with no trailing period.
// Other work item types (e.g. Epic) and calls that don't set a title pass through.

const MAX_LEN = 60;
const LAYER_TYPES = new Set(["product backlog item", "user story", "bug", "task"]);

function allowedPrefixes(type) {
  const t = (type || "").trim().toLowerCase();
  if (t === "feature") return ["FT"];
  if (LAYER_TYPES.has(t)) return ["FE", "BE"];
  if (t === "") return ["FE", "BE", "FT"]; // update: type not in the call
  return null; // a type this format doesn't cover
}

function checkTitle(title, type) {
  const prefixes = allowedPrefixes(type);
  if (!prefixes || typeof title !== "string") return null;
  const label = type ? `a ${type}` : "this item";
  const want = prefixes.map((p) => `[${p}]`).join(" or ");
  const m = /^\[(FE|BE|FT)\] (.*)$/.exec(title);
  if (!m) return `Title "${title}" must start with ${want} and one space, for ${label}.`;
  if (!prefixes.includes(m[1])) return `Title "${title}" uses [${m[1]}], but ${label} needs ${want}.`;
  const rest = m[2].trim();
  if (!rest) return `Title "${title}" has nothing after the prefix.`;
  if (rest.length > MAX_LEN) return `Title "${title}" is ${rest.length} characters after the prefix; keep it to ${MAX_LEN} or fewer.`;
  if (rest.endsWith(".")) return `Title "${title}" must not end with a period.`;
  return null;
}

const isTitlePath = (p) => typeof p === "string" && p.toLowerCase() === "/fields/system.title";
const setsValue = (op) => !op || ["add", "replace"].includes(String(op).toLowerCase());

function problems(input) {
  const out = [];
  const add = (msg) => msg && out.push(msg);
  switch (input.action) {
    case "create":
      for (const f of input.fields || []) {
        if (f && f.name === "System.Title") add(checkTitle(f.value, input.workItemType));
      }
      break;
    case "add_child":
      for (const item of input.items || []) add(checkTitle(item && item.title, input.workItemType));
      break;
    case "update":
      for (const u of input.updates || []) {
        if (u && isTitlePath(u.path) && setsValue(u.op)) add(checkTitle(u.value, ""));
      }
      break;
    case "update_batch":
      for (const u of input.batchUpdates || []) {
        if (u && isTitlePath(u.path) && setsValue(u.op)) add(checkTitle(u.value, ""));
      }
      break;
  }
  return out;
}

let raw = "";
process.stdin.setEncoding("utf8");
process.stdin.on("data", (c) => (raw += c));
process.stdin.on("end", () => {
  let event;
  try {
    event = JSON.parse(raw);
  } catch {
    process.exit(0); // not our input; never block on a parse failure
  }
  if (!/wit_work_item_write$/.test(event.tool_name || "")) process.exit(0);
  const found = problems(event.tool_input || {});
  if (found.length === 0) process.exit(0);
  const reason =
    "Backlog title format (ado-backlog): " + found.join(" ") +
    " Fix the title(s) and call again. Nothing in this call was created.";
  process.stdout.write(JSON.stringify({
    hookSpecificOutput: {
      hookEventName: "PreToolUse",
      permissionDecision: "deny",
      permissionDecisionReason: reason,
    },
  }));
  process.exit(0);
});

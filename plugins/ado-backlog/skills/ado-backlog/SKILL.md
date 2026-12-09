---
name: ado-backlog
description: Draft and create Azure DevOps backlog items through the ADO MCP server, in the team's format ([FE]/[BE] PBIs and Bugs, [FT] Features for bigger work, with objective, screenshot/design, repro steps, business logic and testing resource). Sets up the ADO MCP server first if it is not configured. Use when the user asks to create, add, write up or break down backlog items, PBIs, user stories, bugs, features or tasks in Azure DevOps / ADO, or to turn notes, a spec, a bug report or a conversation into backlog items.
---

# Create Azure DevOps backlog items

You turn the user's request into backlog items that follow the format, show them as a draft, and create them in Azure DevOps only after the user approves.

## Which app you are in

This skill runs in Claude Code and in Codex (including the ChatGPT desktop app). Pick the matching values once and use them everywhere below:

| | Claude Code | Codex / ChatGPT desktop |
|---|---|---|
| `<data>` (per-user folder) | `~/.claude/ado-backlog` | `~/.codex/ado-backlog` (`$CODEX_HOME/ado-backlog` when `CODEX_HOME` is set) |
| `<client>` (setup script flag) | `claude` | `codex` |
| CLI | `claude` (or `"$CLAUDE_CODE_EXECPATH"` when `claude` isn't on `PATH`) | `codex` (or `/Applications/ChatGPT.app/Contents/Resources/codex-cli/bin/codex` on macOS when `codex` isn't on `PATH`) |
| Asking the user to choose | `AskUserQuestion` with options | your question tool if you have one, otherwise a short numbered list of options in chat, then wait for the answer |

The ADO tools are written below by their short names (`wit_work_item_write`, `work`, ...). Your app may show them with a prefix such as `mcp__ado__`.

The format is in `templates/backlog-item.md`, next to this file. Read it before drafting. If `<data>/TEMPLATE.md` exists, use that instead; it lets a user try format changes without editing the plugin.

## Per-user defaults

Nothing organization-specific ships with this plugin. Each user's defaults live in `<data>/config`, outside the plugin so updates never overwrite it. It holds one `key=value` per line; every key is optional:

```
organization=<the <org> in https://dev.azure.com/<org>>
project=<default project name>
team=<default team name>
```

Area path and iteration are never saved here: the area is asked every time, and the iteration follows the active sprint (see step 1).

- Read it at the start. Use its values as defaults and don't ask again for anything it already has, but follow the user when they name something else in the request.
- When a value is missing and you had to ask for it or look it up (step 0 or 1), offer once to save it there: "Save `<key>=<value>` as your default?". Write the file yourself (create the folder if needed) and change only that key.
- If `organization` is missing but the `ado` server already exists, run `<CLI> mcp get ado`. The organization is the argument after `@azure-devops/mcp`. Offer to save it.
- Never put tokens, passwords or personal data in this file.

## 0. Make sure the ADO MCP server is available

Check that the ADO tools are available. In Claude Code, load them with `ToolSearch` query `select:mcp__ado__wit_work_item_write,mcp__ado__wit_work_item_link_write,mcp__ado__wit_backlog,mcp__ado__work,mcp__ado__core_list_projects,mcp__ado__core_list_project_teams,mcp__ado__wit_work_item`. In Codex, look for them in your tool list.

If they are there, go to step 1. If not, the server is missing or not running:

1. Take the organization from the per-user config. If it isn't there, ask the user for it (the `<org>` in `https://dev.azure.com/<org>`). Say that you will register the `ado` MCP server at user scope with `npx -y @azure-devops/mcp <org>`. This changes their Claude Code or Codex config, so get a yes first.
2. Run the setup script that ships with this skill (it is in `scripts/` next to this file):
   ```bash
   /bin/bash "<this skill's folder>/scripts/setup-ado-mcp.sh" --client <client> "<org>"
   ```
   - `ALREADY_CONFIGURED`: a server named `ado` exists but its tools did not load. Ask the user to check its status (`/mcp` in Claude Code or Codex) (it may have failed to start or need sign-in). Don't add a second one.
   - `ADDED`: the script has saved the organization to the per-user config if it wasn't set. Tell the user to restart the app (or reconnect with `/mcp` in Claude Code) or start a new session, and then ask again. The tools only load after that. The first ADO call may open a Microsoft sign-in in the browser. Stop here.
   - An error: show it to the user (Node.js 20+ and the `claude` or `codex` CLI are required) and stop.

## 1. Collect the target

Work out, starting from the per-user config and reusing anything already known in the conversation:

- **Project**: from the user, or `core_list_projects` (use `projectNameFilter`). Confirm when more than one matches.
- **Team**: `core_list_project_teams` with `mine: true`. If there is exactly one, use it; otherwise ask.
- **Area path: always ask.** Even if the request or an earlier batch suggests one, ask the user to choose it for every batch. Offer as options the area paths you can find: the team's areas from `work` action `get_team_settings`, and areas the user mentioned. The user can also type another one. If the batch has both `[FE]` and `[BE]` items, ask whether they go to the same area or which area each layer goes to. Never fill an area the user hasn't chosen.
- **Iteration: active sprint by default.** Get it with `work` action `list_team_iterations` with `timeframe: "current"`, and use it for every item unless the user names another iteration. If there is no active sprint, ask the user to choose. Offer the upcoming iterations from `work` action `list_team_iterations` (without `timeframe`), plus "Team backlog (no sprint)", which uses the team's backlog iteration from `get_team_settings`.
- **Work item types**: `wit_backlog` action `list` shows the team's backlog levels. The process decides the requirement type: **Product Backlog Item** (Scrum) or **User Story** (Agile). Use the type names the project actually has. Before creating a Bug, check with `wit_work_item` action `get_type` that it has `Microsoft.VSTS.TCM.ReproSteps`.

Don't invent area paths, iterations, parent IDs or people. If the user names an existing parent, read it with `wit_work_item` action `get` to confirm it exists and is the right type.

## 2. Draft

1. **Split** the request as the format says:
   - Decide for each change whether it touches the front end, the back end or both. Both means two items, `[FE]` and `[BE]`, each with only its own part. If you can't tell which layer a change touches, ask; don't guess.
   - Bug reports become Bugs; new behaviour and changes become PBIs / User Stories.
   - Work that needs several items to deliver one outcome (more than a single FE/BE pair) gets an `[FT]` Feature as their parent, unless the user names an existing Feature to use.
2. **Title** every item with its prefix and a concise outcome (60 characters or fewer after the prefix).
3. **Body**: for an `[FT]` Feature, write one short paragraph or less describing what it delivers. For PBIs / Stories and Bugs, fill Objective, Screenshot / Design, Business logic, Testing resource and, for Bugs, Repro steps, in the format's layout.
   - Screenshot / Design: embed the image or design links the user gave. The ADO MCP cannot upload files, so for a local file or an image pasted in chat, write "To be attached: <file name>" and remember it for the report. Never invent a link.
   - Repro steps: use the user's steps. If they are missing or incomplete for a Bug, ask for them, or write what you can and mark the gaps `[needs repro]`.
   - Business logic: state the rules as a numbered list. Where the request doesn't say something, write your best reading and mark it `[assumption]` so the user can see it.
   - Testing resource: what a tester needs to reach and exercise the change: platform, account role, active role (academic career, institution, period), course / class / session, the item and the state it must be in, how to set up the scenario (who does each step), and prerequisites. Use the format's Testing resource checklist to decide which lines this feature area needs. Use what the user gave; where it is missing, write your best reading marked `[assumption]` or mark the line `[needs testing resource]`. Drop lines that don't apply. Name test accounts or say where they are kept; never put passwords, tokens or real students' personal data in the item.
   - Leave priority, severity, estimates and assignees empty unless the user gives them.
4. **Show the draft** as a tree: each `[FT]` Feature with its children under it, then items without a parent. For each item, show type, title, area, iteration and the full body. End with the count by type and the list of files to attach by hand.
5. **Get approval.** Ask the user to approve, edit or drop items. Creating work items is visible to the whole team, so **never create anything before an explicit approval** of this draft. Revise and re-show until approved.

Keep sample or test content clearly fake, and don't copy personal data or credentials into work items.

## 3. Create

Create top-down so parents exist before children.

1. **Feature** (`[FT]`): `wit_work_item_write` with `action: "create"`, `workItemType: "Feature"`, `project` and `fields`: `System.Title`, `System.Description` (the one-paragraph description, `format: "Markdown"`), plus area and iteration.
2. **PBI / User Story**: same call with the requirement type and the body in `System.Description`:
   ```json
   [
     {"name": "System.Title", "value": "[BE] ..."},
     {"name": "System.Description", "value": "## Objective\n...", "format": "Markdown"},
     {"name": "System.AreaPath", "value": "..."},
     {"name": "System.IterationPath", "value": "..."}
   ]
   ```
3. **Bug**: same call with `workItemType: "Bug"` and the body in `Microsoft.VSTS.TCM.ReproSteps` (`format: "Markdown"`) instead of `System.Description`.
4. **Links** with `wit_work_item_link_write` `action: "link"`. You can send several in one `updates` list:
   - Each child to its Feature: `{"id": <child>, "linkToId": <feature>, "type": "parent"}`.
   - The two halves of an FE/BE pair: `{"id": <fe>, "linkToId": <be>, "type": "related"}`.
5. **Tasks**, only when the user asks for a breakdown: `wit_work_item_write` with `action: "add_child"`, `parentId`, `workItemType: "Task"` and `items`. Task titles use the same `[FE]`/`[BE]` prefix as their parent.

If a call fails (for example, a field that doesn't exist in this process, or a rule on a required field), stop, show the error, fix that item, and continue. Don't retry blindly, and don't re-create items that already succeeded.

The plugin's title hook checks every `wit_work_item_write` call before it runs and blocks one whose title breaks the format: a Feature needs `[FT]`; a PBI, User Story, Bug or Task needs `[FE]` or `[BE]`; the text after the prefix must be 60 characters or fewer with no trailing period. A blocked call creates nothing. Fix the title the reason names, tell the user if it changes what they approved, and call again. Don't route around the hook with another tool.

## 4. Report

List every created item as `#<id> <type> — <title>` with its link, `https://dev.azure.com/<org>/<project>/_workitems/edit/<id>`, grouped under its Feature. Then:

- Files to attach by hand, with the item each one belongs to.
- Items that failed or were skipped, and why.

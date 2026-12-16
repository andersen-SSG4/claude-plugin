# ctwodash-util

A plugin marketplace for Claude Code and for Codex (including the ChatGPT desktop app).

> **Renamed:** this marketplace used to be called `andersen-util`. If you added it under that name, remove it and add it again (see [Moving from andersen-util](#moving-from-andersen-util)).

## Install in Claude Code

On Claude Code 2.1.275 or later, install in one step:

```
/plugin install browse-haiku --marketplace andersen-SSG4/claude-plugin
```

On older versions:

```
/plugin marketplace add andersen-SSG4/claude-plugin
/plugin install <plugin-name>@ctwodash-util
```

To pick up new versions later, run `/plugin marketplace update ctwodash-util`.

## Install in Codex or the ChatGPT desktop app

`ado-backlog` and `ado-pr` are available in Codex (see the table below). In a terminal:

```
codex plugin marketplace add andersen-SSG4/claude-plugin
codex plugin add ado-backlog@ctwodash-util
codex plugin add ado-pr@ctwodash-util
```

Or, after adding the marketplace, install them from `/plugins` in the Codex CLI or the Plugins tab in the app. Start a new session afterwards so the skill loads.

On macOS, if `codex` isn't on your `PATH`, the ChatGPT desktop app bundles it at `/Applications/ChatGPT.app/Contents/Resources/codex-cli/bin/codex`.

To pick up new versions later, run `codex plugin marketplace upgrade ctwodash-util`. If the plugin doesn't update, run `codex plugin add ado-backlog@ctwodash-util` again. To uninstall, run `codex plugin remove ado-backlog@ctwodash-util`.

## Moving from andersen-util

The repo is the same, but existing installs are still registered under the old name. Re-add the marketplace so plugins install and update as `@ctwodash-util`. Your saved data (playbooks, ado-backlog config) isn't affected.

Claude Code:

```
/plugin marketplace remove andersen-util
/plugin marketplace add andersen-SSG4/claude-plugin
/plugin install <plugin-name>@ctwodash-util
```

Codex:

```
codex plugin marketplace remove andersen-util
codex plugin marketplace add andersen-SSG4/claude-plugin
codex plugin add ado-backlog@ctwodash-util
```

## Plugins

| Plugin | What it does | Needs | Works in |
|---|---|---|---|
| [browse-haiku](plugins/browse-haiku) | Plans browser tasks in your main model and has a Haiku `browse-runner` agent carry them out in your real browser. It can save what worked as a playbook, stored per user in `~/.claude/browse-playbooks/`. | The **browse** MCP server and its browser extension, installed and paired | Claude Code only: it runs on a Haiku subagent |
| [ado-backlog](plugins/ado-backlog) | Turns a request, notes, a spec or a bug report into Azure DevOps backlog items: `[FE]`/`[BE]` PBIs and Bugs (one per layer), grouped under an `[FT]` Feature (with a one-paragraph description) when the work is bigger. Each PBI or Bug has an objective, a screenshot or design, business logic, a testing resource (account, role / period / course / session, how to set up the scenario) and, for bugs, repro steps. It shows them as a draft and creates them through the ADO MCP server once you approve. If the `ado` MCP server is missing, it offers to register it. A hook blocks any work item write whose title breaks the `[FE]`/`[BE]`/`[FT]` format. It asks you for the area path every time, and puts items in the active sprint (or asks you when there isn't one). Your organization, project and team defaults are saved per user in `~/.claude/ado-backlog/config` (Codex: `~/.codex/ado-backlog/config`). | Node.js 20+, and access to the Azure DevOps organization | Claude Code, Codex, ChatGPT desktop app |
| [ado-pr](plugins/ado-pr) | Creates Azure DevOps pull requests with their work items linked, the way the web "New pull request" page links them. The API and the ADO MCP server link only the IDs you pass. Before creating a PR, a script finds the work items linked to the source branch and to the PR's commits, plus `#123` / `AB#123` mentions in commit messages, and the skill passes them as `workItems`. It can also check existing PRs into a branch (merged ones too) and link what they miss. When it sets autocomplete into an integration branch, it turns off work item state transitions. | Node.js 20+, git, and `az login` or `AZURE_DEVOPS_EXT_PAT`. The `ado` MCP server is optional: without it, the skill uses `az repos` | Claude Code, Codex, ChatGPT desktop app |

## Adding a plugin

1. Create `plugins/<name>/.claude-plugin/plugin.json` containing `name`, `version` and `description`.
2. Put the plugin's parts inside `plugins/<name>/`: `skills/<skill>/SKILL.md`, `agents/<agent>.md`, `commands/<cmd>.md`, `hooks/hooks.json` or `.mcp.json`. Include only the ones it uses.
3. Add an entry to `plugins` in `.claude-plugin/marketplace.json` with `"source": "./plugins/<name>"`.
4. To ship it for Codex too, add `plugins/<name>/.codex-plugin/plugin.json` (with `"skills": "./skills/"`) and an entry in `.agents/plugins/marketplace.json` (copy the `ado-backlog` one). Codex plugins carry skills, MCP servers and hooks; Codex's docs don't cover shipping agents in a plugin. Keep skills free of Claude-only tools or give a fallback, as `ado-backlog` does.
5. Add a row to the table above.
6. To ship a change, bump `version` in every `plugin.json` and in `.claude-plugin/marketplace.json`.

Keep personal data, credentials and saved playbooks out of this repo. Plugins should write user data to a folder under `~/.claude/` (or `~/.codex/` in Codex), not to their own install folder, because updates replace that folder.

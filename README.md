# andersen-util

A Claude Code plugin marketplace.

## Install

On Claude Code 2.1.275 or later, install in one step:

```
/plugin install browse-haiku --marketplace andersen-SSG4/claude-plugin
```

On older versions:

```
/plugin marketplace add andersen-SSG4/claude-plugin
/plugin install <plugin-name>@andersen-util
```

To pick up new versions later, run `/plugin marketplace update andersen-util`.

## Plugins

| Plugin | What it does | Needs |
|---|---|---|
| [browse-haiku](plugins/browse-haiku) | Plans browser tasks in your main model and has a Haiku `browse-runner` agent carry them out in your real browser. It can save what worked as a playbook, stored per user in `~/.claude/browse-playbooks/`. | The **browse** MCP server and its browser extension, installed and paired |
| [ado-backlog](plugins/ado-backlog) | Turns a request, notes, a spec or a bug report into Azure DevOps backlog items: `[FE]`/`[BE]` PBIs and Bugs (one per layer), grouped under an `[FT]` Feature (with a one-paragraph description) when the work is bigger. Each PBI or Bug has an objective, a screenshot or design, business logic and, for bugs, repro steps. It shows them as a draft and creates them through the ADO MCP server once you approve. If the `ado` MCP server is missing, it offers to register it. It asks you for the area path every time, and puts items in the active sprint (or asks you when there isn't one). Your organization, project and team defaults are saved per user in `~/.claude/ado-backlog/config`. | Node.js 20+, and access to the Azure DevOps organization |

## Adding a plugin

1. Create `plugins/<name>/.claude-plugin/plugin.json` containing `name`, `version` and `description`.
2. Put the plugin's parts inside `plugins/<name>/`: `skills/<skill>/SKILL.md`, `agents/<agent>.md`, `commands/<cmd>.md`, `hooks/hooks.json` or `.mcp.json`. Include only the ones it uses.
3. Add an entry to `plugins` in `.claude-plugin/marketplace.json` with `"source": "./plugins/<name>"`.
4. Add a row to the table above.
5. To ship a change, bump `version` in both `plugin.json` and `marketplace.json`.

Keep personal data, credentials and saved playbooks out of this repo. Plugins should write user data to a folder under `~/.claude/`, not to their own install folder, because updates replace that folder.

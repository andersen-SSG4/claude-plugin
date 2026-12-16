---
name: ado-pr
description: Create Azure DevOps pull requests with their work items (PBIs, bugs) linked, the way the web "New pull request" page links them, and find and link the work items missing from existing PRs. Use when the user asks to create, open or raise a PR in Azure DevOps / ADO, to merge a branch into another through ADO, or to check, fix or backfill the PBI / work item links on pull requests.
---

# Azure DevOps pull requests with linked work items

The web "New pull request" page fills in the work items linked to the source branch and to the commits the PR brings in. The REST API, and so the ADO MCP server, doesn't do that: a PR created through it is linked only to the IDs in the create call's `workItems`. This skill does the lookup first, so PRs you create carry the same links a browser-made PR would. It can also check PRs that already exist and link what they miss.

## What a browser-made PR ends up with

Match this, no more and no less:

1. **On creation:** the PR is linked to the work items (each work item gets a `Pull Request` link).
2. **On completion:** Azure DevOps adds a `Fixed in Commit` link from each of those work items to the PR's merge commit. It does this only for work items linked *before* the PR completes.
3. **No target-branch link.** Merging into `merge/*`, `develop`, `test` or `main` doesn't link the work items to that branch. The next PR from that branch finds them again through the merge-commit links.

So link work items at creation (or at least before completion), and let Azure DevOps add the merge-commit link. Don't add a `Branch` link to the target branch.

## Which app you are in

This skill runs in Claude Code and in Codex (including the ChatGPT desktop app). Use the matching column:

| | Claude Code | Codex / ChatGPT desktop |
|---|---|---|
| Loading the ADO tools | `ToolSearch` query `select:mcp__ado__repo_pull_request_write,mcp__ado__repo_pull_request,mcp__ado__wit_work_item_link_write` | look for them in your tool list |
| Asking the user to choose | `AskUserQuestion` with options | your question tool if you have one, otherwise a short numbered list in chat, then wait for the answer |

The ADO tools are written below by their short names (`repo_pull_request_write`, ...). Your app may show them with a prefix such as `mcp__ado__`. If the `ado` MCP server isn't set up, the `ado-backlog` plugin can register it. Without it, use the `az repos pr` commands given as fallbacks below.

Pass `project` (the project name or ID; the script prints both) on **every** ADO tool call, including `wit_work_item_link_write` and `repo_pull_request_write`. Many tools take it as optional, but without it the server stops and asks the user to pick the project in a dialog.

## The lookup script

`scripts/find-work-items.mjs`, next to this file, needs git, Node.js 20+, and Azure DevOps credentials: `AZURE_DEVOPS_EXT_PAT`, or a signed-in `az` CLI (`az login`). It reads the organization, project and repository from the git remote. Run it from inside the repository:

```bash
git fetch <remote>
node "<this skill's folder>/scripts/find-work-items.mjs" --source <branch> --target <branch> [--remote origin]   # before creating
node "<this skill's folder>/scripts/find-work-items.mjs" --pr <id> [--remote origin]                             # an existing PR, merged or not
```

It prints JSON with `repositoryId`, `projectId`, the `source` and `target` branches, `commitsChecked`, `commitsTruncated`, and `workItems`. Each work item has `id`, `title`, `type`, `state`, `sources` and `alreadyLinked`. With `--pr`, it also gives the PR's `status`. For a completed PR, it gives the `mergeCommit` (full SHA), and each work item has `mergeCommitLinked`. The possible sources are:

- `branch link`: the work item is linked to the source branch.
- `commit link <sha>`: it is linked to a commit the PR brings in.
- `mentioned in <sha>`: a commit message names it as `#123` or `AB#123`. The script keeps only IDs that exist.
- `already linked to the PR` (with `--pr` only).

If it fails with a credentials error, tell the user to run `az login` or set `AZURE_DEVOPS_EXT_PAT`. Never ask for the token itself, and never print it.

## Choosing which work items to link

Show the script's list. Don't link everything blindly:

- **Branch and commit links** are what the web page would add. Link them by default.
- **Mentions only** (no link): list them as suggestions, because a message can name an item without belonging to it.
- **Merged-in history**: when the source branch already contains other merged branches, its commits bring their work items along. That's right for a PR from an integration branch into its release branch, but say so in the list.
- **Other layers or types**: point out items that look out of scope for the PR's repository, such as a `[BE]` item on a front-end PR that arrived through a shared commit. Let the user decide.
- **Nothing found:** don't create the PR unlinked without saying so. Ask the user for the work item ID, or for an OK to go ahead without one.

## Creating pull requests

1. For each source branch, push it if it isn't on the remote, then run the script with `--source` and `--target`.
2. Show a draft for each PR: source → target, title, description, and the work items to link with their titles. One question can cover a batch. If the user already said what to create and that you may approve or complete it, the draft is a notice, not a question, but still list the work items.
3. Create it with `repo_pull_request_write`:
   - `action: "create"`, `project`, `repositoryId` (from the script), `sourceRefName` and `targetRefName` as `refs/heads/<branch>`, `title`, `description`
   - `workItems`: the chosen IDs, **space-separated** (for example `"1234 1235"`)

   Fallback: `az repos pr create --source-branch <b> --target-branch <b> --title "..." --description "..." --work-items <id> <id>`.
4. Do only what the user asked about approving, reviewers and autocomplete. When you set autocomplete (`action: "update"`, `autoComplete: true`), pay attention to `transitionWorkItems`, which defaults to **true**: completing the PR moves the linked work items to their next state, such as Resolved or Done. Into the main or release branch that is usually what the team wants. Into an integration or staging branch (`merge/*`, `develop`, a test branch), set `transitionWorkItems: false` unless the user says otherwise. If you can't tell which kind the target is, ask.
5. Don't link the work items to the target branch. Azure DevOps adds the merge-commit link itself when the PR completes (see above).
6. Report each PR's ID and URL with the work items linked to it.

## Checking or backfilling existing pull requests

1. List the PRs: `repo_pull_request` action `list` with `targetRefName: "refs/heads/<branch>"` and `status: "All"` (or what the user asked for). Fallback: `az repos pr list --target-branch <b> --status all`.
2. Run the script with `--pr <id>` for each one. It reads the PR's own commits, so it works for merged PRs too.
3. Show a table: PR, source branch, work items already linked, work items found but not linked (with sources), and PRs with nothing found.
4. With the user's OK, link the missing ones: `wit_work_item_link_write` action `link_to_pull_request` with `workItemId`, `pullRequestId`, `project`, `projectId` and `repositoryId`. Fallback: `az repos pr work-item add --id <pr> --work-items <id> <id>`.
   - Linking a work item after its PR completed doesn't trigger the merge-commit link. For a completed PR, also add what Azure DevOps would have added: for each work item where `mergeCommitLinked` is false (re-run the script after linking), use `wit_work_item_link_write` action `add_artifact_link` with `linkType: "Fixed in Commit"` and `commitId: <mergeCommit>`, plus `project`, `projectId` and `repositoryId`. Pass the full SHA.
   - If an earlier run added a `Branch` link to the target branch, offer to remove it so the work item matches a browser-made PR: `wit_work_item_link_write` action `unlink`, `project`, `type: "artifact"`, `url: vstfs:///Git/Ref/<projectId>%2F<repositoryId>%2FGB<url-encoded target branch>`.
5. For PRs where nothing was found, say so and ask the user. Other places may still name the work item: a team's release notes, a work-item file the team keeps per branch, or the author. Don't guess from title search alone.

## Rules

- Don't invent work item IDs, and don't link an item only because its title sounds similar.
- Linking and unlinking are visible to the whole team: get the user's OK first, unless the request already covers it.
- Keep tokens out of commands you show, of output and of files.

---
name: browse-haiku
description: Drive the browser through a Haiku subagent (browse-runner, low effort) instead of calling the browse MCP tools directly. Use whenever a task needs the user's browser via the browse MCP (open a page, click through a site, read a web app, fill a form, check a deployed page, Azure DevOps / portal UI), including tasks covered by a saved site playbook, unless the user asks you to drive it yourself.
---

# Browse through a Haiku runner

You plan; the `browse-runner` agent (Haiku, effort low) executes. Do not call `mcp__browse__execute` or other page-driving browse tools yourself. Raw snapshots stay in the runner's context, and you get a short report back.

The only browse calls you may make yourself are `mcp__browse__status` (connection checks) and `session_reset`/`session_delete` for cleanup at the end.

## Playbook storage

Playbooks are saved per user in `~/.claude/browse-playbooks/`, outside the plugin, so plugin updates never overwrite them. If that folder or its `INDEX.md` is missing, create `INDEX.md` with this content:

```markdown
# Browse playbooks

One row per playbook. Match the task's target URL against **URL patterns** and the user's request against **Intents**. A match on either means read that playbook before planning.

| Playbook | URL patterns | Intents |
|---|---|---|
```

The playbook template ships with this skill at `playbooks/TEMPLATE.md`, next to this file.

## Loop

0. **Check the connection** with `mcp__browse__status`. If it shows no connected browser, tell the user to open the browser profile paired with browse and enable the extension before you spawn a runner.
1. **Look for a playbook.** Read `~/.claude/browse-playbooks/INDEX.md` and match the target URL against its URL patterns and the request against its intents. On a match, read that playbook, fill its `inputs`, and use its steps as the plan: put `PLAYBOOK: ~/.claude/browse-playbooks/<file>.md` plus the step numbers and input values in each brief, so the runner follows the playbook text instead of a paraphrase. If a playbook step fails, fall back to planning that step yourself and note the drift for step 7.
   **Plan** (no playbook, or for the parts it doesn't cover) the task as small, concrete steps. A good step names the page, the control (by visible label or role), the action, and the done condition: "On the PR page, click the 'Files' tab; done when the file tree is visible." Avoid vague steps like "find the setting".
2. **Pick a session name** for the task (e.g. `pr-241908`) and pass it in every step so all runs share one tab.
3. **Spawn** the runner for the first step(s):
   ```
   Agent(subagent_type: "browse-runner", description: "<3-5 words>", prompt: <step brief>)
   ```
   When the agent comes from the plugin, it may be listed with a plugin prefix (e.g. `browse-haiku:browse-runner`). Use the name exactly as the available-agents list shows it.
   Step brief contents:
   - `SESSION: <name>` (and `ALLOWED_ORIGINS: ...` if a secret will be typed)
   - `STEPS:` numbered, 1–3 steps per call. Batch only steps that can't branch.
   - `DONE WHEN:` the verification for the last step
   - `RETURN:` exactly what data you need back (e.g. "the build status text", "list of the first 10 row titles")
   - Explicit permission for anything outward-facing (submit, send, delete, save). Without it, the runner won't do it.
   - For sites behind a login, don't write "if a login page appears, report BLOCKED". The runner waits for SSO redirects to finish and hands a real sign-in to the user by default, and that instruction overrides both. Add "don't hand off" only when the user isn't at the machine.
4. **Continue** with `SendMessage` to the same runner (it keeps its context and session) for the next step. Spawn a fresh runner only if the old one is gone or confused.
5. **Read the report** (`STATUS / URL / DID / SAW / NEXT`) and decide the next step yourself:
   - `DONE`: check `SAW` actually proves the step; if it doesn't, ask the runner for a specific verification.
   - `FAILED`: rewrite the step from `NEXT` (different control, different route). After two failures on the same step, tell the user what's blocking instead of looping.
   - `BLOCKED`: the runner already tried a handoff for a login, or hit a captcha, a payment or a disconnected browser. Check the evidence first. If `URL` is a sign-in or redirect URL (`_signin`, `login.microsoftonline.com`, `redirect=1`) and `DID` shows no settle wait and no handoff, it was a false block: send the runner one retry that says "wait for the redirect to settle, then hand off if sign-in is still needed". Otherwise tell the user what to do. Never ask it to solve a captcha or retry a blocked site.
6. **Finish**: verify the end state with one last runner read, then `session_reset` the session unless follow-up work is expected. Report the outcome to the user faithfully, including steps that failed or were skipped.
7. **Offer a playbook.** After the task (success or a useful partial), ask the user with `AskUserQuestion` whether to save this session as a playbook: "Create new playbook" / "Update <existing>" (when one was used and drifted) / "No". Skip the question only if the session simply replayed an existing playbook without drift. On yes, write it yourself as described below; don't delegate it.

## Writing a playbook

You write it, from what the runner actually did in this session (its `DID`/`SAW` lines), not from the plan. The reader is the runner: Haiku at low effort, which follows text literally.

1. Copy this skill's `playbooks/TEMPLATE.md` to `~/.claude/browse-playbooks/<kebab-name>.md`.
2. Fill the frontmatter: `urls` as globs generalised from this session's URLs (replace IDs with `*`), `intents` as 2–5 phrasings a user would type, `inputs` for every value that changes per run (IDs, names, dates) as `{UPPER_SNAKE}` placeholders, `last_verified` = today.
3. Steps: only the ones that worked, in order, one runner call each. Prefer a direct URL over clicking through menus, and role/label locators over refs (refs change per snapshot). Give every step a concrete "Done when" and the known fallback from any failure you hit.
4. Mark every outward-facing step (submit, send, approve, delete) as needing the user's OK, and list them in `outward_facing`.
5. Put redirects, slow loads, misleading controls and failed attempts under "Known pitfalls".
6. Never write credentials, tokens, personal data or real user names into a playbook; use placeholders and secret names.
7. Add a row to `~/.claude/browse-playbooks/INDEX.md`. When updating, change the steps that drifted and bump `last_verified`.
8. Show the user the file path and a 2–3 line summary of what it covers.

## Rules

- Outward-facing actions (submitting forms, posting comments, approving, deleting) still need the user's confirmation first, per the usual rules. Confirm, then send the runner a step that explicitly allows it.
- Secrets: decide the secret name and allowed origin yourself and put them in the brief. Never put credential values in a prompt.
- Keep briefs self-contained; the runner sees only what you send.
- If the runner needs judgment (comparing options, interpreting content), have it return the raw facts and make the decision yourself.
- If the user asks you to drive the browser directly, or a step needs interactive judgment every action, you may skip this skill for that task.

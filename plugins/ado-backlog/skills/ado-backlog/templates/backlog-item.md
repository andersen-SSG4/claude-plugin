---
version: 0.2.0
---

# Backlog item format

The agent fills one block per work item and shows all of them to the user before creating anything.
Field names are the Azure DevOps reference names passed to `wit_work_item_write`.

## Splitting the work

- **One layer per item.** Every PBI / User Story / Bug touches one layer, front end or back end. A change that needs both becomes two items, one `[FE]` and one `[BE]`, each describing only its own part.
- **Feature for bigger work.** When the work needs several backlog items to deliver one outcome (more than a single FE/BE pair), create a Feature with the `[FT]` prefix and make every item its child.
- A single FE/BE pair with no Feature gets a `related` link between the two items.

## Title

`[FE] <title>`, `[BE] <title>` or `[FT] <title>`.

- Concise: aim for 60 characters or fewer, after the prefix.
- Name the outcome or the fix, not the process: `[BE] Return overdue flag in assignment list API`, not `[BE] Make changes to the API so that it can show overdue`.
- No trailing period, no ticket numbers, no people's names.
- The FE and BE items of one change share the same wording after the prefix where that still reads correctly, so they are easy to pair.

## Body: PBI / User Story (`[FE]` / `[BE]`)

Goes in `System.Description` with `format: "Markdown"`.

```markdown
## Objective
<What this item achieves and why, in 1–3 plain sentences. A reader should know what "done" means from this alone.>

## Screenshot / Design
<Embedded image or design link: ![<what it shows>](<url>) or [Design](<link>).
If none was provided, write "None provided." If a local file must be attached after creation, write "To be attached: <file name>".>

## Business logic
<The rules the correct behaviour must follow, as a numbered list. Include conditions, edge cases, permissions, validation and what happens on failure. For [BE] items, include the inputs and outputs that change (endpoint, payload fields, data written). For [FE] items, include what the user sees and does.>
1. ...
```

## Body: Bug (`[FE]` / `[BE]`)

Bugs get the same body with **Repro steps** added after the objective. On Bug work items it goes in `Microsoft.VSTS.TCM.ReproSteps` (the Bug form shows Repro Steps instead of Description) with `format: "Markdown"`. If the project's Bug type has no such field, use `System.Description`.

```markdown
## Objective
<What is broken and what should happen instead, 1–3 sentences.>

## Repro steps
1. <Environment / account role / starting page>
2. <Action>
3. <Action>

**Actual:** <what happens now>
**Expected:** <what should happen>

## Screenshot / Design
<As above. A screenshot of the broken state is preferred.>

## Business logic
<The rules the correct behaviour must follow, numbered.>
1. ...
```

## Body: Feature (`[FT]`)

Goes in `System.Description` with `format: "Markdown"`. Write one short paragraph or less (no headings, no lists) saying what the feature delivers and why. The details live in the child items.

```markdown
<What the feature delivers and why, in one paragraph or less.>
```

## Other fields

| Field | ADO field | When |
|---|---|---|
| Area path | `System.AreaPath` | Always the area the user chooses for this batch (asked every time) |
| Iteration | `System.IterationPath` | The team's active sprint, unless the user names another. If there is no active sprint, the iteration the user chooses |
| Priority | `Microsoft.VSTS.Common.Priority` | Only if the user gives one (1 highest – 4) |
| Severity | `Microsoft.VSTS.Common.Severity` | Bugs, only if the user gives one |
| Estimate | `Microsoft.VSTS.Scheduling.Effort` (Scrum) or `Microsoft.VSTS.Scheduling.StoryPoints` (Agile) | Only if the user gives one. Never guess. |

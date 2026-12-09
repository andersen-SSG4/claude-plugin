---
version: 0.3.0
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

## Testing resource
<What a tester needs to reach and exercise this. Keep only the lines that apply; see "Testing resource checklist" below.>
- **Platform:** <Web / Mobile (Android, iOS) / both; app flavour (BinusMaya or SatuConnect) and minimum app version if it matters>
- **Account:** <role category (Student / Lecturer / Assistant / Admin) and which test account or where to find it; for lecturers, the teaching sub-role if it matters. Never a password.>
- **Active role:** <academic career + institution to switch to in the role menu (code and description, e.g. `<career code>` Online Undergraduate) and academic period (code and description; say so if it is not the running period)>
- **Course / class / session:** <course title and class code, session number, and the session state needed (active, ended, not started)>
- **Item:** <the assessment / resource / forum thread to open: title, type and the state it must be in (published, open dates, attempts left, late allowed, individual or group)>
- **Scenario setup:** <ordered steps to create the data, naming who does each step, e.g. 1. Lecturer (web): create and publish an individual objective assessment in session 3 with a past due date and late allowed. 2. Student: open it from session 3.>
- **Prerequisites:** <privileges, device needs (Wi-Fi, location, camera), and anything that would block the path (pending blocking announcement, unpaid status, offline)>
```

## Body: Bug (`[FE]` / `[BE]`)

Bugs get the same body with **Repro steps** added after the objective; Testing resource stays last. On Bug work items the body goes in `Microsoft.VSTS.TCM.ReproSteps` (the Bug form shows Repro Steps instead of Description) with `format: "Markdown"`. If the project's Bug type has no such field, use `System.Description`.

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

## Testing resource
<As above, covering what is needed to reproduce the bug and to verify the fix. Use the same account and context as the repro steps.>
- **Platform:** ...
- **Account:** ...
- **Active role:** ...
- **Course / class / session:** ...
- **Item:** ...
- **Scenario setup:** ...
- **Prerequisites:** ...
```

## Testing resource checklist

Where a BinusMaya 7 (BM7) feature lives decides what the tester must have. Both web and mobile start the same way: sign in, have the right **active role** (role category + academic career + institution, switched from the role menu; switching resets navigation), pick the **academic period** on the page (it defaults to the running period), then Course → class → session → item. Use it to decide which lines the Testing resource needs, and mark anything the request doesn't say `[needs testing resource]`.

| Feature area | What the tester needs |
|---|---|
| Session content (PDF, video, link, SCORM, LTI) | Class code, session number, resource title. The resource must be open (locked resources can't be opened). LTI also needs its start date passed and the book redeemed. |
| Assessment, student | Student account enrolled in the class, the session it is in, and an assessment that is **published** (drafts are hidden), within its date window or late allowed, with attempts left. State individual or group; for group, a student who is in a group. Timed, exam (exam pass and eligibility) and re-attempt-after-scoring cases need saying. |
| Assessment, lecturer | **Web only**: mobile can't create, publish or score assessments. Lecturer account teaching the class (the right teaching sub-role for exam scoring), plus a student who has submitted when scoring is under test. Usually needs a lecturer and a student enrolled in the **same class**. |
| Forum | Class code and session number. The session must allow posting (usually it has to be active). Creating a thread or replying needs the matching forum privilege, and the thread must be open. For a group forum, say which group. |
| Video conference / virtual class | Session with a meeting. Joining opens about 30 minutes before the start and closes when the session ends. Zoom sessions also need Zoom available and the declaration submitted. |
| Attendance | Wi-Fi attendance is **mobile only** and needs Wi-Fi, location (precise on iOS) and the campus network. QR attendance needs camera and location. Some academic careers don't show the attendance summary. |
| Gradebook | Student account and period; scores show only once published. A blocking announcement on the account hides it. |
| Upload material / restriction (lecturer) | Lecturer with the add-resource (and add-restriction) privilege on that class and session. |

Common blockers to mention when they apply: a pending blocking or mandatory announcement, an unpaid-fee block on web, an outdated mobile app (forced update), and being offline. Test each role in its own browser profile or device, because the web app keeps some flags per browser rather than per account.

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

---
name: <kebab-case-name>
urls: [<glob of URLs this applies to>, ...]
intents: [<short phrases a user would say>, ...]
inputs: [<values the orchestrator must fill in, e.g. PR_ID>]
outward_facing: <none | list the steps that submit/send/delete and need user OK>
last_verified: <YYYY-MM-DD>
---

# <Title>

Written for browse-runner (Haiku, low effort). Follow the steps literally; do not improvise.

## Preconditions

- <login state, account, which page you must start on>

## Steps

Each step is one runner call. Copy the code as is, replacing `{INPUT}` placeholders.

### 1. <name>
- Do: <one action>
- Code (if a selector was proven stable):
  ```js
  await page.goto(`https://.../{INPUT}`);
  ```
- Done when: <URL/heading/text that proves it>
- If not: <the known alternative, or "report FAILED">

### 2. <name>
...

## Return

- <exact fields to report back, and where on the page they are>

## Known pitfalls

- <redirects, slow loads, lazy lists, controls that look like X but are Y>

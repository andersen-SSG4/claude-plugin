#!/usr/bin/env node
// Finds the Azure DevOps work items a pull request should link, the way the web "New pull request" page does:
// items linked to the source branch, items linked to the commits the PR brings in, plus #123 / AB#123 mentions
// in those commit messages. The REST API (and so the ADO MCP server) links only what the create call lists.
//
// Usage:
//   node find-work-items.mjs --source <branch> --target <branch> [--remote origin] [--repo-dir .]   before creating a PR
//   node find-work-items.mjs --pr <id> [--remote origin] [--repo-dir .]                             an existing PR, merged or not
// With --source/--target the commits come from the local git range <remote>/<target>..<remote>/<source> (fetch first);
// with --pr they come from the PR itself, so it also works after the PR is merged. For a completed PR it also reports
// the merge commit and, per work item, whether it has the "Fixed in Commit" link to it that Azure DevOps adds on
// completion to work items that were linked to the PR before it completed.
// Prints JSON. Needs git, Node.js 20+, and either AZURE_DEVOPS_EXT_PAT or a signed-in `az` CLI.

import { execFileSync } from "node:child_process";

const ADO_RESOURCE_ID = "499b84ac-1321-427f-aa17-267ca6975798"; // Azure DevOps' fixed Entra resource ID
const API_VERSION = "7.1";
const MAX_COMMITS = 500;
const ARTIFACT_QUERY_BATCH = 100;
const WORK_ITEM_BATCH = 200;
const MENTION_PATTERN = /(?:\bAB)?#(\d{3,})\b/g;
const IS_WINDOWS = process.platform === "win32";

function parseArgs(argv) {
  const args = { remote: "origin", repoDir: "." };
  for (let i = 0; i < argv.length; i += 2) {
    const key = argv[i].replace(/^--/, "").replace(/-(\w)/g, (_, c) => c.toUpperCase());
    args[key] = argv[i + 1];
  }
  if (!args.pr && (!args.source || !args.target)) fail("Pass --source <branch> and --target <branch>, or --pr <id>.");
  return args;
}

function fail(message) {
  console.error(`ERROR: ${message}`);
  process.exit(1);
}

function run(command, commandArgs, cwd) {
  return execFileSync(command, commandArgs, { cwd, encoding: "utf8", shell: IS_WINDOWS, stdio: ["ignore", "pipe", "pipe"] }).trim();
}

function stripRefsHeads(branch) {
  return branch.replace(/^refs\/heads\//, "");
}

// https://[user@]dev.azure.com/<org>/<project>/_git/<repo>, <org>.visualstudio.com/<project>/_git/<repo>,
// or git@ssh.dev.azure.com:v3/<org>/<project>/<repo>
function parseRemote(url) {
  const patterns = [
    /dev\.azure\.com\/([^/]+)\/([^/]+)\/_git\/([^/?#]+)/,
    /\/\/(?:[^@/]+@)?([^./]+)\.visualstudio\.com\/(?:DefaultCollection\/)?([^/]+)\/_git\/([^/?#]+)/,
    /ssh\.dev\.azure\.com:v3\/([^/]+)\/([^/]+)\/([^/?#]+)/,
  ];
  for (const pattern of patterns) {
    const match = pattern.exec(url);
    if (match) {
      const [org, project, repo] = match.slice(1).map((part) => decodeURIComponent(part.replace(/\.git$/, "")));
      return { org, project, repo };
    }
  }
  fail(`The remote URL is not an Azure DevOps Git URL: ${url}`);
}

function authHeader() {
  const pat = process.env.AZURE_DEVOPS_EXT_PAT;
  if (pat) return `Basic ${Buffer.from(`:${pat}`).toString("base64")}`;
  try {
    const token = run("az", ["account", "get-access-token", "--resource", ADO_RESOURCE_ID, "--query", "accessToken", "-o", "tsv"]);
    return `Bearer ${token}`;
  } catch {
    fail("No Azure DevOps credentials: set AZURE_DEVOPS_EXT_PAT or run `az login`.");
  }
}

async function adoRequest(url, auth, body) {
  const response = await fetch(url, {
    method: body ? "POST" : "GET",
    headers: { Authorization: auth, "Content-Type": "application/json" },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (!response.ok) fail(`${response.status} ${response.statusText} from ${url.split("?")[0]}`);
  return response.json();
}

function chunk(items, size) {
  const chunks = [];
  for (let i = 0; i < items.length; i += size) chunks.push(items.slice(i, i + size));
  return chunks;
}

function commitsInBranchRange(repoDir, remote, source, target) {
  const range = `${remote}/${target}..${remote}/${source}`;
  const output = run("git", ["log", `--max-count=${MAX_COMMITS}`, "--format=%H%x1f%B%x1e", range], repoDir);
  return output
    .split("\x1e")
    .map((record) => record.trim())
    .filter(Boolean)
    .map((record) => {
      const [sha, message = ""] = record.split("\x1f");
      return { sha, message };
    });
}

function addSource(found, id, source) {
  const sources = found.get(id) ?? new Set();
  sources.add(source);
  found.set(id, sources);
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const remoteUrl = run("git", ["remote", "get-url", args.remote], args.repoDir);
  const { org, project, repo } = parseRemote(remoteUrl);
  const base = `https://dev.azure.com/${encodeURIComponent(org)}`;
  const projectBase = `${base}/${encodeURIComponent(project)}`;
  const auth = authHeader();

  const repository = await adoRequest(`${projectBase}/_apis/git/repositories/${encodeURIComponent(repo)}?api-version=${API_VERSION}`, auth);
  const artifactPrefix = `${repository.project.id}%2F${repository.id}`;
  const pullRequestBase = `${projectBase}/_apis/git/repositories/${repository.id}/pullRequests/${args.pr}`;

  let source = args.source && stripRefsHeads(args.source);
  let target = args.target && stripRefsHeads(args.target);
  let commits;
  let alreadyLinked = [];
  let status = null;
  let mergeCommit = null;
  if (args.pr) {
    const pullRequest = await adoRequest(`${pullRequestBase}?api-version=${API_VERSION}`, auth);
    source = stripRefsHeads(pullRequest.sourceRefName);
    target = stripRefsHeads(pullRequest.targetRefName);
    status = pullRequest.status;
    mergeCommit = status === "completed" ? pullRequest.lastMergeCommit?.commitId ?? null : null;
    const prCommits = await adoRequest(`${pullRequestBase}/commits?$top=${MAX_COMMITS}&api-version=${API_VERSION}`, auth);
    commits = (prCommits.value ?? []).map(({ commitId, comment }) => ({ sha: commitId, message: comment ?? "" }));
    const linked = await adoRequest(`${pullRequestBase}/workitems?api-version=${API_VERSION}`, auth);
    alreadyLinked = (linked.value ?? []).map(({ id }) => Number(id));
  } else {
    commits = commitsInBranchRange(args.repoDir, args.remote, source, target);
  }

  const branchUri = `vstfs:///Git/Ref/${artifactPrefix}%2FGB${encodeURIComponent(source)}`;
  const commitUris = new Map(commits.map(({ sha }) => [`vstfs:///Git/Commit/${artifactPrefix}%2F${sha}`, sha]));

  const found = new Map();
  for (const uris of chunk([branchUri, ...commitUris.keys()], ARTIFACT_QUERY_BATCH)) {
    const result = await adoRequest(`${projectBase}/_apis/wit/artifacturiquery?api-version=${API_VERSION}`, auth, { artifactUris: uris });
    for (const [uri, workItems] of Object.entries(result.artifactUrisQueryResult ?? {})) {
      const linkSource = uri === branchUri ? "branch link" : `commit link ${commitUris.get(uri)?.slice(0, 9)}`;
      for (const { id } of workItems) addSource(found, id, linkSource);
    }
  }
  for (const { sha, message } of commits) {
    for (const [, id] of message.matchAll(MENTION_PATTERN)) addSource(found, Number(id), `mentioned in ${sha.slice(0, 9)}`);
  }
  for (const id of alreadyLinked) addSource(found, id, "already linked to the PR");

  const linkedToMergeCommit = new Set();
  if (mergeCommit) {
    const mergeCommitUri = `vstfs:///Git/Commit/${artifactPrefix}%2F${mergeCommit}`;
    const result = await adoRequest(`${projectBase}/_apis/wit/artifacturiquery?api-version=${API_VERSION}`, auth, { artifactUris: [mergeCommitUri] });
    for (const workItems of Object.values(result.artifactUrisQueryResult ?? {})) {
      for (const { id } of workItems) linkedToMergeCommit.add(id);
    }
  }

  const details = new Map();
  for (const ids of chunk([...found.keys()], WORK_ITEM_BATCH)) {
    const fields = "System.Title,System.WorkItemType,System.State";
    const result = await adoRequest(`${base}/_apis/wit/workitems?ids=${ids.join(",")}&fields=${fields}&errorPolicy=omit&api-version=${API_VERSION}`, auth);
    for (const item of result.value ?? []) {
      if (item) details.set(item.id, item.fields);
    }
  }

  const workItems = [...found.entries()]
    .filter(([id]) => details.has(id)) // drops #123 mentions that aren't real work items
    .map(([id, sources]) => {
      const fields = details.get(id);
      return {
        id,
        title: fields["System.Title"],
        type: fields["System.WorkItemType"],
        state: fields["System.State"],
        sources: [...sources],
        alreadyLinked: alreadyLinked.includes(id),
        ...(mergeCommit ? { mergeCommitLinked: linkedToMergeCommit.has(id) } : {}),
      };
    })
    .sort((a, b) => a.id - b.id);

  console.log(JSON.stringify({
    org, project, repository: repository.name, repositoryId: repository.id, projectId: repository.project.id,
    pullRequest: args.pr ? Number(args.pr) : null, status, mergeCommit, source, target, commitsChecked: commits.length, commitsTruncated: commits.length === MAX_COMMITS, workItems,
  }, null, 2));
}

main().catch((error) => fail(error.message));

#!/bin/bash
# Registers the Azure DevOps MCP server (@azure-devops/mcp) as "ado" for the current user,
# in Claude Code (default) or in Codex / the ChatGPT desktop app.
# Usage: setup-ado-mcp.sh [--client claude|codex] [ado-organization]
#   With no organization, uses "organization" from the per-user config file.
#   On success, saves the organization to that file if it has none yet.
# Per-user config (key=value lines), unless ADO_BACKLOG_CONFIG is set:
#   claude: $HOME/.claude/ado-backlog/config
#   codex:  ${CODEX_HOME:-$HOME/.codex}/ado-backlog/config
# Must stay compatible with macOS /bin/bash 3.2.
set -u

CLIENT=claude
if [ "${1:-}" = "--client" ]; then
  CLIENT="${2:-}"
  shift 2 2>/dev/null || shift $#
fi
case "$CLIENT" in
  claude) DEFAULT_CONFIG="$HOME/.claude/ado-backlog/config" ;;
  codex)  DEFAULT_CONFIG="${CODEX_HOME:-$HOME/.codex}/ado-backlog/config" ;;
  *) echo "error: --client must be 'claude' or 'codex'" >&2; exit 2 ;;
esac
CONFIG="${ADO_BACKLOG_CONFIG:-$DEFAULT_CONFIG}"

config_get() {
  [ -f "$CONFIG" ] || return 0
  sed -n "s/^$1=//p" "$CONFIG" | tail -n 1
}

config_set_if_empty() {
  if [ -n "$(config_get "$1")" ]; then return 0; fi
  mkdir -p "$(dirname "$CONFIG")"
  if [ -f "$CONFIG" ] && grep -q "^$1=" "$CONFIG"; then
    # Rewrite via a temp file: portable across BSD (macOS) and GNU (Linux, Git Bash) sed.
    sed "s/^$1=.*/$1=$2/" "$CONFIG" > "$CONFIG.tmp" && mv "$CONFIG.tmp" "$CONFIG"
  else
    printf '%s=%s\n' "$1" "$2" >> "$CONFIG"
  fi
}

ORG="${1:-}"
[ -n "$ORG" ] || ORG="$(config_get organization)"
if [ -z "$ORG" ]; then
  echo "usage: $0 [--client claude|codex] <ado-organization>   (the <org> in https://dev.azure.com/<org>)" >&2
  echo "       or set organization=<org> in $CONFIG" >&2
  exit 2
fi
case "$ORG" in
  *[!A-Za-z0-9._-]*) echo "error: organization name has unexpected characters: $ORG" >&2; exit 2 ;;
esac

if [ "$CLIENT" = claude ]; then
  CLI="${CLAUDE_CODE_EXECPATH:-claude}"
  APP="Claude Code"
else
  CLI="${CODEX_BIN:-codex}"
  # The Codex / ChatGPT desktop app bundles the CLI without putting it on PATH.
  if ! command -v "$CLI" >/dev/null 2>&1; then
    c=/Applications/ChatGPT.app/Contents/Resources/codex-cli/bin/codex
    if [ -x "$c" ]; then CLI="$c"; fi
  fi
  APP="Codex"
fi
if ! command -v "$CLI" >/dev/null 2>&1 && [ ! -x "$CLI" ]; then
  echo "error: $CLIENT CLI not found (tried '$CLI')" >&2
  exit 1
fi

if "$CLI" mcp get ado >/dev/null 2>&1; then
  echo "ALREADY_CONFIGURED: an MCP server named 'ado' already exists. Nothing changed."
  exit 0
fi

if ! command -v npx >/dev/null 2>&1; then
  echo "error: npx not found. Install Node.js 20 or later first." >&2
  exit 1
fi
NODE_MAJOR="$(node -v 2>/dev/null | sed -E 's/^v([0-9]+).*/\1/')"
if [ -z "$NODE_MAJOR" ] || [ "$NODE_MAJOR" -lt 20 ]; then
  echo "error: Node.js 20 or later is required (found: $(node -v 2>/dev/null || echo none))." >&2
  exit 1
fi

add_server() {
  # Claude Code needs --scope user; Codex always writes the user's config.toml.
  if [ "$CLIENT" = claude ]; then set -- --scope user ado; else set -- ado; fi
  case "$(uname -s 2>/dev/null)" in
    MINGW*|MSYS*|CYGWIN*)
      # Native Windows: stdio servers launched with npx need the "cmd /c" wrapper.
      # MSYS_NO_PATHCONV stops Git Bash from rewriting "/c" into a drive path.
      MSYS_NO_PATHCONV=1 "$CLI" mcp add "$@" -- cmd /c npx -y @azure-devops/mcp "$ORG" ;;
    *)
      "$CLI" mcp add "$@" -- npx -y @azure-devops/mcp "$ORG" ;;
  esac
}

if add_server; then
  config_set_if_empty organization "$ORG"
  echo "ADDED: 'ado' MCP server for organization '$ORG' ($APP, user config). Saved to $CONFIG."
  echo "Restart $APP (or start a new session) so the ado tools load. The first ADO call may open a Microsoft sign-in in the browser."
else
  echo "error: '$CLIENT mcp add' failed." >&2
  exit 1
fi

# 21st MCP setup

Two ways to get the 21st MCP server (UI component search, generation and
publishing from [21st.dev](https://21st.dev)). Both talk to the same HTTP
endpoint and read the same environment variable — pick one.

Generate an API key at https://21st.dev/mcp first, then:

```bash
export API_KEY_21ST="..."      # add to your shell profile so it persists
```

## Option A — plugin (recommended)

Bundles the MCP server *and* the four 21st skills (`21st-ai`, `21st-cli-use`,
`21st-registry`, `21st-design-sync`) in one install:

```
/plugin marketplace add 21st-dev/claude-code-plugin
/plugin install 21st@21st
```

Installs at user scope, so it applies to every project. Costs ~956 tokens
of always-on context for the skill descriptions.

## Option B — this repo's `.mcp.json`

The committed `.mcp.json` registers the server at project scope, for this
repo only, with no skills. Start Claude Code in the repo root and approve
the `21st` server when prompted.

Both options use `${API_KEY_21ST}`, so the key is never committed. If you
install the plugin, this file becomes a redundant duplicate of the same
server — harmless, but you can delete it.

Verify either way with `/mcp` in-session, or `claude mcp list`.

## Notes

- **Magic MCP is now the 21st MCP.** The old `@21st-dev/magic` stdio server
  (`npx -y @21st-dev/magic@latest API_KEY="..."`) still works as a thin
  compatibility proxy forwarding to this same endpoint, but new setups
  should use the HTTP server directly. Delete any stale `@21st-dev/magic`
  entry rather than running both.
- **Old Magic console API keys were reset** and no longer authenticate.
  If you configured Magic MCP previously, generate a fresh key.
- Avoid `claude mcp add ... --header "x-api-key: <literal key>"` — it writes
  the key in plaintext to `~/.claude.json`. Use the env var instead.
- Legacy tool names (`21st_magic_component_builder`, `logo_search`, ...) are
  still accepted and translated server-side. Current names are `generate`,
  `search`, `get_inspiration`, `search_logo`.
- The old `/ui` and `/21` trigger phrases are gone — just ask in natural
  language.

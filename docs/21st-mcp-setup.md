# 21st MCP setup

`.mcp.json` in the repo root registers the 21st MCP server (UI component
search and generation from [21st.dev](https://21st.dev)).

## Getting a key

1. Generate an API key at https://21st.dev/mcp
2. Export it before launching Claude Code:

   ```bash
   export TWENTY_FIRST_API_KEY="..."
   ```

   Put it in your shell profile (or a local secret manager) so it persists.
   The key is read from the environment — never commit it.

3. Start Claude Code in this repo and approve the `21st` server when prompted.

Check it connected with `/mcp`, or `claude mcp list`.

## Notes

- **Magic MCP is now the 21st MCP.** The old `@21st-dev/magic` stdio server
  (`npx -y @21st-dev/magic@latest API_KEY="..."`) still works as a thin
  compatibility proxy, but it forwards to this same HTTP endpoint. New setups
  should use the HTTP server directly, as configured here.
- **Old Magic console API keys were reset** and no longer authenticate
  anywhere. If you configured Magic MCP previously, generate a fresh key.
- Alternative to editing config by hand:

  ```bash
  npx @21st-dev/cli@latest init --client claude
  ```

- Legacy tool names (`21st_magic_component_builder`, `logo_search`, ...) are
  still accepted and translated server-side. Current names are `generate`,
  `search`, `get_inspiration`, `search_logo`.
- The old `/ui` and `/21` trigger phrases are gone — just ask in natural
  language.

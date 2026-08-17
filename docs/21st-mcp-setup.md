# 21st MCP setup

The 21st MCP server (UI component search, generation and publishing from
[21st.dev](https://21st.dev)) now comes from the `21st@21st` plugin, which
ships its own server declaration. There is no separate `.mcp.json` in this
repo — an earlier version had one, and it was removed because it declared a
second server under the same name.

For how the plugin is enabled on each surface — terminal, desktop, cloud —
see [design-plugins-setup.md](./design-plugins-setup.md).

## API key

Generate one at https://21st.dev/mcp, then export it under the name the
plugin reads:

```bash
echo 'export API_KEY_21ST="..."' >> ~/.zshrc
source ~/.zshrc
```

GUI apps don't read your shell profile. For the Desktop app on macOS, use
`launchctl setenv API_KEY_21ST "..."` and restart the app, or set it in the
local environment editor (environment dropdown in the prompt box, hover
**Local**, gear icon).

Verify with `claude mcp list` — you want `✓ Connected`. `! Needs
authentication` means the key is missing or wrong, *unless* the domain is
firewalled, which produces the same message.

## Notes

- **Magic MCP is now the 21st MCP.** The old `@21st-dev/magic` stdio server
  still works as a thin compatibility proxy forwarding to the same
  endpoint, but new setups should use the plugin. Delete any stale
  `@21st-dev/magic` entry rather than running both.
- **Old Magic console API keys were reset** and no longer authenticate.
  If you configured Magic MCP previously, generate a fresh key.
- Avoid `claude mcp add ... --header "x-api-key: <literal key>"` — it writes
  the key in plaintext to `~/.claude.json`. Use the env var instead.
- Legacy tool names (`21st_magic_component_builder`, `logo_search`, ...) are
  still accepted and translated server-side. Current names are `generate`,
  `search`, `get_inspiration`, `search_logo`.
- The old `/ui` and `/21` trigger phrases are gone — just ask in natural
  language.

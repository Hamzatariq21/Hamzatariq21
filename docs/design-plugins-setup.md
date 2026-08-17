# Design plugins across Claude surfaces

Two Claude Code plugins:

| Plugin | Marketplace | Provides | Needs network? |
| --- | --- | --- | --- |
| `21st@21st` | `21st-dev/claude-code-plugin` | 4 skills + the 21st MCP server (live component catalog) | Yes — `21st.dev` + an API key |
| `ui-ux-pro-max@ui-ux-pro-max-skill` | `nextlevelbuilder/ui-ux-pro-max-skill` | 7 skills + a local design database | No — fully offline |

Each surface loads plugins differently. There is no single switch that
covers all of them.

## Terminal CLI

```
/plugin marketplace add 21st-dev/claude-code-plugin
/plugin install 21st@21st
/plugin marketplace add nextlevelbuilder/ui-ux-pro-max-skill
/plugin install ui-ux-pro-max@ui-ux-pro-max-skill
```

Installs at user scope into `~/.claude/settings.json`, so it applies to
every project on the machine. Verify with `claude plugin list`.

## Desktop app — Code tab

Local Code-tab sessions read the same `~/.claude` as the CLI, so the
install above already covers them. Nothing extra to do.

To install from the app instead, use **Customize** in the sidebar, or the
**+** button next to the prompt box.

Note the **Cowork** tab is separate: it sources skills and plugins from the
Customize configuration synced through your claude.ai account, *not* from
`~/.claude`. Enabling a plugin for the Code tab does not enable it there.

## Cloud sessions (claude.ai/code)

Plugins installed locally or from the desktop app are **not** available in
cloud sessions — each session starts from a fresh container. Two ways to
fix that:

**Per repository** — commit `.claude/settings.json` declaring
`extraKnownMarketplaces` and `enabledPlugins`. Claude Code installs the
plugins at session start. This repo already has one; copy it into any other
repo that wants the same set. Portable and reviewable, but per-repo.

**Per environment** — paste `scripts/cloud-setup.sh` into the **Setup
script** field of your cloud environment (claude.ai/code, cloud icon above
the message box, gear icon on the environment). It writes the same keys
into the container's user settings, covering every repo you open in that
environment.

The setup script runs once, then the filesystem is snapshotted and reused,
so later sessions start with the plugins already present.

## Chat (claude.ai and the Desktop Chat tab)

Claude Code plugins do not apply here at all. Chat has its own Skills
system, managed under claude.ai settings. Installing these plugins does
nothing for chat conversations.

## Network caveat for 21st

`ui-ux-pro-max` works everywhere — its database ships inside the plugin.

The 21st MCP server needs to reach `https://21st.dev/api/mcp`, which is not
on the cloud **Trusted** allowlist. For cloud sessions, set the
environment's network access to **Custom**, add `21st.dev` to **Allowed
domains**, and tick *"Also include default list of common package
managers"* so npm and PyPI keep working.

It also needs `API_KEY_21ST` set. Cloud environments have no secrets store
and their variables are readable by anyone using the environment, so weigh
that before putting the key there. The 21st *skills* still load and work
without the MCP server; only the live catalog lookups fail.

## Token cost

Both plugins are always-on once enabled:

| Plugin | Always-on | Heaviest on-invoke |
| --- | --- | --- |
| `21st` | ~956 tok | `21st-registry` ~2.7k |
| `ui-ux-pro-max` | ~1,082 tok | `ui-ux-pro-max` ~6.3k |

~2,038 tokens on every session before any work starts. `claude plugin
disable <name>` drops one without uninstalling it.

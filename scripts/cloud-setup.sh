#!/bin/bash
# Cloud environment setup script for claude.ai/code.
#
# Paste the contents of this file into the Setup script field of your cloud
# environment (claude.ai/code -> cloud icon above the message box -> gear).
# It enables the 21st and ui-ux-pro-max plugins for EVERY cloud session in
# that environment, in any repository.
#
# For a single repository, prefer committing .claude/settings.json instead
# (see docs/design-plugins-setup.md) — no environment config needed.
#
# Merges into the existing user settings rather than overwriting them, and
# exits zero on failure so a bad merge never blocks the session from starting.

set -u

python3 - "${HOME:-/root}/.claude/settings.json" <<'PY' || true
import json, os, sys

path = sys.argv[1]
try:
    with open(path) as fh:
        cfg = json.load(fh)
except Exception:
    cfg = {}

cfg.setdefault("extraKnownMarketplaces", {}).update({
    "21st": {
        "source": {"source": "github", "repo": "21st-dev/claude-code-plugin"},
    },
    "ui-ux-pro-max-skill": {
        "source": {"source": "github", "repo": "nextlevelbuilder/ui-ux-pro-max-skill"},
    },
})
cfg.setdefault("enabledPlugins", {}).update({
    "21st@21st": True,
    "ui-ux-pro-max@ui-ux-pro-max-skill": True,
})

os.makedirs(os.path.dirname(path), exist_ok=True)
with open(path, "w") as fh:
    json.dump(cfg, fh, indent=2)
print(f"enabled design plugins in {path}")
PY

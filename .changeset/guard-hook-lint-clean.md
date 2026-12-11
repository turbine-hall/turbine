---
'@turbine-hall/turbine-cli': patch
---

The Cursor guard hook that `turbine init` installs (`.cursor/hooks/turbine-guard.mjs`) no longer fails ESLint's `no-useless-assignment` rule. Re-run `turbine init` to update an existing project.

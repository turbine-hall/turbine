# @turbine-hall/turbine-cli

## 0.9.0

### Minor Changes

- 5f6519e: Each task packet now includes `CHANGES.md`: every file in the change set (with counts) and object-level database architecture adds, removes and modifies for Prisma, SQL migrations, TypeORM entities, Drizzle, Sequelize and Knex, with raw data in `evidence/schema.json`.

### Patch Changes

- @turbine-hall/turbine-adapter-git@0.9.0
  - @turbine-hall/turbine-adapter-github@0.9.0
  - @turbine-hall/turbine-adapter-jira@0.9.0
  - @turbine-hall/turbine-adapter-tests@0.9.0
  - @turbine-hall/turbine-contracts@0.9.0
  - @turbine-hall/turbine-core@0.9.0
  - @turbine-hall/turbine-evidence-contract@0.9.0
  - @turbine-hall/turbine-executor@0.9.0
  - @turbine-hall/turbine-lineage-impact@0.9.0
  - @turbine-hall/turbine-models@0.9.0
  - @turbine-hall/turbine-skills@0.9.0
  - @turbine-hall/turbine-storage-sqlite@0.9.0
  - @turbine-hall/turbine-tools@0.9.0

## 0.8.0

### Minor Changes

- d678bdc: `.turbine/HOW_TO_DRIVE.md` now includes a Cursor rule to paste into `.cursor/rules/turbine.mdc`.
- d678bdc: Every assessment now asks the client at least 4 open questions about the requirement. When the model asks fewer, Turbine adds standard questions for that kind of work (feature, bug, maintenance), so a new task always waits in `NEEDS_CLARIFICATION` until the questions in `SPEC.md` are answered.

### Patch Changes

- d678bdc: The Cursor guard hook that `turbine init` installs (`.cursor/hooks/turbine-guard.mjs`) no longer fails ESLint's `no-useless-assignment` rule. Re-run `turbine init` to update an existing project.
- @turbine-hall/turbine-adapter-git@0.8.0
  - @turbine-hall/turbine-adapter-github@0.8.0
  - @turbine-hall/turbine-adapter-jira@0.8.0
  - @turbine-hall/turbine-adapter-tests@0.8.0
  - @turbine-hall/turbine-contracts@0.8.0
  - @turbine-hall/turbine-core@0.8.0
  - @turbine-hall/turbine-evidence-contract@0.8.0
  - @turbine-hall/turbine-executor@0.8.0
  - @turbine-hall/turbine-lineage-impact@0.8.0
  - @turbine-hall/turbine-models@0.8.0
  - @turbine-hall/turbine-skills@0.8.0
  - @turbine-hall/turbine-storage-sqlite@0.8.0
  - @turbine-hall/turbine-tools@0.8.0

## 0.7.3

### Patch Changes

- Render architect SPEC sections as human-readable markdown instead of JSON code fences.
- @turbine-hall/turbine-adapter-git@0.7.3
  - @turbine-hall/turbine-adapter-github@0.7.3
  - @turbine-hall/turbine-adapter-jira@0.7.3
  - @turbine-hall/turbine-adapter-tests@0.7.3
  - @turbine-hall/turbine-contracts@0.7.3
  - @turbine-hall/turbine-core@0.7.3
  - @turbine-hall/turbine-evidence-contract@0.7.3
  - @turbine-hall/turbine-executor@0.7.3
  - @turbine-hall/turbine-lineage-impact@0.7.3
  - @turbine-hall/turbine-models@0.7.3
  - @turbine-hall/turbine-skills@0.7.3
  - @turbine-hall/turbine-storage-sqlite@0.7.3
  - @turbine-hall/turbine-tools@0.7.3

## 0.7.2

### Patch Changes

- feat(cli): auto-create .turbine/.env on init and gate commands AT-759
- @turbine-hall/turbine-adapter-git@0.7.2
  - @turbine-hall/turbine-adapter-github@0.7.2
  - @turbine-hall/turbine-adapter-jira@0.7.2
  - @turbine-hall/turbine-adapter-tests@0.7.2
  - @turbine-hall/turbine-contracts@0.7.2
  - @turbine-hall/turbine-core@0.7.2
  - @turbine-hall/turbine-evidence-contract@0.7.2
  - @turbine-hall/turbine-executor@0.7.2
  - @turbine-hall/turbine-lineage-impact@0.7.2
  - @turbine-hall/turbine-models@0.7.2
  - @turbine-hall/turbine-skills@0.7.2
  - @turbine-hall/turbine-storage-sqlite@0.7.2
  - @turbine-hall/turbine-tools@0.7.2

## 0.7.1

### Patch Changes

- fix(cli): read CLI version from package.json instead of hardcoded 0.5.0
- @turbine-hall/turbine-adapter-git@0.7.1
  - @turbine-hall/turbine-adapter-github@0.7.1
  - @turbine-hall/turbine-adapter-jira@0.7.1
  - @turbine-hall/turbine-adapter-tests@0.7.1
  - @turbine-hall/turbine-contracts@0.7.1
  - @turbine-hall/turbine-core@0.7.1
  - @turbine-hall/turbine-evidence-contract@0.7.1
  - @turbine-hall/turbine-executor@0.7.1
  - @turbine-hall/turbine-lineage-impact@0.7.1
  - @turbine-hall/turbine-models@0.7.1
  - @turbine-hall/turbine-skills@0.7.1
  - @turbine-hall/turbine-storage-sqlite@0.7.1
  - @turbine-hall/turbine-tools@0.7.1

## 0.7.0

### Minor Changes

- Human-confirmed repository scope for orchestration folders and multi-repo tasks (AT-757). Architect spec-driven `write-specification` with optional `project.spec` defaults and SPEC.md rendering (AT-758). Decomposer GitHub fixture fixes for CI without `GITHUB_TOKEN`.

### Patch Changes

- @turbine-hall/turbine-adapter-git@0.7.0
  - @turbine-hall/turbine-adapter-github@0.7.0
  - @turbine-hall/turbine-adapter-jira@0.7.0
  - @turbine-hall/turbine-adapter-tests@0.7.0
  - @turbine-hall/turbine-contracts@0.7.0
  - @turbine-hall/turbine-core@0.7.0
  - @turbine-hall/turbine-evidence-contract@0.7.0
  - @turbine-hall/turbine-executor@0.7.0
  - @turbine-hall/turbine-lineage-impact@0.7.0
  - @turbine-hall/turbine-models@0.7.0
  - @turbine-hall/turbine-skills@0.7.0
  - @turbine-hall/turbine-storage-sqlite@0.7.0
  - @turbine-hall/turbine-tools@0.7.0

## 0.6.0

### Minor Changes

- Add task-decomposer role: split approved plans into small PR-sized subtasks and open one PR per subtask before execute.

### Patch Changes

- Updated dependencies
  - @turbine-hall/turbine-adapter-git@0.6.0
  - @turbine-hall/turbine-adapter-github@0.6.0
  - @turbine-hall/turbine-adapter-jira@0.6.0
  - @turbine-hall/turbine-adapter-tests@0.6.0
  - @turbine-hall/turbine-contracts@0.6.0
  - @turbine-hall/turbine-core@0.6.0
  - @turbine-hall/turbine-evidence-contract@0.6.0
  - @turbine-hall/turbine-executor@0.6.0
  - @turbine-hall/turbine-lineage-impact@0.6.0
  - @turbine-hall/turbine-models@0.6.0
  - @turbine-hall/turbine-skills@0.6.0
  - @turbine-hall/turbine-storage-sqlite@0.6.0
  - @turbine-hall/turbine-tools@0.6.0

## 0.5.2

### Patch Changes

- Ship sandboxed unattended execution, SPEC.md layout and assess improvements, and related CLI hardening since 0.5.1.
- Updated dependencies
  - @turbine-hall/turbine-adapter-git@0.5.2
  - @turbine-hall/turbine-adapter-github@0.5.2
  - @turbine-hall/turbine-adapter-jira@0.5.2
  - @turbine-hall/turbine-adapter-tests@0.5.2
  - @turbine-hall/turbine-contracts@0.5.2
  - @turbine-hall/turbine-core@0.5.2
  - @turbine-hall/turbine-evidence-contract@0.5.2
  - @turbine-hall/turbine-executor@0.5.2
  - @turbine-hall/turbine-lineage-impact@0.5.2
  - @turbine-hall/turbine-models@0.5.2
  - @turbine-hall/turbine-skills@0.5.2
  - @turbine-hall/turbine-storage-sqlite@0.5.2
  - @turbine-hall/turbine-tools@0.5.2

## 0.5.1

### Patch Changes

- 6842a05: Make packages publishable: ship factory assets with the CLI, add files/publishConfig, and Changesets release tooling.
- Updated dependencies [6842a05]
  - @turbine-hall/turbine-adapter-git@0.5.1
  - @turbine-hall/turbine-adapter-github@0.5.1
  - @turbine-hall/turbine-adapter-jira@0.5.1
  - @turbine-hall/turbine-adapter-tests@0.5.1
  - @turbine-hall/turbine-contracts@0.5.1
  - @turbine-hall/turbine-core@0.5.1
  - @turbine-hall/turbine-evidence-contract@0.5.1
  - @turbine-hall/turbine-executor@0.5.1
  - @turbine-hall/turbine-lineage-impact@0.5.1
  - @turbine-hall/turbine-models@0.5.1
  - @turbine-hall/turbine-skills@0.5.1
  - @turbine-hall/turbine-storage-sqlite@0.5.1
  - @turbine-hall/turbine-tools@0.5.1

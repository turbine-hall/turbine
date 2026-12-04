# @turbine-hall/turbine-cli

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

import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { RepoRefSchema, type WorkPackage } from '../../packages/contracts/dist/index.js';
import {
  expectedWorktreeRepoCount,
  savedWorktreesCoverScope,
  type RepoState,
} from '../../apps/cli/src/engine/changeset.js';

describe('prepareWorktrees orchestration', () => {
  it('rejects partial saved worktrees for orchestration scope', () => {
    const orch = mkdtempSync(join(tmpdir(), 'turbine-orch-wt-'));
    try {
      const repos = [
        RepoRefSchema.parse({ name: 'frontend', path: '/tmp/front', primary: true, baseBranch: 'main' }),
        RepoRefSchema.parse({ name: 'backend', path: '/tmp/back', baseBranch: 'main' }),
      ];
      const work = { id: 'work_orch', repositories: repos } as WorkPackage;
      expect(expectedWorktreeRepoCount(orch, work)).toBe(2);
      const partial: RepoState[] = [
        {
          name: 'backend',
          root: '/tmp/back',
          worktreePath: '/tmp/wt',
          branch: 'turbine/work_orch--backend',
          baseCommit: 'a'.repeat(40),
          headCommit: 'a'.repeat(40),
          checks: [],
          setup: [],
          primary: false,
        },
      ];
      expect(savedWorktreesCoverScope(orch, work, partial)).toBe(false);
      const complete: RepoState[] = [
        { ...partial[0]!, name: 'frontend', primary: true },
        partial[0]!,
      ];
      expect(savedWorktreesCoverScope(orch, work, complete)).toBe(true);
    } finally {
      rmSync(orch, { recursive: true, force: true });
    }
  });
});
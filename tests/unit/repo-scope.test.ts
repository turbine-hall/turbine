import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { describe, expect, it } from 'vitest';
import { defaultConfig } from '../../apps/cli/src/engine/project.js';
import {
  assertRepoScopeForPlan,
  mergeRepoScopeCommands,
  orchestrationProjectRoot,
  parseRepoScopeMarkdown,
  repoScopeBlockingUnknown,
  repositoryScopeFingerprint,
} from '../../apps/cli/src/engine/repo-scope.js';
import { RepoRefSchema } from '@turbine-hall/turbine-contracts';
import type { WorkPackage } from '@turbine-hall/turbine-contracts';

function gitInit(dir: string, origin: string) {
  spawnSync('git', ['init', '-b', 'main'], { cwd: dir });
  spawnSync('git', ['config', 'user.email', 't@e.st'], { cwd: dir });
  spawnSync('git', ['config', 'user.name', 't'], { cwd: dir });
  writeFileSync(join(dir, 'README.md'), 'x\n');
  spawnSync('git', ['add', 'README.md'], { cwd: dir });
  spawnSync('git', ['commit', '-m', 'init'], { cwd: dir });
  spawnSync('git', ['remote', 'add', 'origin', origin], { cwd: dir });
}

describe('repo-scope', () => {
  it('detects orchestration folder without git', () => {
    const root = mkdtempSync(join(tmpdir(), 'turbine-orch-'));
  try {
      expect(orchestrationProjectRoot(root)).toBe(true);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  it('parses REPO-SCOPE yaml with per-repo base branches', () => {
    const root = mkdtempSync(join(tmpdir(), 'turbine-scope-'));
    const front = join(root, 'frontend');
    const back = join(root, 'backend');
    mkdirSync(front);
    mkdirSync(back);
    gitInit(front, 'https://github.com/acme/frontend.git');
    gitInit(back, 'https://github.com/acme/backend.git');
    const md = `# Scope

\`\`\`yaml
repositories:
  - name: frontend
    include: true
    path: ${front}
    baseBranch: main
    primary: true
  - name: backend
    include: true
    path: ${back}
    baseBranch: test
\`\`\`
`;
    try {
      const repos = parseRepoScopeMarkdown(md, root, 'main');
      expect(repos).toHaveLength(2);
      expect(repos[0]!.baseBranch).toBe('main');
      expect(repos[0]!.primary).toBe(true);
      expect(repos[1]!.baseBranch).toBe('test');
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  it('blocks plan until orchestration scope is confirmed', () => {
    const work = {
      id: 'work_test',
      repositories: [],
    } as WorkPackage;
    const root = mkdtempSync(join(tmpdir(), 'turbine-orch2-'));
    try {
      const msg = repoScopeBlockingUnknown(work, root);
      expect(msg).toMatch(/REPO-SCOPE/);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  it('defaultConfig includes git.knownRepos', () => {
    const cfg = defaultConfig(tmpdir(), 'demo');
    expect(cfg.git.knownRepos).toEqual([]);
  });

  it('merges checks/setup from stored repos when the packet omits them', () => {
    const existing = [
      RepoRefSchema.parse({
        name: 'backend',
        path: '/tmp/backend',
        checks: ['node lint.mjs'],
        setup: ['npm ci'],
      }),
    ];
    const parsed = [
      RepoRefSchema.parse({
        name: 'backend',
        path: '/tmp/backend',
        checks: [],
        setup: [],
      }),
    ];
    const merged = mergeRepoScopeCommands(parsed, existing);
    expect(merged[0]!.checks).toEqual(['node lint.mjs']);
    expect(merged[0]!.setup).toEqual(['npm ci']);
  });

  it('rejects repos without a github origin at plan approval', () => {
    const root = mkdtempSync(join(tmpdir(), 'turbine-nogh-'));
    const extra = join(root, 'extra');
    mkdirSync(extra);
    gitInit(root, 'https://github.com/acme/primary.git');
    gitInit(extra, 'git@gitlab.com:acme/app.git');
    const work = {
      id: 'work_no_gh',
      repositories: [RepoRefSchema.parse({ name: 'extra', path: extra, baseBranch: 'main' })],
    } as WorkPackage;
    try {
      expect(() => assertRepoScopeForPlan(work, root)).toThrow(/github\.com origin/);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  it('detects repository scope fingerprint changes', () => {
    const a = [RepoRefSchema.parse({ name: 'a', path: '/a/one', baseBranch: 'main', primary: true })];
    const b = [RepoRefSchema.parse({ name: 'a', path: '/a/two', baseBranch: 'main', primary: true })];
    expect(repositoryScopeFingerprint(a)).not.toBe(repositoryScopeFingerprint(b));
  });
});
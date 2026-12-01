import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { describe, expect, it } from 'vitest';
import { defaultConfig } from '../../apps/cli/src/engine/project.js';
import {
  orchestrationProjectRoot,
  parseRepoScopeMarkdown,
  repoScopeBlockingUnknown,
} from '../../apps/cli/src/engine/repo-scope.js';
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
});
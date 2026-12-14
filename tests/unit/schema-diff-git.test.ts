import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
import { afterEach, describe, expect, it } from 'vitest';
import { computeFacts, type RepoState } from '../../apps/cli/src/engine/changeset.js';
import { computeSchemaDiff } from '../../apps/cli/src/engine/docs/schema-diff.js';

const dirs: string[] = [];
afterEach(() => {
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
});

function git(cwd: string, args: string[]): void {
  execFileSync('git', args, { cwd, stdio: 'pipe' });
}

function commit(cwd: string, message: string): string {
  git(cwd, ['add', '-A']);
  git(cwd, ['-c', 'user.email=t@t', '-c', 'user.name=t', 'commit', '-m', message, '--allow-empty']);
  return execFileSync('git', ['rev-parse', 'HEAD'], { cwd, encoding: 'utf8' }).trim();
}

describe('computeSchemaDiff against a real git change set', () => {
  it('reports Prisma field adds and SQL table adds as object-level changes', () => {
    const dir = mkdtempSync(join(tmpdir(), 'turbine-schema-'));
    dirs.push(dir);
    git(dir, ['init']);
    mkdirSync(join(dir, 'prisma'), { recursive: true });
    mkdirSync(join(dir, 'db/migrations'), { recursive: true });
    writeFileSync(join(dir, 'prisma/schema.prisma'), 'model User {\n  id String @id\n}\n');
    const base = commit(dir, 'base');

    writeFileSync(join(dir, 'prisma/schema.prisma'), 'model User {\n  id String @id\n  email String\n}\n');
    writeFileSync(
      join(dir, 'db/migrations/002_posts.sql'),
      'CREATE TABLE posts (\n  id uuid PRIMARY KEY,\n  title text NOT NULL\n);\n',
    );
    const head = commit(dir, 'schema');

    const repos: RepoState[] = [
      {
        name: 'app',
        root: dir,
        worktreePath: dir,
        branch: 'main',
        baseCommit: base,
        headCommit: head,
        checks: [],
        setup: [],
        primary: true,
      },
    ];
    const facts = computeFacts(repos);
    const diff = computeSchemaDiff(repos, facts);
    expect(diff.changes.some((c) => c.action === 'added' && c.name === 'User.email' && c.stack === 'prisma')).toBe(true);
    expect(diff.changes.some((c) => c.action === 'added' && c.kind === 'table' && c.name === 'posts' && c.stack === 'sql')).toBe(true);
    expect(diff.changes.some((c) => c.action === 'added' && c.name === 'posts.title')).toBe(true);
  });
});

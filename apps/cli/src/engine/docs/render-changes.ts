/**
 * CHANGES.md — per-task inventory of files touched and object-level DB architecture changes.
 * Filled from git after capture; never written by a model.
 */
import type { RepoFacts, RepoState } from '../changeset.js';
import type { WorkPackage } from '@turbine-hall/turbine-contracts';
import { computeSchemaDiff, type SchemaChange, type SchemaDiff } from './schema-diff.js';

const FILE_STATUS: Record<string, string> = { A: 'added', M: 'modified', D: 'deleted', T: 'type changed', R: 'renamed' };

function short(sha: string | undefined): string {
  return sha ? sha.slice(0, 12) : '—';
}

function countByAction(changes: SchemaChange[]): { added: number; removed: number; modified: number } {
  const out = { added: 0, removed: 0, modified: 0 };
  for (const c of changes) out[c.action] += 1;
  return out;
}

function renderSchemaSection(diff: SchemaDiff): string[] {
  const lines: string[] = ['## Database architecture', ''];
  if (!diff.changes.length && !diff.unparsed.length) {
    lines.push('_No database schema or migration files changed in this change set._');
    return lines;
  }
  const n = countByAction(diff.changes);
  lines.push(
    `Object-level summary: **${n.added}** added · **${n.removed}** removed · **${n.modified}** modified.`,
    '',
  );
  if (diff.changes.length) {
    lines.push('| Action | Kind | Object | Stack | Source | Detail |', '|---|---|---|---|---|---|');
    for (const c of diff.changes) {
      lines.push(
        `| ${c.action} | ${c.kind} | \`${c.name}\` | ${c.stack} | \`${c.source}\`${c.repo ? ` (${c.repo})` : ''} | ${c.detail ? esc(c.detail) : '—'} |`,
      );
    }
    lines.push('');
    for (const action of ['added', 'removed', 'modified'] as const) {
      const group = diff.changes.filter((c) => c.action === action);
      if (!group.length) continue;
      lines.push(`### ${action.charAt(0).toUpperCase()}${action.slice(1)}`, '');
      for (const c of group) {
        lines.push(`- **${c.kind}** \`${c.name}\` (${c.stack}${c.detail ? `: ${c.detail}` : ''}) — \`${c.source}\``);
      }
      lines.push('');
    }
  }
  if (diff.unparsed.length) {
    lines.push('### Could not parse', '');
    for (const u of diff.unparsed) {
      lines.push(`- \`${u.path}\` (${u.stack}, ${u.repo}): ${u.reason}`);
    }
    lines.push('');
  }
  lines.push('_Raw data: [evidence/schema.json](evidence/schema.json)._');
  return lines;
}

function esc(s: string): string {
  return s.replace(/\|/g, '\\|').replace(/\n/g, ' ');
}

export function renderChanges(input: {
  work: WorkPackage;
  repos: RepoState[];
  changeFacts: RepoFacts[];
  changeSetId?: string;
  implemented: boolean;
  schemaDiff: SchemaDiff;
}): string {
  const { work: w, repos, changeFacts, changeSetId, implemented, schemaDiff } = input;
  const lines: string[] = [
    `# Changes — ${w.title}`,
    '',
    `\`${w.id}\`${changeSetId ? ` · change set \`${short(changeSetId)}\`` : ''} · state \`${w.currentState}\``,
    '',
    '> Read from git — nothing in this file is written by an AI.',
    '',
  ];

  if (!implemented) {
    lines.push(
      '## Summary',
      '',
      '_Nothing committed yet. This file is filled from git once code is committed in the worktree and captured._',
      '',
      '## Files',
      '',
      '_No files yet._',
      '',
      '## Database architecture',
      '',
      '_No database changes yet._',
    );
    return lines.join('\n');
  }

  const fileCount = changeFacts.reduce((n, f) => n + f.files.length, 0);
  const insertions = changeFacts.reduce((n, f) => n + f.insertions, 0);
  const deletions = changeFacts.reduce((n, f) => n + f.deletions, 0);
  const db = countByAction(schemaDiff.changes);
  const dbLine =
    schemaDiff.changes.length || schemaDiff.unparsed.length
      ? `DB schema: **changed** (${db.added} added, ${db.removed} removed, ${db.modified} modified)`
      : 'DB schema: **none**';

  lines.push(
    '## Summary',
    '',
    `- **${fileCount}** file${fileCount === 1 ? '' : 's'} across **${repos.length}** repo${repos.length === 1 ? '' : 's'} (\`+${insertions}\` / \`-${deletions}\` lines)`,
    `- ${dbLine}`,
    '',
    '| Repo | Base → Head | Files | +/- |',
    '|---|---|---|---|',
  );
  for (const r of repos) {
    const f = changeFacts.find((x) => x.repo === r.name);
    lines.push(
      `| ${r.name} | \`${short(r.baseCommit)}\` → \`${short(r.headCommit)}\` | ${f?.files.length ?? 0} | ${f ? `+${f.insertions} / -${f.deletions}` : '—'} |`,
    );
  }

  lines.push('', '## Files', '');
  for (const f of changeFacts) {
    if (!f.files.length) continue;
    lines.push(`### ${f.repo}`, '', '| Status | Path |', '|---|---|');
    for (const file of f.files) {
      lines.push(`| ${FILE_STATUS[file.status[0] ?? ''] ?? file.status} | \`${file.path}\` |`);
    }
    lines.push('');
    for (const x of f.dependencies.added) lines.push(`- ➕ dependency \`${x.name}@${x.to}\` (${x.section})`);
    for (const x of f.dependencies.changed) lines.push(`- 🔄 dependency \`${x.name}\` ${x.from} → ${x.to}`);
    for (const x of f.dependencies.removed) lines.push(`- ➖ dependency \`${x.name}\``);
    if (f.dependencies.added.length || f.dependencies.changed.length || f.dependencies.removed.length) lines.push('');
    lines.push(
      `- Test files changed: ${f.testFilesChanged.length ? f.testFilesChanged.map((t) => `\`${t}\``).join(', ') : '**none**'}`,
      '',
    );
  }
  if (!fileCount) lines.push('_No files in the change set._', '');

  lines.push(...renderSchemaSection(schemaDiff));

  lines.push('', '<details><summary>How to inspect the diff</summary>', '', '```bash');
  for (const r of repos) lines.push(`cd "${r.worktreePath}" && git diff ${short(r.baseCommit)}...HEAD`);
  lines.push('```', '', '</details>');
  lines.push('', 'Also see [REVIEW.md](REVIEW.md) for traceability, AI review, checks and acceptance.');

  return lines.join('\n');
}

export function schemaDiffForPacket(repos: RepoState[], changeFacts: RepoFacts[], implemented: boolean): SchemaDiff {
  if (!implemented || !changeFacts.length) return { changes: [], unparsed: [] };
  return computeSchemaDiff(repos, changeFacts);
}

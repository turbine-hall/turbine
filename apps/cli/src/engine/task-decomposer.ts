import { spawnSync } from 'node:child_process';
import { mkdirSync, renameSync, unlinkSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { diffStat, resolveBaseCommit } from '@turbine-hall/turbine-adapter-git';
import { contentHash, createId, err, type WorkPackage } from '@turbine-hall/turbine-contracts';
import type { Capability, ToolAdapter } from '@turbine-hall/turbine-tools';
import { configAllows, type LanePrTarget } from './lane-pr.js';

export type DecompositionSubtask = {
  id: string;
  title: string;
  description: string;
  requirementIds: string[];
  files: string[];
  branchName: string;
  pr?: { number: number; url: string; head: string; headSha: string };
};

export type TaskDecomposition = {
  planHash: string;
  summary: string;
  subtasks: DecompositionSubtask[];
};

type InvokeResult<T> = { data: T; externalOperationId?: string };

async function invoke(
  target: LanePrTarget,
  capability: Capability,
  workId: string,
  args: Record<string, unknown>,
): Promise<InvokeResult<unknown>> {
  if (!target.adapter.capabilities.includes(capability)) {
    throw err('E_MISSING_CAPABILITY', `GitHub adapter does not support ${capability}`);
  }
  return target.adapter.invoke({
    capability,
    workId,
    arguments: { owner: target.owner, repo: target.repo, ...args },
    correlationId: createId('corr'),
  });
}

function branchSuffix(raw: unknown, fallbackId: string): string {
  const text = typeof raw === 'string' && raw.trim() ? raw.trim() : `st-${fallbackId}`;
  return text
    .toLowerCase()
    .replace(/[^a-z0-9/_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48) || `st-${fallbackId.toLowerCase()}`;
}

/** Keep the proposed name when unique; otherwise append a deterministic `-2`, `-3`, … suffix. */
function uniqueBranchNames(preferred: string[]): string[] {
  const used = new Set<string>();
  return preferred.map((name) => {
    let candidate = name;
    let n = 2;
    while (used.has(candidate)) {
      const base = name.slice(0, Math.max(1, 48 - `-${n}`.length));
      candidate = `${base}-${n}`;
      n += 1;
    }
    used.add(candidate);
    return candidate;
  });
}

export function normalizeDecomposition(content: unknown, planHash: string): TaskDecomposition {
  const body = (content && typeof content === 'object' ? content : {}) as {
    summary?: unknown;
    subtasks?: unknown;
  };
  const raw = Array.isArray(body.subtasks) ? body.subtasks : [];
  if (raw.length === 0) {
    throw err('E_INVALID_CONFIG', 'task-decomposer produced no subtasks');
  }
  const drafted = raw.map((entry, index) => {
    const row = (entry && typeof entry === 'object' ? entry : {}) as Record<string, unknown>;
    const id = typeof row.id === 'string' && row.id.trim() ? row.id.trim() : `ST${index + 1}`;
    const title = typeof row.title === 'string' && row.title.trim() ? row.title.trim() : `Subtask ${id}`;
    const description =
      typeof row.description === 'string' && row.description.trim()
        ? row.description.trim()
        : `Subtask ${id}`;
    const requirementIds = Array.isArray(row.requirementIds)
      ? row.requirementIds.filter((x): x is string => typeof x === 'string' && x.trim().length > 0)
      : [];
    const files = Array.isArray(row.files)
      ? row.files.filter((x): x is string => typeof x === 'string' && x.trim().length > 0)
      : [];
    return {
      id,
      title,
      description,
      requirementIds,
      files,
      preferredBranch: branchSuffix(row.branchName, id),
    };
  });
  const branches = uniqueBranchNames(drafted.map((d) => d.preferredBranch));
  const subtasks: DecompositionSubtask[] = drafted.map((d, i) => ({
    id: d.id,
    title: d.title,
    description: d.description,
    requirementIds: d.requirementIds,
    files: d.files,
    branchName: branches[i]!,
  }));
  return {
    planHash,
    summary: typeof body.summary === 'string' && body.summary.trim() ? body.summary.trim() : 'Task decomposition',
    subtasks,
  };
}

/**
 * Authored body fingerprint — excludes PR progress so approval survives resume persist.
 */
export function authoredDecompositionFingerprint(d: TaskDecomposition): string {
  return contentHash({
    planHash: d.planHash,
    summary: d.summary,
    subtasks: d.subtasks.map(({ id, title, description, requirementIds, files, branchName }) => ({
      id,
      title,
      description,
      requirementIds,
      files,
      branchName,
    })),
  });
}

/**
 * Parse agent-authored DECOMPOSITION.md into a TaskDecomposition.
 * Accepts either the engine-rendered table form or a simple:
 *
 * ## ST1: Title
 * Requirements: FR-001, FR-002
 * Files: a.ts, b.ts
 * Description text…
 */
export function parseDecompositionMarkdown(markdown: string, planHash: string): TaskDecomposition {
  const text = markdown.replace(/\r\n/g, '\n');
  const summaryMatch = text.match(/^##?\s*Summary\s*\n+([\s\S]*?)(?=\n##\s|\n###\s|\n\| Subtask |\n*$)/m);
  const summaryFromHeading = summaryMatch?.[1]?.trim();
  const proseSummary = [...text.matchAll(/^([^\n|#][^\n]*)\n/gm)]
    .map((m) => m[1]!.trim())
    .find((line) => line && !line.startsWith('Parent task:') && !line.startsWith('**Subtasks:'));
  const summary = summaryFromHeading || proseSummary || 'Task decomposition';

  // Prefer the rendered table when present so ### detail headings do not drop Requirements.
  const tableRows: Array<Record<string, unknown>> = [];
  for (const line of text.split('\n')) {
    const row = line.match(/^\|\s*(ST\d+)\s*\|\s*([^|]+)\|\s*([^|]+)\|/);
    if (!row) continue;
    const id = row[1]!.trim();
    const title = row[2]!.trim();
    const reqs = row[3]!.trim();
    if (reqs === 'Requirements' || id === 'Subtask') continue;
    const detail = text.match(new RegExp(`###\\s*${id}:[\\s\\S]*?(?=###\\s*ST|$)`, 'i'))?.[0] ?? '';
    const desc =
      detail
        .split('\n')
        .slice(1)
        .filter((l) => l.trim() && !l.startsWith('Files:') && !l.startsWith('Branch:'))
        .join('\n')
        .trim() || title;
    const files =
      detail
        .match(/Files:\s*(.+)/i)?.[1]
        ?.split(/[, ]+/)
        .map((s) => s.replace(/`/g, '').trim())
        .filter(Boolean) ?? [];
    const branchName = detail.match(/Branch:\s*`?([^`\n]+)`?/i)?.[1]?.trim();
    tableRows.push({
      id,
      title,
      description: desc,
      requirementIds: reqs === '—' ? [] : reqs.split(/[, ]+/).map((s) => s.trim()).filter(Boolean),
      files,
      branchName,
    });
  }
  if (tableRows.length > 0) {
    return normalizeDecomposition({ summary, subtasks: tableRows }, planHash);
  }

  const fromHeadings: Array<Record<string, unknown>> = [];
  const headingRe = /^##+\s+(ST\d+)\s*:\s*(.+)$/gim;
  const matches = [...text.matchAll(headingRe)];
  for (let i = 0; i < matches.length; i += 1) {
    const m = matches[i]!;
    const start = m.index! + m[0].length;
    const end = i + 1 < matches.length ? matches[i + 1]!.index! : text.length;
    const body = text.slice(start, end).trim();
    const reqLine = body.match(/^Requirements:\s*(.+)$/im)?.[1] ?? '';
    const filesLine = body.match(/^Files:\s*(.+)$/im)?.[1] ?? '';
    const branchLine = body.match(/^Branch:\s*`?([^`\n]+)`?\s*$/im)?.[1]?.trim();
    const desc = body
      .split('\n')
      .filter((line) => !/^(Requirements|Files|Branch):/i.test(line.trim()))
      .join('\n')
      .trim();
    fromHeadings.push({
      id: m[1]!.trim(),
      title: m[2]!.trim(),
      description: desc || m[2]!.trim(),
      requirementIds: reqLine
        .split(/[, ]+/)
        .map((s) => s.trim())
        .filter(Boolean),
      files: filesLine
        .split(/[, ]+/)
        .map((s) => s.replace(/`/g, '').trim())
        .filter(Boolean),
      branchName: branchLine,
    });
  }

  return normalizeDecomposition({ summary, subtasks: fromHeadings }, planHash);
}

export function renderDecompositionMarkdown(work: WorkPackage, decomposition: TaskDecomposition): string {
  const count = decomposition.subtasks.length;
  const lines = [
    `# Decomposition — ${work.title}`,
    '',
    `Parent task: \`${work.id}\``,
    '',
    `**Subtasks: ${count}** (${decomposition.subtasks.map((s) => s.id).join(', ') || 'none'})`,
    '',
    decomposition.summary,
    '',
    '| Subtask | Title | Requirements | PR |',
    '|---|---|---|---|',
  ];
  for (const st of decomposition.subtasks) {
    const pr = st.pr ? `[#${st.pr.number}](${st.pr.url})` : '_pending_';
    lines.push(
      `| ${st.id} | ${st.title.replace(/\|/g, '/')} | ${st.requirementIds.join(', ') || '—'} | ${pr} |`,
    );
  }
  lines.push('', '## Subtask details', '');
  for (const st of decomposition.subtasks) {
    lines.push(`### ${st.id}: ${st.title}`, '', st.description, '');
    if (st.files.length) lines.push(`Files: ${st.files.map((f) => `\`${f}\``).join(', ')}`, '');
    lines.push(`Branch: \`${st.branchName}\``, '');
  }
  return lines.join('\n');
}

/**
 * Contract: Engine.execute fail-closes when PR/branch capabilities are unavailable.
 * Do not skip decomposition silently.
 */
export function assertPrCreateAllowed(tools: { allow: string[]; denied: string[] }): void {
  if (!configAllows(tools, 'pr.create')) {
    throw err(
      'E_MISSING_CAPABILITY',
      'task-decomposer requires pr.create in project tools.allow before execute (fail closed)',
    );
  }
  if (tools.denied.includes('git.branch.create') || (tools.allow.length > 0 && !tools.allow.includes('git.branch.create'))) {
    throw err(
      'E_MISSING_CAPABILITY',
      'task-decomposer requires git.branch.create in project tools.allow before execute (fail closed)',
    );
  }
}

/** Resolve a PR target; under Vitest, attach an in-memory GitHub fixture when origin is missing. */
export function resolveDecomposerPrTarget(input: {
  lanePrTarget?: LanePrTarget;
  resolveFromGit: () => LanePrTarget | undefined;
  createFixtureAdapter: () => ToolAdapter;
  baseBranch: string;
  setLanePrTarget: (target: LanePrTarget) => void;
}): LanePrTarget {
  // Tests inject a shared in-memory GitHub fixture via engine.lanePrTarget — never replace it.
  if (input.lanePrTarget) {
    return input.lanePrTarget;
  }
  const fromGit = input.resolveFromGit();
  // Integration fixtures may add a synthetic github.com origin; without GITHUB_TOKEN use in-memory refs/PRs.
  if (process.env.VITEST === 'true' && !process.env.GITHUB_TOKEN) {
    const target: LanePrTarget = {
      adapter: input.createFixtureAdapter(),
      owner: fromGit?.owner ?? 'fixture',
      repo: fromGit?.repo ?? 'project',
      baseBranch: fromGit?.baseBranch ?? input.baseBranch,
    };
    input.setLanePrTarget(target);
    return target;
  }
  if (fromGit) return fromGit;
  if (process.env.VITEST === 'true') {
    const target: LanePrTarget = {
      adapter: input.createFixtureAdapter(),
      owner: 'fixture',
      repo: 'project',
      baseBranch: input.baseBranch,
    };
    input.setLanePrTarget(target);
    return target;
  }
  throw err(
    'E_INVALID_CONFIG',
    'task-decomposer could not resolve a GitHub PR target (set origin to a github.com remote, or inject lanePrTarget)',
  );
}

export function currentHeadSha(projectRoot: string): string {
  const result = spawnSync('git', ['rev-parse', 'HEAD'], { cwd: projectRoot, encoding: 'utf8' });
  if (result.status !== 0 || !result.stdout.trim()) {
    throw err('E_ADAPTER', 'task-decomposer could not read HEAD for PR headSha');
  }
  return result.stdout.trim();
}

/** Best-effort local branch for the subtask; remote prep is separate. */
export function ensureLocalSubtaskBranch(projectRoot: string, branch: string, headSha: string): void {
  const moved = spawnSync('git', ['branch', '-f', branch, headSha], { cwd: projectRoot, encoding: 'utf8' });
  if (moved.status !== 0) {
    throw err(
      'E_ADAPTER',
      `task-decomposer could not point ${branch} at ${headSha.slice(0, 12)}: ${moved.stderr || moved.stdout}`,
    );
  }
}

/** Tip of an existing local branch, if present. */
export function existingBranchTip(projectRoot: string, branch: string): string | undefined {
  const tip = spawnSync('git', ['rev-parse', '--verify', `refs/heads/${branch}^{commit}`], {
    cwd: projectRoot,
    encoding: 'utf8',
  });
  if (tip.status !== 0) return undefined;
  const sha = tip.stdout.trim();
  return sha || undefined;
}

/** Child commit of `baseSha` with the same tree so the PR head differs without product diffs. */
export function scaffoldSubtaskHead(projectRoot: string, branch: string, baseSha: string): string {
  const tree = spawnSync('git', ['rev-parse', `${baseSha}^{tree}`], { cwd: projectRoot, encoding: 'utf8' });
  if (tree.status !== 0 || !tree.stdout.trim()) {
    throw err('E_ADAPTER', `task-decomposer could not read tree for ${baseSha.slice(0, 12)}: ${tree.stderr || tree.stdout}`);
  }
  const commit = spawnSync('git', ['commit-tree', tree.stdout.trim(), '-p', baseSha, '-m', `turbine: scaffold ${branch}`], {
    cwd: projectRoot,
    encoding: 'utf8',
    env: {
      ...process.env,
      GIT_AUTHOR_NAME: 'Turbine',
      GIT_AUTHOR_EMAIL: 'turbine@local',
      GIT_COMMITTER_NAME: 'Turbine',
      GIT_COMMITTER_EMAIL: 'turbine@local',
    },
  });
  if (commit.status !== 0 || !commit.stdout.trim()) {
    throw err(
      'E_ADAPTER',
      `task-decomposer could not scaffold ${branch}: ${commit.stderr || commit.stdout}`,
    );
  }
  const headSha = commit.stdout.trim();
  ensureLocalSubtaskBranch(projectRoot, branch, headSha);
  return headSha;
}

/** Fail closed when a subtask tip would open a mega-PR vs the configured base. */
export function assertSubtaskPrSize(
  projectRoot: string,
  baseSha: string,
  headSha: string,
  maxChangedLines: number,
  label: string,
): void {
  const { insertions, deletions } = diffStat(projectRoot, baseSha, headSha);
  const total = insertions + deletions;
  if (total > maxChangedLines) {
    throw err(
      'E_INVALID_CONFIG',
      `Subtask ${label} would open a PR with ${total} changed lines vs base (${insertions}+/${deletions}-); git.maxSubtaskPrChangedLines is ${maxChangedLines}. Fork from git.defaultBaseBranch and keep PRs small.`,
    );
  }
}

/** Publish the branch tip to the remote (or fixture) so pr.create can reference it. */
export async function ensureRemoteSubtaskBranch(input: {
  target: LanePrTarget;
  workId: string;
  branch: string;
  headSha: string;
}): Promise<void> {
  await invoke(input.target, 'git.branch.create', input.workId, {
    branch: input.branch,
    sha: input.headSha,
  });
}

export function prBodyForSubtask(work: WorkPackage, subtask: DecompositionSubtask): string {
  const reqs = subtask.requirementIds.length
    ? subtask.requirementIds.map((id) => `- ${id}`).join('\n')
    : '- (none listed)';
  return [
    `Turbine task \`${work.id}\` — subtask **${subtask.id}**`,
    '',
    subtask.description,
    '',
    '### Requirements',
    reqs,
    '',
    subtask.files.length ? `### Files\n${subtask.files.map((f) => `- \`${f}\``).join('\n')}` : '',
  ]
    .filter(Boolean)
    .join('\n');
}

export async function openSubtaskPrs(input: {
  work: WorkPackage;
  decomposition: TaskDecomposition;
  target: LanePrTarget;
  projectRoot: string;
  /** Max insertions+deletions vs configured base (git.maxSubtaskPrChangedLines). */
  maxChangedLines: number;
  /** Re-check ownership before each remote write; throw to refuse stale completion. */
  assertStillOwns: () => void;
  /** Persist after each PR so a mid-loop failure can resume without re-calling the model. */
  persistProgress: (decomposition: TaskDecomposition) => void;
}): Promise<TaskDecomposition> {
  // Base tip comes from git.defaultBaseBranch — not the arbitrary checkout HEAD.
  const baseSha = resolveBaseCommit(input.projectRoot, input.target.baseBranch);
  const subtasks: DecompositionSubtask[] = [];
  for (const st of input.decomposition.subtasks) {
    if (st.pr?.number && st.pr.url) {
      subtasks.push(st);
      continue;
    }
    input.assertStillOwns();
    // Flat name: must not nest under `turbine/<workId>/…` or git refuses the worktree branch `turbine/<workId>`.
    const head = st.branchName.startsWith(`turbine/${input.work.id}-`)
      ? st.branchName
      : `turbine/${input.work.id}-${st.branchName}`;
    const existingTip = existingBranchTip(input.projectRoot, head);
    let headSha: string;
    if (existingTip && existingTip !== baseSha) {
      // Size-check the commits the PR will contain before any branch move/publish.
      assertSubtaskPrSize(input.projectRoot, baseSha, existingTip, input.maxChangedLines, st.id);
      headSha = existingTip;
    } else {
      // New (or at-base) branch: fork from configured base, then scaffold a distinct head for GitHub.
      headSha = scaffoldSubtaskHead(input.projectRoot, head, baseSha);
      assertSubtaskPrSize(input.projectRoot, baseSha, headSha, input.maxChangedLines, st.id);
    }
    if (headSha === baseSha) {
      throw err(
        'E_ADAPTER',
        `Subtask ${st.id} PR head matches base ${input.target.baseBranch}; need at least one commit on ${head} before opening the PR`,
      );
    }
    await ensureRemoteSubtaskBranch({
      target: input.target,
      workId: input.work.id,
      branch: head,
      headSha,
    });
    input.assertStillOwns();
    const created = (await invoke(input.target, 'pr.create', input.work.id, {
      head,
      headSha,
      base: input.target.baseBranch,
      title: st.title,
      body: prBodyForSubtask(input.work, st),
    })) as InvokeResult<{ number: number; url: string; head: string; headSha: string; base: string }>;
    const next: DecompositionSubtask = {
      ...st,
      branchName: head,
      pr: {
        number: created.data.number,
        url: created.data.url,
        head: created.data.head,
        headSha: created.data.headSha,
      },
    };
    subtasks.push(next);
    // Keep unfinished trailing subtasks from the original list when persisting mid-loop.
    input.persistProgress({
      ...input.decomposition,
      subtasks: input.decomposition.subtasks.map((orig, i) => subtasks[i] ?? orig),
    });
  }
  return { ...input.decomposition, subtasks };
}

/** Stage rendered markdown next to DECOMPOSITION.md; rename publishes atomically. */
export function stageDecompositionPacket(
  projectRoot: string,
  workId: string,
  markdown: string,
): { stagedPath: string; finalPath: string } {
  const finalPath = join(projectRoot, '.turbine', 'tasks', workId, 'DECOMPOSITION.md');
  mkdirSync(dirname(finalPath), { recursive: true });
  const stagedPath = join(dirname(finalPath), `.DECOMPOSITION.md.${process.pid}.${Date.now()}.tmp`);
  writeFileSync(stagedPath, markdown, 'utf8');
  return { stagedPath, finalPath };
}

export function publishStagedDecomposition(stagedPath: string, finalPath: string): void {
  renameSync(stagedPath, finalPath);
}

export function discardStagedDecomposition(stagedPath: string): void {
  try {
    unlinkSync(stagedPath);
  } catch {
    /* ignore missing staged file */
  }
}

/** Atomic replace of DECOMPOSITION.md (stage → rename); previous file kept on failure. */
export function writeDecompositionPacket(projectRoot: string, workId: string, markdown: string): string {
  const { stagedPath, finalPath } = stageDecompositionPacket(projectRoot, workId, markdown);
  try {
    publishStagedDecomposition(stagedPath, finalPath);
  } catch (e) {
    discardStagedDecomposition(stagedPath);
    throw e;
  }
  return finalPath;
}

export function decompositionIsCurrent(
  existing: TaskDecomposition | undefined,
  planHash: string,
): existing is TaskDecomposition {
  return Boolean(
    existing &&
      existing.planHash === planHash &&
      existing.subtasks.length > 0 &&
      existing.subtasks.every((st) => st.pr?.number && st.pr.url),
  );
}

/** Same plan hash with at least one subtask — resume PR opens without another model call. */
export function decompositionCanResume(
  existing: TaskDecomposition | undefined,
  planHash: string,
): existing is TaskDecomposition {
  return Boolean(existing && existing.planHash === planHash && existing.subtasks.length > 0);
}

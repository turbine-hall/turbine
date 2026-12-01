import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { basename, isAbsolute, resolve } from 'node:path';
import { inspectRepo, isGitRepository } from '@turbine-hall/turbine-adapter-git';
import { err, type ProjectConfig, type RepoRef, RepoRefSchema, type WorkPackage } from '@turbine-hall/turbine-contracts';
import { parse as parseYaml } from 'yaml';

const REPO_SCOPE_PREFIX = 'REPO-SCOPE:';

export function repoScopePacketPath(projectRoot: string, workId: string): string {
  return resolve(projectRoot, '.turbine', 'tasks', workId, 'REPO-SCOPE.md');
}

/** Turbine metadata at projectRoot without a git checkout (Ops4-style orchestration folder). */
export function orchestrationProjectRoot(projectRoot: string): boolean {
  return !isGitRepository(projectRoot);
}

export function resolveRepoPath(projectRoot: string, path: string): string {
  return isAbsolute(path) ? resolve(path) : resolve(projectRoot, path);
}

/** Parse `owner/repo` from github.com origin when present. */
function gitOriginUrl(repoRoot: string): string {
  const r = spawnSync('git', ['remote', 'get-url', 'origin'], { cwd: repoRoot, encoding: 'utf8' });
  return r.status === 0 ? r.stdout.trim() : '';
}

export function githubSlugFromRepoRoot(repoRoot: string): string | undefined {
  try {
    const info = inspectRepo(repoRoot);
    const origin = info.remotes.includes('origin') ? gitOriginUrl(info.root) : '';
    const value = origin.replace(/\.git$/, '');
    const match = value.match(/github\.com[/:]([^/]+)\/([^/]+)$/i);
    if (!match) return undefined;
    return `${match[1]}/${match[2]}`;
  } catch {
    return undefined;
  }
}

function parseRepoScopeYamlBlock(markdown: string, projectRoot: string, defaultBaseBranch: string): RepoRef[] {
  const fence = markdown.match(/```ya?ml\s*\n([\s\S]*?)```/i)?.[1];
  if (!fence?.trim()) {
    throw err('E_INVALID_CONFIG', 'REPO-SCOPE.md must contain a ```yaml block with repositories');
  }
  const doc = parseYaml(fence) as { repositories?: unknown };
  const raw = Array.isArray(doc.repositories) ? doc.repositories : [];
  if (raw.length === 0) throw err('E_INVALID_CONFIG', 'REPO-SCOPE.yaml must list at least one repository');
  const out: RepoRef[] = [];
  let primaryCount = 0;
  for (const entry of raw) {
    const row = (entry && typeof entry === 'object' ? entry : {}) as Record<string, unknown>;
    const include = row.include !== false;
    if (!include) continue;
    const name =
      typeof row.name === 'string' && row.name.trim()
        ? row.name.trim().toLowerCase()
        : undefined;
    const pathRaw = typeof row.path === 'string' ? row.path.trim() : '';
    if (!name || !pathRaw) throw err('E_INVALID_CONFIG', 'Each included repository needs name and path');
    const abs = resolveRepoPath(projectRoot, pathRaw);
    if (!existsSync(abs)) throw err('E_NOT_FOUND', `Repository path does not exist: ${abs}`);
    if (!isGitRepository(abs)) throw err('E_INVALID_CONFIG', `Not a git repository: ${abs}`);
    const baseBranch =
      (typeof row.baseBranch === 'string' && row.baseBranch.trim()) ||
      (typeof row.base_branch === 'string' && row.base_branch.trim()) ||
      defaultBaseBranch;
    const primary = row.primary === true;
    if (primary) primaryCount += 1;
    out.push(
      RepoRefSchema.parse({
        name,
        path: inspectRepo(abs).root,
        baseBranch,
        primary,
        checks: Array.isArray(row.checks) ? row.checks : [],
        setup: Array.isArray(row.setup) ? row.setup : [],
      }),
    );
  }
  if (out.length === 0) throw err('E_INVALID_CONFIG', 'REPO-SCOPE.yaml has no included repositories');
  if (orchestrationProjectRoot(projectRoot) && primaryCount !== 1) {
    throw err('E_INVALID_CONFIG', 'Orchestration root (no git at project): exactly one repository must have primary: true');
  }
  return out;
}

/** Stable hash over confirmed repository scope (paths, branches, primary). */
export function repositoryScopeFingerprint(repos: RepoRef[] | undefined): string {
  const material = [...(repos ?? [])]
    .map((r) => ({
      name: r.name,
      path: r.path,
      baseBranch: r.baseBranch,
      primary: r.primary === true,
    }))
    .sort((a, b) => a.name.localeCompare(b.name));
  return createHash('sha256').update(JSON.stringify(material)).digest('hex').slice(0, 40);
}

/** YAML parse omits checks/setup when absent; keep stored commands unless the packet lists new ones. */
export function mergeRepoScopeCommands(parsed: RepoRef[], existing: RepoRef[]): RepoRef[] {
  const byName = new Map(existing.map((r) => [r.name, r]));
  return parsed.map((p) => {
    const prev = byName.get(p.name);
    if (!prev) return p;
    return {
      ...p,
      checks: p.checks.length > 0 ? p.checks : prev.checks,
      setup: p.setup.length > 0 ? p.setup : prev.setup,
    };
  });
}

export function parseRepoScopeMarkdown(
  markdown: string,
  projectRoot: string,
  defaultBaseBranch: string,
  existingRepos?: RepoRef[],
): RepoRef[] {
  const parsed = parseRepoScopeYamlBlock(markdown, projectRoot, defaultBaseBranch);
  return existingRepos?.length ? mergeRepoScopeCommands(parsed, existingRepos) : parsed;
}

export function renderRepoScopeMarkdown(input: {
  work: WorkPackage;
  projectRoot: string;
  config: ProjectConfig;
}): string {
  const { work, projectRoot, config } = input;
  const defaultBase = config.git?.defaultBaseBranch ?? 'main';
  const known = config.git?.knownRepos ?? [];
  const lines = [
    `# Repository scope — ${work.title}`,
    '',
    'Confirm which git checkouts this task changes and which base branch each worktree forks from.',
    'Edit the yaml block, then run: `turbine task repo apply <id>`',
    '',
    orchestrationProjectRoot(projectRoot)
      ? '_Project root is not a git repo — mark exactly one repo with `primary: true` (PR landing target)._'
      : '_Project root is a git repo — listed repos are **in addition** to the project repo unless orchestration-only._',
    '',
    '```yaml',
    'repositories:',
  ];
  if ((work.repositories ?? []).length > 0) {
    for (const r of work.repositories ?? []) {
      lines.push(
        `  - name: ${r.name}`,
        `    include: true`,
        `    path: ${r.path}`,
        `    baseBranch: ${r.baseBranch ?? defaultBase}`,
        ...(r.primary ? ['    primary: true'] : []),
        ...(r.checks.length > 0 ? [`    checks: [${r.checks.map((c) => JSON.stringify(c)).join(', ')}]`] : []),
        ...(r.setup.length > 0 ? [`    setup: [${r.setup.map((c) => JSON.stringify(c)).join(', ')}]`] : []),
        `    # GitHub: ${githubSlugFromRepoRoot(r.path) ?? 'no github.com origin'}`,
      );
    }
  } else if (known.length > 0) {
    for (const k of known) {
      const abs = resolveRepoPath(projectRoot, k.path);
      lines.push(
        `  - name: ${k.name}`,
        `    include: false  # set true and confirm path/baseBranch`,
        `    path: ${k.path}`,
        `    baseBranch: ${k.defaultBaseBranch ?? defaultBase}`,
        `    # resolved: ${existsSync(abs) && isGitRepository(abs) ? githubSlugFromRepoRoot(abs) ?? abs : 'missing or not git'}`,
      );
    }
  } else {
    lines.push(
      `  - name: ${basename(projectRoot).toLowerCase().replace(/[^a-z0-9-]/g, '-') || 'app'}`,
      '    include: true',
      '    path: ../your-repo-checkout',
      `    baseBranch: ${defaultBase}`,
      '    primary: true',
    );
  }
  lines.push('```', '');
  return lines.join('\n');
}

export function repoScopeBlockingUnknown(work: WorkPackage, projectRoot: string): string | undefined {
  if (!orchestrationProjectRoot(projectRoot)) {
    return undefined;
  }
  const repos = work.repositories ?? [];
  if (repos.length === 0) {
    return `${REPO_SCOPE_PREFIX} Project root has no git — confirm repositories in REPO-SCOPE.md, then: turbine task repo apply ${work.id}`;
  }
  const primary = repos.filter((r) => r.primary);
  if (primary.length !== 1) {
    return `${REPO_SCOPE_PREFIX} Mark exactly one repository primary: true in REPO-SCOPE.md, then: turbine task repo apply ${work.id}`;
  }
  return undefined;
}

export function assertRepoScopeForPlan(work: WorkPackage, projectRoot: string): void {
  const block = repoScopeBlockingUnknown(work, projectRoot);
  if (block) throw err('E_REQUIREMENTS_INCOMPLETE', block);
  for (const r of work.repositories ?? []) {
    if (!isGitRepository(r.path)) throw err('E_INVALID_CONFIG', `Repository ${r.name} is not a git checkout: ${r.path}`);
    if (!githubSlugFromRepoRoot(r.path)) {
      throw err(
        'E_INVALID_CONFIG',
        `Repository ${r.name} has no github.com origin — PR/decompose need a GitHub remote`,
      );
    }
  }
}

/** Code/PR git root: project checkout or orchestration primary repo. */
export function primaryGitRoot(projectRoot: string, work: WorkPackage): string {
  if (isGitRepository(projectRoot)) return inspectRepo(projectRoot).root;
  const repos = work.repositories ?? [];
  const primary = repos.find((r) => r.primary) ?? repos[0];
  if (!primary) {
    throw err(
      'E_INVALID_CONFIG',
      'Project root is not a git repo — attach repositories and confirm REPO-SCOPE before execute',
    );
  }
  return primary.path;
}

/** Git operations for PR/decompose should use the primary checkout and its base branch when orchestrating. */
export function primaryRepoLanding(
  projectRoot: string,
  work: WorkPackage,
  defaultBaseBranch: string,
): { gitRoot: string; baseBranch: string } {
  const gitRoot = primaryGitRoot(projectRoot, work);
  if (isGitRepository(projectRoot)) {
    return { gitRoot, baseBranch: defaultBaseBranch };
  }
  const primary = work.repositories?.find((r) => r.primary) ?? work.repositories?.[0];
  return { gitRoot, baseBranch: primary?.baseBranch ?? defaultBaseBranch };
}
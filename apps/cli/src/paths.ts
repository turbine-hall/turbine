import { existsSync, readFileSync } from 'node:fs';
import { dirname, isAbsolute, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));

let cachedCliPackageVersion: string | undefined;

/** Semver of the installed `@turbine-hall/turbine-cli` package (from adjacent package.json). */
export function cliPackageVersion(): string {
  if (cachedCliPackageVersion) return cachedCliPackageVersion;
  const pkgPath = join(resolve(here, '..'), 'package.json');
  const pkg = JSON.parse(readFileSync(pkgPath, 'utf8')) as { version?: string };
  cachedCliPackageVersion = pkg.version?.trim() || '0.0.0';
  return cachedCliPackageVersion;
}

/**
 * Directory the user ran the command from.
 * When launched via `pnpm --dir <factory> turbine`, process.cwd() is the factory
 * package; pnpm sets INIT_CWD to the original shell cwd.
 */
export function callerCwd(): string {
  const initCwd = process.env.INIT_CWD?.trim();
  if (initCwd) return resolve(initCwd);
  const pwd = process.env.PWD?.trim();
  if (pwd) return resolve(pwd);
  return process.cwd();
}

export function resolveProjectPath(projectPath?: string): string {
  if (!projectPath) return callerCwd();
  if (isAbsolute(projectPath)) return resolve(projectPath);
  return resolve(callerCwd(), projectPath);
}

/**
 * Root that holds frameworks/, roles/, and skills/.
 * After `copy-factory`, both the monorepo root and apps/cli have those dirs; prefer the
 * workspace root (pnpm-workspace.yaml) so monorepo fixtures like examples/ still resolve.
 * A published install only has the package root, so that wins there.
 */
export function factoryRoot(): string {
  const marker = join('frameworks', 'turbine', '0.5.0', 'framework.json');
  const candidates = [
    resolve(here, '..'), // apps/cli or installed package root (dist/ → ..)
    resolve(here, '../..'),
    resolve(here, '../../..'), // monorepo root from apps/cli/src|dist
    resolve(here, '../../../..'),
    process.cwd(),
    callerCwd(),
  ];
  const matches = candidates.filter((c) => existsSync(join(c, marker)));
  if (matches.length === 0) return resolve(here, '../../..');
  const workspace = matches.find((c) => existsSync(join(c, 'pnpm-workspace.yaml')));
  return workspace ?? matches[0]!;
}

export function projectPaths(projectRoot: string) {
  const sf = join(projectRoot, '.turbine');
  return {
    root: projectRoot,
    sfDir: sf,
    configPath: join(sf, 'project.yaml'),
    lockPath: join(sf, 'frameworks.lock.json'),
    gitignorePath: join(sf, '.gitignore'),
    envPath: join(sf, '.env'),
    stateDir: join(sf, 'state'),
    dbPath: join(sf, 'state', 'engine.db'),
    artifactsDir: join(sf, 'state', 'artifacts'),
  };
}

export function findProjectRoot(start = callerCwd()): string | null {
  let cur = resolve(start);
  for (;;) {
    if (existsSync(join(cur, '.turbine', 'project.yaml'))) return cur;
    const parent = dirname(cur);
    if (parent === cur) return null;
    cur = parent;
  }
}

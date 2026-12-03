import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import type { ProjectConfig } from '@turbine-hall/turbine-contracts';
import { err } from '@turbine-hall/turbine-contracts';

/** Written on `turbine init` when `.turbine/.env` is missing (gitignored). */
export const PROJECT_ENV_TEMPLATE = `# Turbine local secrets — never commit (.turbine/.gitignore includes this file)
# Fill in values, then run: turbine doctor

# Required when models use openai / openai-compatible (run: turbine model add --provider openai --id <model>)
OPENAI_API_KEY=

# Optional — default OpenAI; set for Azure / OpenRouter / other OpenAI-compatible gateways
OPENAI_BASE_URL=https://api.openai.com/v1

# Alternative names (optional)
# TURBINE_MODEL_API_KEY=
# TURBINE_MODEL_BASE_URL=

# GitHub (issue mirror, subtask PRs) — required only when github adapter is enabled in project.yaml
GITHUB_TOKEN=

# Jira — required only when jira adapter is enabled
# JIRA_EMAIL=
# JIRA_API_TOKEN=
`;

const PLACEHOLDER = /^(?:|sk-\.{3}|sk-\.\.\.|your[-_]?key|paste|changeme|xxx+|<.*>|REPLACE_ME)$/i;

export function ensureProjectEnvFile(envPath: string): boolean {
  if (existsSync(envPath)) return false;
  writeFileSync(envPath, PROJECT_ENV_TEMPLATE, 'utf8');
  return true;
}

/** Load \`.turbine/.env\` into process.env without overriding variables already set. */
export function loadProjectDotEnv(envPath: string): void {
  if (!existsSync(envPath)) return;
  const text = readFileSync(envPath, 'utf8');
  for (const line of text.split('\n')) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eq = trimmed.indexOf('=');
    if (eq <= 0) continue;
    const key = trimmed.slice(0, eq).trim();
    if (!key) continue;
    let value = trimmed.slice(eq + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    if (process.env[key] === undefined) process.env[key] = value;
  }
}

function envValue(keys: string[]): string | undefined {
  for (const k of keys) {
    const v = process.env[k]?.trim();
    if (v !== undefined) return v;
  }
  return undefined;
}

export function isPlaceholderSecret(value: string | undefined): boolean {
  if (value === undefined) return true;
  const v = value.trim();
  if (!v) return true;
  return PLACEHOLDER.test(v);
}

export function usesLiveModel(config: ProjectConfig): boolean {
  return Object.values(config.models.profiles).some(
    (p) => p.provider !== 'mock' && p.model !== 'mock-default',
  );
}

export function githubAdapterNeedsToken(config: ProjectConfig): boolean {
  return config.inputs.adapters.github?.enabled === true;
}

export type ProjectEnvStatus = {
  envPath: string;
  envFileExists: boolean;
  liveModel: boolean;
  apiKeyOk: boolean;
  githubEnabled: boolean;
  githubTokenOk: boolean;
  ready: boolean;
  blockers: string[];
};

export function projectEnvStatus(config: ProjectConfig, envPath: string): ProjectEnvStatus {
  const envFileExists = existsSync(envPath);
  const liveModel = usesLiveModel(config);
  const apiKey = envValue(['OPENAI_API_KEY', 'TURBINE_MODEL_API_KEY']);
  const apiKeyOk = !liveModel || !isPlaceholderSecret(apiKey);
  const githubEnabled = githubAdapterNeedsToken(config);
  const gh = envValue(['GITHUB_TOKEN', 'GH_TOKEN']);
  const githubTokenOk = !githubEnabled || !isPlaceholderSecret(gh);
  const blockers: string[] = [];
  if (!envFileExists) blockers.push(`Missing ${envPath} — run: turbine init`);
  if (liveModel && !apiKeyOk) {
    blockers.push(
      'Set OPENAI_API_KEY (or TURBINE_MODEL_API_KEY) in .turbine/.env for your configured model',
    );
  }
  if (githubEnabled && !githubTokenOk) {
    blockers.push('Set GITHUB_TOKEN in .turbine/.env (GitHub adapter is enabled)');
  }
  return {
    envPath,
    envFileExists,
    liveModel,
    apiKeyOk,
    githubEnabled,
    githubTokenOk,
    ready: blockers.length === 0,
    blockers,
  };
}

export function assertProjectEnvReady(config: ProjectConfig, envPath: string): void {
  const status = projectEnvStatus(config, envPath);
  if (status.ready) return;
  throw err(
    'E_INVALID_CONFIG',
    [
      'Project environment is not ready.',
      ...status.blockers,
      `Edit: ${envPath}`,
      'Then run: turbine doctor',
    ].join('\n'),
  );
}
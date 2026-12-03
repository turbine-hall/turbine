import { mkdtempSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { describe, expect, it, beforeEach, afterEach } from 'vitest';
import {
  assertProjectEnvReady,
  isPlaceholderSecret,
  loadProjectDotEnv,
  projectEnvStatus,
} from '../../apps/cli/src/engine/env-file.js';
import type { ProjectConfig } from '@turbine-hall/turbine-contracts';

const mockConfig = (): ProjectConfig =>
  ({
    models: {
      defaultProfile: 'analysis',
      authorship: 'model',
      profiles: {
        analysis: { provider: 'mock', model: 'mock-default', maxOutputTokens: 4000 },
        implementation: { provider: 'mock', model: 'mock-default', maxOutputTokens: 8000 },
      },
    },
    inputs: {
      default: 'file',
      adapters: {
        jira: { enabled: false, siteUrl: null, credentialRef: null },
        github: { enabled: false, apiBaseUrl: null, credentialRef: null, mirrorRepos: [] },
      },
    },
  }) as ProjectConfig;

describe('env-file', () => {
  let prev: Record<string, string | undefined>;

  beforeEach(() => {
    prev = {
      OPENAI_API_KEY: process.env.OPENAI_API_KEY,
      GITHUB_TOKEN: process.env.GITHUB_TOKEN,
    };
    delete process.env.OPENAI_API_KEY;
    delete process.env.GITHUB_TOKEN;
  });

  afterEach(() => {
    for (const [k, v] of Object.entries(prev)) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
  });

  it('loadProjectDotEnv sets vars not already in process.env', () => {
    const dir = mkdtempSync(join(tmpdir(), 'turbine-env-'));
    const path = join(dir, '.env');
    writeFileSync(path, 'OPENAI_API_KEY=from-file\n', 'utf8');
    loadProjectDotEnv(path);
    expect(process.env.OPENAI_API_KEY).toBe('from-file');
  });

  it('mock-only config is ready with empty api key', () => {
    const dir = mkdtempSync(join(tmpdir(), 'turbine-env-'));
    const path = join(dir, '.env');
    writeFileSync(path, 'OPENAI_API_KEY=\n', 'utf8');
    const status = projectEnvStatus(mockConfig(), path);
    expect(status.ready).toBe(true);
    expect(() => assertProjectEnvReady(mockConfig(), path)).not.toThrow();
  });

  it('live model blocks without api key', () => {
    const cfg = mockConfig();
    cfg.models.profiles.analysis = {
      provider: 'openai-compatible',
      model: 'gpt-test',
      maxOutputTokens: 4000,
    };
    const dir = mkdtempSync(join(tmpdir(), 'turbine-env-'));
    const path = join(dir, '.env');
    writeFileSync(path, 'OPENAI_API_KEY=\n', 'utf8');
    loadProjectDotEnv(path);
    const status = projectEnvStatus(cfg, path);
    expect(status.ready).toBe(false);
    expect(() => assertProjectEnvReady(cfg, path)).toThrow(/OPENAI_API_KEY/);
  });

  it('isPlaceholderSecret rejects empty and sk-...', () => {
    expect(isPlaceholderSecret('')).toBe(true);
    expect(isPlaceholderSecret('sk-...')).toBe(true);
    expect(isPlaceholderSecret('sk-live-abc')).toBe(false);
  });
});
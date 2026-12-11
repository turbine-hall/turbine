import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { CURSOR_RULE } from '../../apps/cli/src/engine/docs/cursor-rule.js';
import { initProject } from '../../apps/cli/src/engine/project.js';

const dirs: string[] = [];
afterEach(() => {
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
});

describe('.turbine/HOW_TO_DRIVE.md', () => {
  it('carries the Cursor rule in one block that can be pasted into .cursor/rules/turbine.mdc', () => {
    const dir = mkdtempSync(join(tmpdir(), 'turbine-howto-'));
    dirs.push(dir);
    initProject({ projectPath: dir, nonInteractive: true });
    const guide = readFileSync(join(dir, '.turbine', 'HOW_TO_DRIVE.md'), 'utf8');

    expect(guide).toContain('.cursor/rules/turbine.mdc');
    // The rule has its own ``` blocks, so the outer fence is four backticks: one copy takes the whole rule.
    const block = guide.match(/^````markdown\n([\s\S]*?)\n````$/m)?.[1];
    expect(block).toBe(CURSOR_RULE);
    expect(block!.startsWith('---\ndescription: Drive one Turbine task from this chat\nalwaysApply: true\n---\n')).toBe(true);
    expect(block).toContain('```bash\nturbine\n```');
    expect(block).not.toMatch(/^````/m);
    // Nothing tied to one machine or one release.
    expect(block).not.toMatch(/\d+\.\d+\.\d+/);
    expect(block).not.toContain('source checkout');
  });
});

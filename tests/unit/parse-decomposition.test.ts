import { describe, expect, it } from 'vitest';
import {
  authoredDecompositionFingerprint,
  normalizeDecomposition,
  parseDecompositionMarkdown,
  renderDecompositionMarkdown,
} from '../../apps/cli/src/engine/task-decomposer.js';
import type { WorkPackage } from '@turbine-hall/turbine-contracts';

describe('parseDecompositionMarkdown', () => {
  it('parses agent-authored ST headings', () => {
    const md = `# Decomposition — Demo

Parent task: \`work_1\`

## ST1: Add API
Requirements: FR-001, FR-002
Files: src/a.ts, src/b.ts
Wire the refresh endpoint.

## ST2: Add button
Requirements: FR-001
Files: web/page.tsx
UI control only.
`;
    const d = parseDecompositionMarkdown(md, 'planhash');
    expect(d.planHash).toBe('planhash');
    expect(d.subtasks).toHaveLength(2);
    expect(d.subtasks[0]).toMatchObject({
      id: 'ST1',
      title: 'Add API',
      requirementIds: ['FR-001', 'FR-002'],
      files: ['src/a.ts', 'src/b.ts'],
    });
    expect(d.subtasks[0]!.description).toContain('Wire the refresh');
    expect(d.subtasks[1]!.id).toBe('ST2');
  });

  it('render → parse round-trip keeps requirementIds from the table', () => {
    const original = normalizeDecomposition(
      {
        summary: 'Two small PRs',
        subtasks: [
          {
            id: 'ST1',
            title: 'Add API',
            description: 'Wire the refresh endpoint.',
            requirementIds: ['FR-001', 'FR-002'],
            files: ['src/a.ts'],
            branchName: 'st1-api',
          },
          {
            id: 'ST2',
            title: 'Add button',
            description: 'UI control only.',
            requirementIds: ['FR-001'],
            files: ['web/page.tsx'],
            branchName: 'st2-button',
          },
        ],
      },
      'planhash',
    );
    const work = { id: 'work_1', title: 'Demo' } as WorkPackage;
    const md = renderDecompositionMarkdown(work, original);
    const parsed = parseDecompositionMarkdown(md, 'planhash');
    expect(parsed.subtasks).toHaveLength(2);
    expect(parsed.subtasks[0]!.requirementIds).toEqual(['FR-001', 'FR-002']);
    expect(parsed.subtasks[1]!.requirementIds).toEqual(['FR-001']);
    expect(authoredDecompositionFingerprint(parsed)).toBe(authoredDecompositionFingerprint(original));
  });
});

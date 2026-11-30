import { describe, expect, it } from 'vitest';
import { parseDecompositionMarkdown } from '../../apps/cli/src/engine/task-decomposer.js';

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
});

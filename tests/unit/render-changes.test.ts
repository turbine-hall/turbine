import { describe, expect, it } from 'vitest';
import { renderChanges } from '../../apps/cli/src/engine/docs/render-changes.js';
import type { WorkPackage } from '@turbine-hall/turbine-contracts';

const work = {
  id: 'work_test',
  title: 'Add user email',
  currentState: 'HUMAN_CODE_REVIEW',
} as WorkPackage;

describe('renderChanges', () => {
  it('says nothing is committed before capture', () => {
    const md = renderChanges({
      work,
      repos: [],
      changeFacts: [],
      implemented: false,
      schemaDiff: { changes: [], unparsed: [] },
    });
    expect(md).toContain('# Changes — Add user email');
    expect(md).toContain('Nothing committed yet');
    expect(md).toContain('## Database architecture');
  });

  it('lists every file and object-level DB changes', () => {
    const md = renderChanges({
      work,
      changeSetId: 'abc1234567890',
      implemented: true,
      repos: [
        {
          name: 'backend',
          root: '/r',
          worktreePath: '/r/.turbine/worktrees/w',
          branch: 'turbine/w',
          baseCommit: 'basebasebase',
          headCommit: 'headheadhead',
          checks: [],
          setup: [],
          primary: true,
        },
      ],
      changeFacts: [
        {
          repo: 'backend',
          baseCommit: 'basebasebase',
          headCommit: 'headheadhead',
          files: [
            { status: 'M', path: 'prisma/schema.prisma' },
            { status: 'A', path: 'src/export.ts' },
          ],
          insertions: 10,
          deletions: 2,
          testFilesChanged: [],
          dependencies: { added: [], removed: [], changed: [] },
        },
      ],
      schemaDiff: {
        changes: [
          {
            action: 'added',
            kind: 'field',
            name: 'User.email',
            detail: 'String @unique',
            source: 'prisma/schema.prisma',
            stack: 'prisma',
            repo: 'backend',
          },
        ],
        unparsed: [],
      },
    });
    expect(md).toContain('**2** files');
    expect(md).toContain('DB schema: **changed** (1 added, 0 removed, 0 modified)');
    expect(md).toContain('| modified | `prisma/schema.prisma` |');
    expect(md).toContain('| added | `src/export.ts` |');
    expect(md).toContain('**field** `User.email`');
    expect(md).toContain('evidence/schema.json');
  });
});

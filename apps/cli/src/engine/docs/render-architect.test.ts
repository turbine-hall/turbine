import { describe, expect, it } from 'vitest';
import { architectSectionBody, renderArchitectBlock } from './render-architect.js';

describe('renderArchitectBlock', () => {
  it('renders architect sections as markdown instead of JSON fences', () => {
    const md = renderArchitectBlock({
      requirement: { id: 'REQ-PR-001', statement: 'THE SYSTEM SHALL count open PRs', rationale: 'Visibility' },
      scope: { inScope: ['API endpoint'], outOfScope: ['UI redesign'] },
      acceptanceCriteria: {
        criteria: [{ id: 'AC-1', given: 'repo exists', when: 'GET /prs', then: 'returns count' }],
      },
      openQuestions: ['Which auth scope?'],
    }).join('\n');

    expect(md).toContain('## Specification (architect)');
    expect(md).toContain('### 1. Requirement');
    expect(md).toContain('**REQ-PR-001**');
    expect(md).toContain('**In scope**');
    expect(md).toContain('- API endpoint');
    expect(md).toContain('**Given:**');
    expect(md).toContain('Which auth scope?');
    expect(md).not.toContain('```json');
  });
});

describe('architectSectionBody', () => {
  it('formats business rules as a table', () => {
    const lines = architectSectionBody('businessRules', {
      rules: [{ id: 'BR-1', text: 'Counts only open' }],
    });
    expect(lines[0]).toBe('| ID | Rule |');
    expect(lines[2]).toContain('BR-1');
  });
});
const esc = (t: string) => t.replace(/\|/g, '\\|').replace(/\n+/g, ' ');

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function cell(v: unknown): string {
  if (v === null || v === undefined) return '—';
  if (typeof v === 'string') return esc(v);
  if (typeof v === 'number' || typeof v === 'boolean') return String(v);
  if (Array.isArray(v)) return esc(v.map((x) => (typeof x === 'string' ? x : JSON.stringify(x))).join(', '));
  return esc(JSON.stringify(v));
}

function bullets(items: string[]): string[] {
  return items.length ? items.map((t) => `- ${t}`) : ['- _None_'];
}

function titleCaseKey(key: string): string {
  return key
    .replace(/([A-Z])/g, ' $1')
    .replace(/^./, (c) => c.toUpperCase())
    .trim();
}

/** Readable fallback when structure is not one of the known architect sections. */
function fallbackMarkdown(val: unknown): string[] {
  if (val === null || val === undefined) return ['_None_'];
  if (typeof val === 'string') return val.split(/\n/).length > 1 ? [val] : [val];
  if (typeof val === 'number' || typeof val === 'boolean') return [String(val)];
  if (Array.isArray(val)) {
    if (val.every((x) => typeof x === 'string')) return bullets(val as string[]);
    return val.flatMap((item, i) => {
      if (typeof item === 'string') return [`- ${item}`];
      if (isRecord(item)) {
        const parts = Object.entries(item)
          .filter(([, v]) => v !== undefined && v !== null && v !== '')
          .map(([k, v]) => `${titleCaseKey(k)}: ${typeof v === 'string' ? v : cell(v)}`);
        return [`- **${i + 1}** — ${parts.join(' · ')}`];
      }
      return [`- ${String(item)}`];
    });
  }
  if (isRecord(val)) {
    const lines: string[] = [];
    for (const [k, v] of Object.entries(val)) {
      if (v === undefined || v === null) continue;
      const label = `**${titleCaseKey(k)}**`;
      if (typeof v === 'string' && !v.includes('\n')) {
        lines.push(`${label}: ${v}`);
      } else if (Array.isArray(v) && v.every((x) => typeof x === 'string')) {
        lines.push(label, ...bullets(v as string[]).map((l) => `  ${l}`));
      } else {
        lines.push(label, ...fallbackMarkdown(v).map((l) => (l.startsWith('-') ? `  ${l}` : `  ${l}`)));
      }
    }
    return lines.length ? lines : ['_None_'];
  }
  return [String(val)];
}

export function architectSectionBody(sectionKey: string, val: unknown): string[] {
  if (val === undefined || val === null) return [];
  if (typeof val === 'string') return [val];

  if (sectionKey === 'requirement' && isRecord(val)) {
    const lines: string[] = [];
    if (val.id) lines.push(`- **${val.id}** — ${String(val.statement ?? '')}`.trim());
    if (val.rationale) lines.push(`- _Rationale:_ ${String(val.rationale)}`);
    return lines.length ? lines : fallbackMarkdown(val);
  }

  if (sectionKey === 'scope' && isRecord(val)) {
    const inScope = Array.isArray(val.inScope) ? (val.inScope as unknown[]).map(String) : [];
    const outOfScope = Array.isArray(val.outOfScope) ? (val.outOfScope as unknown[]).map(String) : [];
    return [
      '**In scope**',
      '',
      ...bullets(inScope),
      '',
      '**Out of scope**',
      '',
      ...bullets(outOfScope),
    ];
  }

  if (sectionKey === 'interfaceContract' && isRecord(val)) {
    const lines: string[] = [];
    for (const side of ['backend', 'frontend'] as const) {
      const text = val[side];
      if (text === undefined || text === null || text === '') continue;
      lines.push(`#### ${titleCaseKey(side)}`, '', String(text), '');
    }
    return lines.length ? lines : fallbackMarkdown(val);
  }

  if (sectionKey === 'businessRules' && isRecord(val) && Array.isArray(val.rules)) {
    const rules = val.rules.filter(isRecord);
    if (!rules.length) return fallbackMarkdown(val);
    const rows = [
      '| ID | Rule |',
      '|---|---|',
      ...rules.map((r) => `| ${cell(r.id)} | ${cell(r.text ?? r.rule ?? r.statement)} |`),
    ];
    return rows;
  }

  if (sectionKey === 'dataModel' && isRecord(val) && Array.isArray(val.fields)) {
    const fields = val.fields.filter(isRecord);
    if (!fields.length) return fallbackMarkdown(val);
    return [
      '| Field | Type | Nullable | Source |',
      '|---|---|---|---|',
      ...fields.map((f) => `| ${cell(f.name)} | ${cell(f.type)} | ${cell(f.nullable)} | ${cell(f.source)} |`),
    ];
  }

  if (sectionKey === 'nonFunctionalRequirements') {
    if (isRecord(val)) {
      const lines: string[] = [];
      for (const [k, v] of Object.entries(val)) {
        if (v === undefined || v === null || v === '') continue;
        lines.push(`**${titleCaseKey(k)}**`, '', ...(typeof v === 'string' ? [v] : fallbackMarkdown(v)), '');
      }
      return lines.length ? lines : fallbackMarkdown(val);
    }
    return fallbackMarkdown(val);
  }

  if (sectionKey === 'acceptanceCriteria' && isRecord(val) && Array.isArray(val.criteria)) {
    const criteria = val.criteria.filter(isRecord);
    if (!criteria.length) return fallbackMarkdown(val);
    const lines: string[] = [];
    for (const c of criteria) {
      const id = c.id ? `**${c.id}**` : '**Criterion**';
      lines.push(`- ${id}`);
      if (c.given) lines.push(`  - **Given:** ${String(c.given)}`);
      if (c.when) lines.push(`  - **When:** ${String(c.when)}`);
      if (c.then) lines.push(`  - **Then:** ${String(c.then)}`);
      if (!c.given && !c.when && !c.then && c.statement) lines.push(`  - ${String(c.statement)}`);
    }
    return lines;
  }

  if (sectionKey === 'testSpecification' && isRecord(val) && Array.isArray(val.tests)) {
    const tests = val.tests.filter(isRecord);
    if (!tests.length) return fallbackMarkdown(val);
    return [
      '| ID | Level | Scenario | Expected |',
      '|---|---|---|---|',
      ...tests.map((t) => `| ${cell(t.id)} | ${cell(t.level)} | ${cell(t.scenario)} | ${cell(t.expected)} |`),
    ];
  }

  if (sectionKey === 'traceability' && isRecord(val) && Array.isArray(val.rows)) {
    const rows = val.rows.filter(isRecord);
    if (!rows.length) return fallbackMarkdown(val);
    return [
      '| Requirement | Sections | Acceptance | Tests |',
      '|---|---|---|---|',
      ...rows.map(
        (r) =>
          `| ${cell(r.requirementId)} | ${cell(r.sections)} | ${cell(r.acceptanceIds)} | ${cell(r.testIds)} |`,
      ),
    ];
  }

  if (sectionKey === 'openQuestions') {
    if (Array.isArray(val)) return bullets(val.map(String));
    if (isRecord(val) && Array.isArray(val.questions)) return bullets((val.questions as unknown[]).map(String));
  }

  return fallbackMarkdown(val);
}

export const ARCHITECT_SECTIONS: Array<{ heading: string; key: string }> = [
  { heading: '1. Requirement', key: 'requirement' },
  { heading: '2. Scope', key: 'scope' },
  { heading: '3. Interface contract', key: 'interfaceContract' },
  { heading: '4. Business rules', key: 'businessRules' },
  { heading: '5. Data model', key: 'dataModel' },
  { heading: '6. Non-functional requirements', key: 'nonFunctionalRequirements' },
  { heading: '7. Acceptance criteria', key: 'acceptanceCriteria' },
  { heading: '8. Test specification', key: 'testSpecification' },
  { heading: '9. Traceability', key: 'traceability' },
  { heading: '10. Open questions', key: 'openQuestions' },
];

export function renderArchitectBlock(architect: Record<string, unknown>): string[] {
  const lines: string[] = [
    '## Specification (architect)',
    '',
    '_Generated by core/write-specification. Edit **Requirements** below for gate approval; sync merges edits into the store._',
    '',
  ];
  for (const { heading, key } of ARCHITECT_SECTIONS) {
    const val = architect[key];
    if (val === undefined || val === null) continue;
    const body = architectSectionBody(key, val);
    if (!body.length) continue;
    lines.push(`### ${heading}`, '', ...body, '');
  }
  return lines;
}
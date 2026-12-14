/**
 * Object-level database architecture changes for a task's change set.
 * Computed from git (base vs head file contents), never from a model.
 *
 * Stacks: Prisma schema, SQL migrations, TypeORM entities, Drizzle tables, Sequelize models, Knex migrations.
 */
import { fileAt, type ChangedFile } from '@turbine-hall/turbine-adapter-git';
import type { RepoFacts, RepoState } from '../changeset.js';

export type SchemaStack = 'prisma' | 'sql' | 'typeorm' | 'drizzle' | 'sequelize' | 'knex';

export type SchemaObjectKind = 'table' | 'column' | 'index' | 'enum' | 'relation' | 'model' | 'field';

export type SchemaChange = {
  action: 'added' | 'removed' | 'modified';
  kind: SchemaObjectKind;
  /** Object id, e.g. `User`, `User.email`, `users.email_idx`. */
  name: string;
  detail?: string;
  source: string;
  stack: SchemaStack;
  repo: string;
};

export type SchemaDiff = {
  changes: SchemaChange[];
  /** Files that looked like schema/migration sources but could not be parsed into objects. */
  unparsed: Array<{ repo: string; path: string; stack: SchemaStack; reason: string }>;
};

type ObjectMap = Map<string, { kind: SchemaObjectKind; detail?: string }>;

function key(kind: SchemaObjectKind, name: string): string {
  return `${kind}:${name}`;
}

function put(map: ObjectMap, kind: SchemaObjectKind, name: string, detail?: string): void {
  map.set(key(kind, name), { kind, detail });
}

function diffMaps(
  before: ObjectMap,
  after: ObjectMap,
  meta: { source: string; stack: SchemaStack; repo: string },
): SchemaChange[] {
  const out: SchemaChange[] = [];
  for (const [k, a] of after) {
    const b = before.get(k);
    if (!b) {
      out.push({ action: 'added', kind: a.kind, name: k.slice(k.indexOf(':') + 1), detail: a.detail, ...meta });
    } else if ((b.detail ?? '') !== (a.detail ?? '')) {
      out.push({
        action: 'modified',
        kind: a.kind,
        name: k.slice(k.indexOf(':') + 1),
        detail: [b.detail && `was ${b.detail}`, a.detail && `now ${a.detail}`].filter(Boolean).join('; ') || undefined,
        ...meta,
      });
    }
  }
  for (const [k, b] of before) {
    if (!after.has(k)) {
      out.push({ action: 'removed', kind: b.kind, name: k.slice(k.indexOf(':') + 1), detail: b.detail, ...meta });
    }
  }
  return out;
}

/** Strip block and line comments so parsers see declarations only. */
function stripComments(text: string): string {
  return text
    .replace(/\/\*[\s\S]*?\*\//g, '\n')
    .replace(/(^|[^:])\/\/.*$/gm, '$1')
    .replace(/^\s*--.*$/gm, '');
}

// --- Prisma -----------------------------------------------------------------

export function parsePrismaSchema(text: string): ObjectMap {
  const map: ObjectMap = new Map();
  const body = stripComments(text);
  for (const m of body.matchAll(/\benum\s+(\w+)\s*\{([^}]*)\}/g)) {
    const name = m[1]!;
    const values = m[2]!
      .split(/\s+/)
      .map((v) => v.trim())
      .filter(Boolean);
    put(map, 'enum', name, values.join(', ') || undefined);
  }
  for (const m of body.matchAll(/\bmodel\s+(\w+)\s*\{([^}]*)\}/g)) {
    const model = m[1]!;
    put(map, 'model', model);
    for (const line of m[2]!.split('\n')) {
      const field = line.trim().match(/^(\w+)\s+(\S+)(.*)$/);
      if (!field || field[1] === '@@') continue;
      const attrs = field[3]!.trim();
      put(map, 'field', `${model}.${field[1]}`, `${field[2]}${attrs ? ` ${attrs}` : ''}`.trim());
      if (/@relation\b/.test(attrs)) put(map, 'relation', `${model}.${field[1]}`, attrs.match(/@relation\([^)]*\)/)?.[0]);
    }
  }
  return map;
}

// --- SQL --------------------------------------------------------------------

export function parseSqlSchema(text: string): ObjectMap {
  const map: ObjectMap = new Map();
  const body = stripComments(text).replace(/\s+/g, ' ');

  for (const m of body.matchAll(/\bCREATE\s+TABLE\s+(?:IF\s+NOT\s+EXISTS\s+)?["`]?(\w+)["`]?\s*\(([\s\S]*?)\)\s*(?:;|$)/gi)) {
    const table = m[1]!;
    put(map, 'table', table);
    for (const col of m[2]!.split(',')) {
      const c = col.trim().match(/^["`]?(\w+)["`]?\s+(.+)$/i);
      if (!c) continue;
      const name = c[1]!;
      if (/^(CONSTRAINT|PRIMARY|UNIQUE|FOREIGN|CHECK|INDEX|KEY)$/i.test(name)) continue;
      put(map, 'column', `${table}.${name}`, c[2]!.trim());
    }
  }
  for (const m of body.matchAll(/\bALTER\s+TABLE\s+["`]?(\w+)["`]?\s+ADD\s+(?:COLUMN\s+)?["`]?(\w+)["`]?\s+([^;]+)/gi)) {
    put(map, 'table', m[1]!);
    put(map, 'column', `${m[1]}.${m[2]}`, m[3]!.trim());
  }
  for (const m of body.matchAll(/\bALTER\s+TABLE\s+["`]?(\w+)["`]?\s+DROP\s+(?:COLUMN\s+)?["`]?(\w+)["`]?/gi)) {
    // Presence in "after" with a drop means the column is gone; tracked via before/after file pair.
    put(map, 'column', `${m[1]}.${m[2]}`, 'DROPPED');
  }
  for (const m of body.matchAll(/\bDROP\s+TABLE\s+(?:IF\s+EXISTS\s+)?["`]?(\w+)["`]?/gi)) {
    put(map, 'table', m[1]!, 'DROPPED');
  }
  for (const m of body.matchAll(/\bCREATE\s+(?:UNIQUE\s+)?INDEX\s+(?:IF\s+NOT\s+EXISTS\s+)?["`]?(\w+)["`]?\s+ON\s+["`]?(\w+)["`]?/gi)) {
    put(map, 'index', `${m[2]}.${m[1]}`);
  }
  for (const m of body.matchAll(/\bCREATE\s+TYPE\s+["`]?(\w+)["`]?\s+AS\s+ENUM\s*\(([^)]*)\)/gi)) {
    put(map, 'enum', m[1]!, m[2]!.replace(/'/g, '').trim());
  }
  return map;
}

/** For a single added migration file, treat CREATE/ADD as added and DROP as removed. */
function sqlFileAsChanges(text: string, meta: { source: string; stack: SchemaStack; repo: string }): SchemaChange[] {
  const out: SchemaChange[] = [];
  const body = stripComments(text);

  for (const m of body.matchAll(/\bCREATE\s+TABLE\s+(?:IF\s+NOT\s+EXISTS\s+)?["`]?(\w+)["`]?\s*\(([\s\S]*?)\)\s*;/gi)) {
    const table = m[1]!;
    out.push({ action: 'added', kind: 'table', name: table, ...meta });
    for (const col of m[2]!.split(',')) {
      const c = col.trim().match(/^["`]?(\w+)["`]?\s+(.+)$/i);
      if (!c || /^(CONSTRAINT|PRIMARY|UNIQUE|FOREIGN|CHECK|INDEX|KEY)$/i.test(c[1]!)) continue;
      out.push({ action: 'added', kind: 'column', name: `${table}.${c[1]}`, detail: c[2]!.trim(), ...meta });
    }
  }
  for (const m of body.matchAll(/\bALTER\s+TABLE\s+["`]?(\w+)["`]?\s+ADD\s+(?:COLUMN\s+)?["`]?(\w+)["`]?\s+([^;]+)/gi)) {
    out.push({ action: 'added', kind: 'column', name: `${m[1]}.${m[2]}`, detail: m[3]!.trim(), ...meta });
  }
  for (const m of body.matchAll(/\bALTER\s+TABLE\s+["`]?(\w+)["`]?\s+DROP\s+(?:COLUMN\s+)?["`]?(\w+)["`]?/gi)) {
    out.push({ action: 'removed', kind: 'column', name: `${m[1]}.${m[2]}`, ...meta });
  }
  for (const m of body.matchAll(/\bALTER\s+TABLE\s+["`]?(\w+)["`]?\s+ALTER\s+(?:COLUMN\s+)?["`]?(\w+)["`]?\s+([^;]+)/gi)) {
    out.push({ action: 'modified', kind: 'column', name: `${m[1]}.${m[2]}`, detail: m[3]!.trim(), ...meta });
  }
  for (const m of body.matchAll(/\bDROP\s+TABLE\s+(?:IF\s+EXISTS\s+)?["`]?(\w+)["`]?/gi)) {
    out.push({ action: 'removed', kind: 'table', name: m[1]!, ...meta });
  }
  for (const m of body.matchAll(/\bCREATE\s+(?:UNIQUE\s+)?INDEX\s+(?:IF\s+NOT\s+EXISTS\s+)?["`]?(\w+)["`]?\s+ON\s+["`]?(\w+)["`]?/gi)) {
    out.push({ action: 'added', kind: 'index', name: `${m[2]}.${m[1]}`, ...meta });
  }
  for (const m of body.matchAll(/\bDROP\s+INDEX\s+(?:IF\s+EXISTS\s+)?["`]?(\w+)["`]?/gi)) {
    out.push({ action: 'removed', kind: 'index', name: m[1]!, ...meta });
  }
  for (const m of body.matchAll(/\bCREATE\s+TYPE\s+["`]?(\w+)["`]?\s+AS\s+ENUM\s*\(([^)]*)\)/gi)) {
    out.push({ action: 'added', kind: 'enum', name: m[1]!, detail: m[2]!.replace(/'/g, '').trim(), ...meta });
  }
  return out;
}

// --- TypeORM entities -------------------------------------------------------

export function parseTypeOrmEntity(text: string): ObjectMap {
  const map: ObjectMap = new Map();
  const body = stripComments(text);
  const entity = body.match(/@Entity\s*\(\s*(?:['"](\w+)['"])?\s*\)[\s\S]*?\b(?:export\s+)?class\s+(\w+)/);
  if (!entity) return map;
  const table = entity[1] || entity[2]!;
  const className = entity[2]!;
  put(map, 'table', table);
  put(map, 'model', className, table !== className ? `table ${table}` : undefined);

  // Walk property decorators; decorator args may contain nested parentheses (() => Post, …).
  const decoNames =
    'PrimaryGeneratedColumn|PrimaryColumn|Column|CreateDateColumn|UpdateDateColumn|DeleteDateColumn|ManyToOne|OneToMany|OneToOne|ManyToMany|JoinColumn';
  const propRe = new RegExp(
    `@(?:${decoNames})\\b[\\s\\S]*?(?:public\\s+|protected\\s+|private\\s+|readonly\\s+)*(\\w+)\\s*[?:]?\\s*:\\s*([^;=\\n]+)`,
    'g',
  );
  for (const m of body.matchAll(propRe)) {
    const chunk = m[0]!;
    const deco = chunk.match(new RegExp(`^@(?:${decoNames})`))?.[0]?.slice(1) ?? 'Column';
    const field = m[1]!;
    const type = m[2]!.trim();
    if (/ToOne|ToMany|ManyToMany/.test(deco)) {
      put(map, 'relation', `${className}.${field}`, `${deco} → ${type}`);
      put(map, 'field', `${className}.${field}`, `${deco} ${type}`);
    } else {
      put(map, 'column', `${table}.${field}`, `${deco} ${type}`.trim());
      put(map, 'field', `${className}.${field}`, `${deco} ${type}`.trim());
    }
  }
  return map;
}

// --- Drizzle ----------------------------------------------------------------

export function parseDrizzleSchema(text: string): ObjectMap {
  const map: ObjectMap = new Map();
  const body = stripComments(text);
  // export const users = pgTable('users', { id: serial('id'), email: text('email').notNull() })
  const tableRe =
    /(?:export\s+)?const\s+(\w+)\s*=\s*(?:pgTable|mysqlTable|sqliteTable)\s*\(\s*['"](\w+)['"]\s*,\s*\{([\s\S]*?)\}\s*(?:,|\))/g;
  for (const m of body.matchAll(tableRe)) {
    const table = m[2]!;
    put(map, 'table', table, `binding ${m[1]}`);
    for (const col of m[3]!.split(',')) {
      const c = col.trim().match(/^(\w+)\s*:\s*(\w+)\s*\(\s*['"](\w+)['"]/);
      if (!c) continue;
      put(map, 'column', `${table}.${c[3]}`, `${c[2]} (field ${c[1]})`);
    }
  }
  return map;
}

// --- Sequelize --------------------------------------------------------------

export function parseSequelizeModel(text: string): ObjectMap {
  const map: ObjectMap = new Map();
  const body = stripComments(text);
  // sequelize.define('User', { email: { type: DataTypes.STRING } })
  const define = body.match(/\.define\s*\(\s*['"](\w+)['"]\s*,\s*\{([\s\S]*?)\}\s*(?:,|\))/);
  // class User extends Model { static init({ email: DataTypes.STRING }, …)
  const init = body.match(/class\s+(\w+)\s+extends\s+Model[\s\S]*?\.init\s*\(\s*\{([\s\S]*?)\}\s*,/);
  const hit = define || init;
  if (!hit) return map;
  const model = hit[1]!;
  put(map, 'model', model);
  put(map, 'table', model);
  for (const col of hit[2]!.split(',')) {
    const c = col.trim().match(/^(\w+)\s*:/);
    if (!c) continue;
    put(map, 'column', `${model}.${c[1]}`);
    put(map, 'field', `${model}.${c[1]}`);
  }
  return map;
}

// --- Knex -------------------------------------------------------------------

function knexFileAsChanges(text: string, meta: { source: string; stack: SchemaStack; repo: string }): SchemaChange[] {
  const out: SchemaChange[] = [];
  const body = stripComments(text);
  for (const m of body.matchAll(/\.createTable\s*\(\s*['"](\w+)['"]/g)) {
    out.push({ action: 'added', kind: 'table', name: m[1]!, ...meta });
  }
  for (const m of body.matchAll(/\.dropTable(?:IfExists)?\s*\(\s*['"](\w+)['"]/g)) {
    out.push({ action: 'removed', kind: 'table', name: m[1]!, ...meta });
  }
  for (const m of body.matchAll(/\.table\s*\(\s*['"](\w+)['"]\s*,\s*(?:async\s*)?\(?\s*(\w+)/g)) {
    const table = m[1]!;
    const t = m[2]!;
    for (const add of body.matchAll(
      new RegExp(`\\b${t}\\.(?:string|integer|text|boolean|uuid|timestamp|increments|specificType)\\s*\\(\\s*['"](\\w+)['"]`, 'g'),
    )) {
      out.push({ action: 'added', kind: 'column', name: `${table}.${add[1]}`, ...meta });
    }
    for (const drop of body.matchAll(new RegExp(`\\b${t}\\.dropColumn\\s*\\(\\s*['"](\\w+)['"]`, 'g'))) {
      out.push({ action: 'removed', kind: 'column', name: `${table}.${drop[1]}`, ...meta });
    }
  }
  return out;
}

// --- Classification ---------------------------------------------------------

export type DbFileKind =
  | { stack: 'prisma'; mode: 'schema' }
  | { stack: 'sql'; mode: 'migration' }
  | { stack: 'typeorm'; mode: 'entity' | 'migration' }
  | { stack: 'drizzle'; mode: 'schema' }
  | { stack: 'sequelize'; mode: 'model' }
  | { stack: 'knex'; mode: 'migration' };

export function classifyDbFile(path: string, content?: string): DbFileKind | null {
  const norm = path.replace(/\\/g, '/');
  const base = norm.split('/').pop() ?? norm;

  if (base === 'schema.prisma' || norm.endsWith('.prisma')) return { stack: 'prisma', mode: 'schema' };

  if (/\.sql$/i.test(base) && /(^|\/)(migrations?|db|database|sql)\//i.test(norm)) {
    return { stack: 'sql', mode: 'migration' };
  }
  if (/\.sql$/i.test(base) && content && /\b(CREATE|ALTER|DROP)\s+TABLE\b/i.test(content)) {
    return { stack: 'sql', mode: 'migration' };
  }

  if (/(^|\/)drizzle\//i.test(norm) || /drizzle.*schema/i.test(base)) {
    if (/\.[cm]?[jt]sx?$/i.test(base)) return { stack: 'drizzle', mode: 'schema' };
  }
  if (content && /\b(pgTable|mysqlTable|sqliteTable)\s*\(/.test(content)) {
    return { stack: 'drizzle', mode: 'schema' };
  }

  if (/(migration|migrations)/i.test(norm) && /\.[cm]?[jt]s$/i.test(base)) {
    if (content && /\bcreateTable\s*\(/.test(content)) return { stack: 'knex', mode: 'migration' };
    if (content && /QueryRunner|implements\s+MigrationInterface/.test(content)) {
      return { stack: 'typeorm', mode: 'migration' };
    }
    if (content && /\.sql`|queryRunner\.query/.test(content)) return { stack: 'typeorm', mode: 'migration' };
    if (/\d{8,}.*\.[cm]?[jt]s$/.test(base) || /_migration\./i.test(base)) {
      // Ambiguous TS migration: prefer knex if createTable appears later; else typeorm.
      return content && /\bcreateTable\s*\(/.test(content)
        ? { stack: 'knex', mode: 'migration' }
        : { stack: 'typeorm', mode: 'migration' };
    }
  }

  if (content && /@Entity\s*\(/.test(content)) return { stack: 'typeorm', mode: 'entity' };
  if (/(^|\/)entities?\//i.test(norm) && /\.[cm]?[jt]sx?$/i.test(base) && content && /@Column\s*\(/.test(content)) {
    return { stack: 'typeorm', mode: 'entity' };
  }

  if (content && (/\.define\s*\(\s*['"]\w+['"]/.test(content) || /extends\s+Model[\s\S]*\.init\s*\(/.test(content))) {
    return { stack: 'sequelize', mode: 'model' };
  }
  if (/(^|\/)models?\//i.test(norm) && /\.[cm]?[jt]sx?$/i.test(base) && content && /sequelize|DataTypes/.test(content)) {
    return { stack: 'sequelize', mode: 'model' };
  }

  if (content && /\bcreateTable\s*\(/.test(content) && /(migration|knex)/i.test(norm)) {
    return { stack: 'knex', mode: 'migration' };
  }

  return null;
}

function parseSchemaFile(kind: DbFileKind, text: string): ObjectMap | null {
  switch (kind.stack) {
    case 'prisma':
      return parsePrismaSchema(text);
    case 'drizzle':
      return parseDrizzleSchema(text);
    case 'typeorm':
      return kind.mode === 'entity' ? parseTypeOrmEntity(text) : null;
    case 'sequelize':
      return parseSequelizeModel(text);
    case 'sql':
      return parseSqlSchema(text);
    case 'knex':
      return null;
  }
}

function changesFromMigrationFile(
  kind: DbFileKind,
  text: string,
  meta: { source: string; stack: SchemaStack; repo: string },
): SchemaChange[] {
  if (kind.stack === 'sql') return sqlFileAsChanges(text, meta);
  if (kind.stack === 'knex') return knexFileAsChanges(text, meta);
  if (kind.stack === 'typeorm' && kind.mode === 'migration') {
    // TypeORM migrations often embed SQL strings — reuse the SQL extractor on those strings.
    const chunks = [...text.matchAll(/[`'"]([\s\S]*?)[`'"]/g)].map((m) => m[1]!).filter((s) => /\b(CREATE|ALTER|DROP)\s+/i.test(s));
    if (!chunks.length) return sqlFileAsChanges(text, meta);
    return chunks.flatMap((c) => sqlFileAsChanges(c, meta));
  }
  return [];
}

function readAt(repos: RepoState[], repoName: string, commit: string, path: string): string | undefined {
  const r = repos.find((x) => x.name === repoName);
  if (!r) return undefined;
  return fileAt(r.worktreePath, commit, path);
}

/**
 * Object-level DB architecture changes for the captured change set.
 * Schema files (Prisma / Drizzle / entities / models) are diffed as object maps.
 * Migration files are interpreted as a sequence of add/remove/modify operations.
 */
export function computeSchemaDiff(repos: RepoState[], facts: RepoFacts[]): SchemaDiff {
  const changes: SchemaChange[] = [];
  const unparsed: SchemaDiff['unparsed'] = [];
  const seen = new Set<string>();

  for (const f of facts) {
    for (const file of f.files) {
      const path = file.path;
      const status = file.status[0] ?? 'M';
      const after = status === 'D' ? undefined : readAt(repos, f.repo, f.headCommit, path);
      const before = status === 'A' ? undefined : readAt(repos, f.repo, f.baseCommit, path);
      const sample = after ?? before ?? '';
      const kind = classifyDbFile(path, sample);
      if (!kind) continue;

      const meta = { source: path, stack: kind.stack, repo: f.repo };
      const id = `${f.repo}:${path}:${kind.stack}`;
      if (seen.has(id)) continue;
      seen.add(id);

      // Migration-style files: interpret the file contents as operations (added file = apply; deleted = reverse roughly).
      if (kind.mode === 'migration') {
        if (status === 'A' && after) {
          const ops = changesFromMigrationFile(kind, after, meta);
          if (!ops.length) unparsed.push({ ...meta, path, reason: 'migration file had no recognised schema statements' });
          else changes.push(...ops);
        } else if (status === 'D' && before) {
          const ops = changesFromMigrationFile(kind, before, meta).map((c) => ({
            ...c,
            action: (c.action === 'added' ? 'removed' : c.action === 'removed' ? 'added' : c.action) as SchemaChange['action'],
          }));
          if (!ops.length) unparsed.push({ ...meta, path, reason: 'deleted migration file had no recognised schema statements' });
          else changes.push(...ops);
        } else if (after || before) {
          // Modified migration: report objects from the new file as modified/added; do not invent a reverse of the old file.
          const ops = changesFromMigrationFile(kind, after ?? before ?? '', meta).map((c) =>
            c.action === 'added' ? { ...c, action: 'modified' as const, detail: c.detail ?? 'migration file changed' } : c,
          );
          if (!ops.length) unparsed.push({ ...meta, path, reason: 'modified migration file had no recognised schema statements' });
          else changes.push(...ops);
        }
        continue;
      }

      const left = before ? parseSchemaFile(kind, before) : new Map();
      const right = after ? parseSchemaFile(kind, after) : new Map();
      if (!left && !right) {
        unparsed.push({ ...meta, path, reason: 'could not parse schema objects' });
        continue;
      }
      const beforeMap = left ?? new Map();
      const afterMap = right ?? new Map();
      if (status === 'A') {
        for (const [k, obj] of afterMap) {
          changes.push({ action: 'added', kind: obj.kind, name: k.slice(k.indexOf(':') + 1), detail: obj.detail, ...meta });
        }
      } else if (status === 'D') {
        for (const [k, obj] of beforeMap) {
          changes.push({ action: 'removed', kind: obj.kind, name: k.slice(k.indexOf(':') + 1), detail: obj.detail, ...meta });
        }
      } else {
        changes.push(...diffMaps(beforeMap, afterMap, meta));
      }
    }
  }

  return { changes: dedupeChanges(changes), unparsed };
}

function dedupeChanges(changes: SchemaChange[]): SchemaChange[] {
  const map = new Map<string, SchemaChange>();
  for (const c of changes) {
    const k = `${c.repo}|${c.stack}|${c.action}|${c.kind}|${c.name}|${c.source}`;
    if (!map.has(k)) map.set(k, c);
  }
  return [...map.values()].sort((a, b) =>
    a.stack.localeCompare(b.stack) || a.action.localeCompare(b.action) || a.name.localeCompare(b.name),
  );
}

/** True when any changed path looks like a DB schema or migration source (cheap, no git show). */
export function changeSetTouchesDb(files: ChangedFile[]): boolean {
  return files.some((f) => classifyDbFile(f.path) !== null);
}

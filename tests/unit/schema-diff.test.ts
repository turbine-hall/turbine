import { describe, expect, it } from 'vitest';
import {
  classifyDbFile,
  parseDrizzleSchema,
  parsePrismaSchema,
  parseSequelizeModel,
  parseSqlSchema,
  parseTypeOrmEntity,
} from '../../apps/cli/src/engine/docs/schema-diff.js';

describe('classifyDbFile', () => {
  it('recognises each supported stack', () => {
    expect(classifyDbFile('prisma/schema.prisma')?.stack).toBe('prisma');
    expect(classifyDbFile('db/migrations/001_init.sql', 'CREATE TABLE users (id int);')?.stack).toBe('sql');
    expect(classifyDbFile('src/user.entity.ts', "@Entity('users')\nexport class User {}")?.stack).toBe('typeorm');
    expect(classifyDbFile('src/schema.ts', "export const users = pgTable('users', { id: serial('id') })")?.stack).toBe('drizzle');
    expect(classifyDbFile('models/user.js', "sequelize.define('User', { email: DataTypes.STRING })")?.stack).toBe('sequelize');
    expect(classifyDbFile('migrations/20240101_users.js', "exports.up = (knex) => knex.schema.createTable('users', t => {})")?.stack).toBe(
      'knex',
    );
    expect(classifyDbFile('src/app.ts', 'export const x = 1')).toBeNull();
  });
});

describe('parsePrismaSchema', () => {
  it('extracts models, fields, enums and relations', () => {
    const map = parsePrismaSchema(`
      enum Role { ADMIN USER }
      model User {
        id    String @id
        email String @unique
        posts Post[] @relation("AuthorPosts")
      }
    `);
    expect(map.get('enum:Role')?.detail).toContain('ADMIN');
    expect(map.has('model:User')).toBe(true);
    expect(map.get('field:User.email')?.detail).toMatch(/String/);
    expect(map.has('relation:User.posts')).toBe(true);
  });

  it('diffs as added field when a column appears', () => {
    const before = parsePrismaSchema(`model User { id String @id }`);
    const after = parsePrismaSchema(`model User { id String @id\n email String }`);
    expect(after.has('field:User.email')).toBe(true);
    expect(before.has('field:User.email')).toBe(false);
  });
});

describe('parseSqlSchema', () => {
  it('extracts tables and columns from CREATE TABLE', () => {
    const map = parseSqlSchema(`
      CREATE TABLE users (
        id uuid PRIMARY KEY,
        email text NOT NULL
      );
      CREATE INDEX users_email_idx ON users (email);
    `);
    expect(map.has('table:users')).toBe(true);
    expect(map.get('column:users.email')?.detail).toMatch(/text/i);
    expect(map.has('index:users.users_email_idx')).toBe(true);
  });
});

describe('parseTypeOrmEntity', () => {
  it('extracts table, columns and relations', () => {
    const map = parseTypeOrmEntity(`
      @Entity('users')
      export class User {
        @PrimaryGeneratedColumn()
        id: number;

        @Column()
        email: string;

        @OneToMany(() => Post, (p) => p.user)
        posts: Post[];
      }
    `);
    expect(map.has('table:users')).toBe(true);
    expect(map.has('column:users.email')).toBe(true);
    expect(map.has('relation:User.posts')).toBe(true);
  });
});

describe('parseDrizzleSchema', () => {
  it('extracts pgTable columns', () => {
    const map = parseDrizzleSchema(`
      export const users = pgTable('users', {
        id: serial('id').primaryKey(),
        email: text('email').notNull(),
      });
    `);
    expect(map.has('table:users')).toBe(true);
    expect(map.has('column:users.email')).toBe(true);
  });
});

describe('parseSequelizeModel', () => {
  it('extracts define() attributes', () => {
    const map = parseSequelizeModel(`
      sequelize.define('User', {
        email: { type: DataTypes.STRING },
        age: DataTypes.INTEGER,
      });
    `);
    expect(map.has('model:User')).toBe(true);
    expect(map.has('column:User.email')).toBe(true);
  });
});

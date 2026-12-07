import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import type { SQLInputValue } from 'node:sqlite';

const { DatabaseSync } = createRequire(import.meta.url)('node:sqlite') as typeof import('node:sqlite');

export class FakeD1 {
  readonly sqlite = new DatabaseSync(':memory:');

  constructor() {
    this.sqlite.exec(readFileSync(new URL('../schema.sql', import.meta.url), 'utf8'));
  }

  prepare(sql: string) {
    const statement = this.sqlite.prepare(sql);
    // D1 binds numbered and anonymous placeholders by position.
    const numbered = /\?\d/.test(sql);
    function bind(...args: SQLInputValue[]) {
      const named = Object.fromEntries(args.map((v, i) => [String(i + 1), v]));
      function execute() {
        const before = changes();
        const results = numbered ? statement.all(named) : statement.all(...args);
        return { results, meta: { changes: changes() - before } };
      }
      const first = () => (numbered ? statement.get(named) : statement.get(...args)) ?? null;
      return { bind, all: execute, run: execute, first };
    }
    const changes = () => Number(this.sqlite.prepare('SELECT total_changes() AS n').get()!.n);
    return bind();
  }

  batch(statements: ReturnType<FakeD1['prepare']>[]) {
    this.sqlite.exec('BEGIN');
    try {
      const results = statements.map(s => s.all());
      this.sqlite.exec('COMMIT');
      return results;
    } catch (error) {
      this.sqlite.exec('ROLLBACK');
      throw error;
    }
  }
}

import { DatabaseSync, type SQLInputValue } from 'node:sqlite';
import type { SqlDriver, SqlParam } from './syncQueue';

/**
 * Node.js built-in SQLite driver (used for deterministic local-substitutable tests).
 */
export class NodeSqliteDriver implements SqlDriver {
  private readonly db: DatabaseSync;

  constructor(filename = ':memory:') {
    this.db = new DatabaseSync(filename);
  }

  async exec(sql: string): Promise<void> {
    this.db.exec(sql);
  }

  async run(sql: string, params: SqlParam[] = []): Promise<void> {
    const stmt = this.db.prepare(sql);
    stmt.run(...(params as SQLInputValue[]));
  }

  async getAll<T extends Record<string, unknown>>(sql: string, params: SqlParam[] = []): Promise<T[]> {
    const stmt = this.db.prepare(sql);
    return stmt.all(...(params as SQLInputValue[])) as T[];
  }

  async getFirst<T extends Record<string, unknown>>(
    sql: string,
    params: SqlParam[] = [],
  ): Promise<T | null> {
    const stmt = this.db.prepare(sql);
    const row = stmt.get(...(params as SQLInputValue[]));
    return (row as T | undefined) ?? null;
  }

  close(): void {
    this.db.close();
  }
}

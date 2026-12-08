import * as SQLite from 'expo-sqlite';
import type { SqlDriver, SqlParam } from './syncQueue';

export class ExpoSqliteDriver implements SqlDriver {
  private dbPromise: Promise<SQLite.SQLiteDatabase> | null = null;
  private readonly dbName: string;

  constructor(dbName = 'driveguard_sync.db') {
    this.dbName = dbName;
  }

  private getDb(): Promise<SQLite.SQLiteDatabase> {
    if (!this.dbPromise) {
      this.dbPromise = SQLite.openDatabaseAsync(this.dbName);
    }
    return this.dbPromise;
  }

  async exec(sql: string): Promise<void> {
    const db = await this.getDb();
    await db.execAsync(sql);
  }

  async run(sql: string, params: SqlParam[] = []): Promise<void> {
    const db = await this.getDb();
    await db.runAsync(sql, params);
  }

  async getAll<T extends Record<string, unknown>>(sql: string, params: SqlParam[] = []): Promise<T[]> {
    const db = await this.getDb();
    return db.getAllAsync<T>(sql, params);
  }

  async getFirst<T extends Record<string, unknown>>(
    sql: string,
    params: SqlParam[] = [],
  ): Promise<T | null> {
    const db = await this.getDb();
    return db.getFirstAsync<T>(sql, params);
  }
}

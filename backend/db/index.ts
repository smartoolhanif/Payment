import fs from 'node:fs';
import path from 'node:path';
import Database from 'better-sqlite3';

export type DbInstance = Database.Database;

export function openDatabase(dbPath: string): DbInstance {
  if (dbPath !== ':memory:') {
    const dir = path.dirname(path.resolve(dbPath));
    fs.mkdirSync(dir, { recursive: true });
  }
  const db = new Database(dbPath);
  const schemaPath = path.resolve(process.cwd(), 'db', 'schema.sql');
  const schemaSql = fs.readFileSync(schemaPath, 'utf8');
  db.exec(schemaSql);
  return db;
}

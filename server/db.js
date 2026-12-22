import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';
import { SCHEMA_SQL } from './schema.js';
import { seedDatabase } from './seed.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const ROOT_DIR = path.resolve(__dirname, '..');
export const DB_PATH = process.env.POWERWATCH_DB
  ? path.resolve(process.env.POWERWATCH_DB)
  : path.join(ROOT_DIR, 'data', 'powerwatch.sqlite');

let dbInstance = null;

export function getDb() {
  if (dbInstance) return dbInstance;

  fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });
  const db = new DatabaseSync(DB_PATH);
  db.exec('PRAGMA journal_mode = WAL');
  db.exec('PRAGMA foreign_keys = ON');
  db.exec('PRAGMA busy_timeout = 5000');
  db.exec(SCHEMA_SQL);

  const row = db.prepare('SELECT COUNT(*) AS count FROM communities').get();
  if (Number(row.count) === 0) {
    seedDatabase(db);
  }

  dbInstance = db;
  return db;
}

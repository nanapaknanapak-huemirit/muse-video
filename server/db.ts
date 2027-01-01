import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { config } from './config';

let db: DatabaseSync | null = null;

const SCHEMA = `
PRAGMA journal_mode = WAL;
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  google_sub TEXT UNIQUE,
  email TEXT NOT NULL,
  name TEXT NOT NULL,
  avatar_url TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS sessions (
  token_hash TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS api_keys (
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  provider TEXT NOT NULL,
  encrypted_key TEXT NOT NULL,
  last4 TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  PRIMARY KEY (user_id, provider)
);

CREATE TABLE IF NOT EXISTS uploads (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  file_path TEXT NOT NULL,
  mime_type TEXT NOT NULL,
  size_bytes INTEGER NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS generations (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  upload_id TEXT REFERENCES uploads(id) ON DELETE SET NULL,
  provider TEXT NOT NULL DEFAULT 'gemini',
  model TEXT NOT NULL,
  mode TEXT NOT NULL,
  prompt TEXT NOT NULL,
  aspect_ratio TEXT NOT NULL,
  duration_seconds INTEGER NOT NULL,
  resolution TEXT NOT NULL,
  status TEXT NOT NULL,
  video_path TEXT,
  export_path TEXT,
  mime_type TEXT,
  provider_interaction_id TEXT,
  error_message TEXT,
  estimated_cost_usd REAL NOT NULL,
  created_at TEXT NOT NULL,
  started_at TEXT,
  completed_at TEXT
);

CREATE INDEX IF NOT EXISTS idx_generations_user_created
  ON generations(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id);
`;

export function migrateDb(database: DatabaseSync): void {
  const columns = database.prepare('PRAGMA table_info(api_keys)').all() as unknown as Array<{
    name: string;
    pk: number;
  }>;
  const primaryKey = columns
    .filter((column) => Number(column.pk) > 0)
    .sort((a, b) => Number(a.pk) - Number(b.pk))
    .map((column) => column.name);
  const hasCompositeKey = primaryKey.length === 2 && primaryKey[0] === 'user_id' && primaryKey[1] === 'provider';

  if (!hasCompositeKey) {
    const hasProvider = columns.some((column) => column.name === 'provider');
    const legacyProvider = hasProvider
      ? "CASE WHEN provider = 'zhipu' THEN 'zhipu' ELSE 'gemini' END"
      : "'gemini'";
    database.exec('BEGIN IMMEDIATE');
    try {
      database.exec('DROP TABLE IF EXISTS api_keys_new');
      database.exec(`
        CREATE TABLE api_keys_new (
          user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
          provider TEXT NOT NULL,
          encrypted_key TEXT NOT NULL,
          last4 TEXT NOT NULL,
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL,
          PRIMARY KEY (user_id, provider)
        )
      `);
      database.exec(`
        INSERT INTO api_keys_new (user_id, provider, encrypted_key, last4, created_at, updated_at)
        SELECT user_id, ${legacyProvider}, encrypted_key, last4, created_at, updated_at
        FROM api_keys
      `);
      database.exec('DROP TABLE api_keys');
      database.exec('ALTER TABLE api_keys_new RENAME TO api_keys');
      database.exec('COMMIT');
    } catch (error) {
      database.exec('ROLLBACK');
      throw error;
    }
  }

  const generationColumns = database.prepare('PRAGMA table_info(generations)').all() as unknown as Array<{
    name: string;
  }>;
  if (!generationColumns.some((column) => column.name === 'provider')) {
    database.exec("ALTER TABLE generations ADD COLUMN provider TEXT NOT NULL DEFAULT 'gemini'");
  }
  if (!generationColumns.some((column) => column.name === 'export_path')) {
    database.exec('ALTER TABLE generations ADD COLUMN export_path TEXT');
  }
  database.exec("UPDATE generations SET provider = 'gemini' WHERE provider = 'google'");
}

export function initDb(): DatabaseSync {
  if (db) return db;
  fs.mkdirSync(config.dataDir, { recursive: true });
  fs.mkdirSync(path.join(config.dataDir, 'uploads'), { recursive: true });
  fs.mkdirSync(path.join(config.dataDir, 'videos'), { recursive: true });
  db = new DatabaseSync(path.join(config.dataDir, 'muse.db'));
  db.exec(SCHEMA);
  migrateDb(db);
  return db;
}

export function getDb(): DatabaseSync {
  if (!db) return initDb();
  return db;
}

export function resolveDataPath(relativePath: string): string {
  const full = path.resolve(config.dataDir, relativePath);
  if (!full.startsWith(config.dataDir + path.sep) && full !== config.dataDir) {
    throw new Error('Invalid data path.');
  }
  return full;
}

export function removeFileIfExists(relativePath: string | null | undefined): void {
  if (!relativePath) return;
  try {
    const full = resolveDataPath(relativePath);
    if (fs.existsSync(full)) fs.unlinkSync(full);
  } catch {
    // Best-effort cleanup.
  }
}

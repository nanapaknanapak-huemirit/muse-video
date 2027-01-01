import { DatabaseSync } from 'node:sqlite';
import { describe, expect, it } from 'vitest';
import { migrateDb } from '../server/db';

describe('database migration', () => {
  it('upgrades legacy single-key storage and generation provider values', () => {
    const db = new DatabaseSync(':memory:');
    db.exec('PRAGMA foreign_keys = ON');
    db.exec(`
      CREATE TABLE users (
        id TEXT PRIMARY KEY
      );
      CREATE TABLE api_keys (
        user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
        encrypted_key TEXT NOT NULL,
        last4 TEXT NOT NULL,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
      CREATE TABLE generations (
        id TEXT PRIMARY KEY
      );
      INSERT INTO users (id) VALUES ('user_legacy');
      INSERT INTO api_keys (user_id, encrypted_key, last4, created_at, updated_at)
        VALUES ('user_legacy', 'v1.legacy-ciphertext', '1234', '2026-01-01T00:00:00.000Z', '2026-01-01T00:00:00.000Z');
      INSERT INTO generations (id) VALUES ('gen_legacy');
    `);

    migrateDb(db);

    const keyColumns = db.prepare('PRAGMA table_info(api_keys)').all() as Array<{ name: string; pk: number }>;
    expect(
      keyColumns
        .filter((column) => Number(column.pk) > 0)
        .sort((a, b) => Number(a.pk) - Number(b.pk))
        .map((column) => column.name),
    ).toEqual(['user_id', 'provider']);

    const legacyKey = db.prepare('SELECT provider, encrypted_key, last4 FROM api_keys WHERE user_id = ?').get('user_legacy');
    expect(legacyKey).toMatchObject({ provider: 'gemini', encrypted_key: 'v1.legacy-ciphertext', last4: '1234' });

    const legacyGeneration = db.prepare('SELECT provider, export_path FROM generations WHERE id = ?').get('gen_legacy');
    expect(legacyGeneration).toEqual({ provider: 'gemini', export_path: null });

    db.prepare(
      `INSERT INTO api_keys (user_id, provider, encrypted_key, last4, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?)`,
    ).run('user_legacy', 'zhipu', 'v1.zhipu-ciphertext', '5678', '2026-02-01T00:00:00.000Z', '2026-02-01T00:00:00.000Z');
    db.exec("UPDATE generations SET provider = 'google' WHERE id = 'gen_legacy'");

    migrateDb(db);

    const rows = db
      .prepare('SELECT provider, encrypted_key FROM api_keys WHERE user_id = ? ORDER BY provider')
      .all('user_legacy');
    expect(rows).toEqual([
      { provider: 'gemini', encrypted_key: 'v1.legacy-ciphertext' },
      { provider: 'zhipu', encrypted_key: 'v1.zhipu-ciphertext' },
    ]);
    expect(db.prepare('SELECT provider FROM generations WHERE id = ?').get('gen_legacy')).toEqual({ provider: 'gemini' });
    db.close();
  });
});

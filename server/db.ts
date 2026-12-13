import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

const DATA_DIR = path.resolve(process.cwd(), process.env.DATA_DIR || 'data');
export const STORAGE_VAULT_DIR = path.resolve(
  process.cwd(),
  process.env.STORAGE_DIR || 'storage/vault',
);
export const STORAGE_AVATARS_DIR = path.resolve(
  process.cwd(),
  process.env.AVATAR_DIR || 'storage/avatars',
);

fs.mkdirSync(DATA_DIR, { recursive: true });
fs.mkdirSync(STORAGE_VAULT_DIR, { recursive: true });
fs.mkdirSync(STORAGE_AVATARS_DIR, { recursive: true });

const DB_PATH = path.join(DATA_DIR, 'cybersite.sqlite');

export const db = new DatabaseSync(DB_PATH);

db.exec(`
  PRAGMA foreign_keys = ON;
  PRAGMA journal_mode = WAL;

  CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    email TEXT NOT NULL UNIQUE,
    full_name TEXT NOT NULL,
    password_hash TEXT NOT NULL,
    avatar_url TEXT,
    storage_quota_bytes INTEGER NOT NULL DEFAULT 1073741824,
    account_settings_json TEXT NOT NULL DEFAULT '{"defaultSort":"date","defaultView":"list","confirmDelete":true,"previewAutoPlay":true}',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS folders (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    parent_id TEXT REFERENCES folders(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS files (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    folder_id TEXT REFERENCES folders(id) ON DELETE SET NULL,
    original_name TEXT NOT NULL,
    storage_key TEXT NOT NULL UNIQUE,
    mime_type TEXT NOT NULL,
    category TEXT NOT NULL CHECK(category IN ('documents','pdf','pictures','videos','other')),
    size_bytes INTEGER NOT NULL,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS password_resets (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    code_hash TEXT NOT NULL,
    expires_at TEXT NOT NULL,
    used INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL
  );

  CREATE INDEX IF NOT EXISTS idx_folders_user ON folders(user_id, parent_id);
  CREATE INDEX IF NOT EXISTS idx_files_user ON files(user_id, folder_id, category);
  CREATE INDEX IF NOT EXISTS idx_resets_user ON password_resets(user_id, used);
`);

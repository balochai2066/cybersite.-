import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import dotenv from 'dotenv';
import express, { type NextFunction, type Request, type Response } from 'express';
import multer from 'multer';
import { createServer as createViteServer } from 'vite';
import type { AccountSettings, FileRecord, FolderItem, UserProfile } from './src/types/storage.ts';
import {
  DEFAULT_QUOTA_BYTES,
  getFileExtension,
  MAX_AVATAR_SIZE_BYTES,
  MAX_FILE_SIZE_BYTES,
  PICTURE_EXTENSIONS,
  sanitizeFilename,
  validateUploadCandidate,
  classifyFile,
} from './src/utils/files.ts';
import { db, STORAGE_AVATARS_DIR, STORAGE_VAULT_DIR } from './server/db.ts';
import { seedDemoAccount } from './server/seed.ts';
import {
  hashPassword,
  hashResetCode,
  resolveSafeUserPath,
  signToken,
  validateEmail,
  validatePasswordStrength,
  verifyPassword,
  verifyToken,
} from './server/security.ts';

dotenv.config();

const PORT = Number(process.env.PORT || 3000);
const SESSION_SECRET =
  process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex');

seedDemoAccount();

interface UserRow {
  id: string;
  email: string;
  full_name: string;
  password_hash: string;
  avatar_url: string | null;
  storage_quota_bytes: number;
  account_settings_json: string;
  created_at: string;
  updated_at: string;
}

interface FolderRow {
  id: string;
  user_id: string;
  parent_id: string | null;
  name: string;
  created_at: string;
  updated_at: string;
}

interface FileRow {
  id: string;
  user_id: string;
  folder_id: string | null;
  original_name: string;
  storage_key: string;
  mime_type: string;
  category: 'documents' | 'pdf' | 'pictures' | 'videos' | 'other';
  size_bytes: number;
  created_at: string;
  updated_at: string;
}

interface AuthenticatedRequest extends Request {
  authUser?: UserRow;
}

const DEFAULT_SETTINGS: AccountSettings = {
  defaultSort: 'date',
  defaultView: 'list',
  confirmDelete: true,
  previewAutoPlay: true,
};

function parseAccountSettings(raw: string | null | undefined): AccountSettings {
  if (!raw) return { ...DEFAULT_SETTINGS };
  try {
    const parsed = JSON.parse(raw) as Partial<AccountSettings>;
    return {
      defaultSort:
        parsed.defaultSort === 'name' || parsed.defaultSort === 'size' || parsed.defaultSort === 'date'
          ? parsed.defaultSort
          : 'date',
      defaultView: parsed.defaultView === 'grid' || parsed.defaultView === 'list' ? parsed.defaultView : 'list',
      confirmDelete: typeof parsed.confirmDelete === 'boolean' ? parsed.confirmDelete : true,
      previewAutoPlay: typeof parsed.previewAutoPlay === 'boolean' ? parsed.previewAutoPlay : true,
    };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

function getStorageSummary(userId: string): { usedBytes: number; totalFiles: number } {
  const row = db
    .prepare(
      'SELECT COALESCE(SUM(size_bytes), 0) AS used_bytes, COUNT(*) AS total_files FROM files WHERE user_id = ?',
    )
    .get(userId) as { used_bytes: number; total_files: number } | undefined;
  return {
    usedBytes: Number(row?.used_bytes ?? 0),
    totalFiles: Number(row?.total_files ?? 0),
  };
}

function toUserProfile(row: UserRow): UserProfile {
  const summary = getStorageSummary(row.id);
  return {
    id: row.id,
    email: row.email,
    fullName: row.full_name,
    avatarUrl: row.avatar_url,
    storageQuotaBytes: row.storage_quota_bytes,
    storageUsedBytes: summary.usedBytes,
    totalFiles: summary.totalFiles,
    accountSettings: parseAccountSettings(row.account_settings_json),
    createdAt: row.created_at,
  };
}

function toFolderItem(row: FolderRow): FolderItem {
  return {
    id: row.id,
    userId: row.user_id,
    parentId: row.parent_id,
    name: row.name,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function toFileRecord(row: FileRow): FileRecord {
  return {
    id: row.id,
    userId: row.user_id,
    folderId: row.folder_id,
    originalName: row.original_name,
    mimeType: row.mime_type,
    category: row.category,
    sizeBytes: row.size_bytes,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function extractBearer(req: Request): string | null {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) return null;
  const token = header.slice('Bearer '.length).trim();
  return token || null;
}

function requireAuth(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
  const token = extractBearer(req);
  if (!token) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }
  const payload = verifyToken(token, SESSION_SECRET);
  if (!payload || payload.type !== 'session') {
    res.status(401).json({ error: 'Invalid or expired session.' });
    return;
  }
  const user = db.prepare('SELECT * FROM users WHERE id = ?').get(payload.sub) as
    | UserRow
    | undefined;
  if (!user) {
    res.status(401).json({ error: 'Account no longer exists.' });
    return;
  }
  req.authUser = user;
  next();
}

function resolveFileAccessUser(req: Request, fileId: string): UserRow | null {
  const bearer = extractBearer(req);
  if (bearer) {
    const payload = verifyToken(bearer, SESSION_SECRET);
    if (payload && payload.type === 'session') {
      const user = db.prepare('SELECT * FROM users WHERE id = ?').get(payload.sub) as
        | UserRow
        | undefined;
      if (user) return user;
    }
  }
  const queryToken = typeof req.query.token === 'string' ? req.query.token.trim() : '';
  if (queryToken) {
    const payload = verifyToken(queryToken, SESSION_SECRET);
    if (payload && payload.type === 'file' && payload.fileId === fileId) {
      const user = db.prepare('SELECT * FROM users WHERE id = ?').get(payload.sub) as
        | UserRow
        | undefined;
      if (user) return user;
    }
  }
  return null;
}

const uploadMiddleware = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_FILE_SIZE_BYTES,
    files: 10,
  },
});

const avatarUploadMiddleware = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_AVATAR_SIZE_BYTES,
    files: 1,
  },
});

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '1mb' }));

  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });

  // Health route
  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, service: 'CyberSite' });
  });

  // Auth: Register
  app.post('/api/auth/register', (req, res) => {
    try {
      const fullName = typeof req.body?.fullName === 'string' ? req.body.fullName.trim() : '';
      const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
      const password = typeof req.body?.password === 'string' ? req.body.password : '';

      if (fullName.length < 2 || fullName.length > 80) {
        res.status(400).json({ error: 'Full name must be between 2 and 80 characters.' });
        return;
      }
      if (!validateEmail(email)) {
        res.status(400).json({ error: 'Please provide a valid email address.' });
        return;
      }
      const pwCheck = validatePasswordStrength(password);
      if (!pwCheck.valid) {
        res.status(400).json({ error: pwCheck.error });
        return;
      }

      const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(email);
      if (existing) {
        res.status(409).json({ error: 'An account with this email already exists.' });
        return;
      }

      const id = crypto.randomUUID();
      const now = new Date().toISOString();
      const passwordHash = hashPassword(password);

      db.prepare(
        `INSERT INTO users (id, email, full_name, password_hash, avatar_url, storage_quota_bytes, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      ).run(id, email, fullName, passwordHash, null, DEFAULT_QUOTA_BYTES, now, now);

      fs.mkdirSync(path.join(STORAGE_VAULT_DIR, id), { recursive: true });

      const userRow = db.prepare('SELECT * FROM users WHERE id = ?').get(id) as unknown as UserRow;
      const token = signToken(
        {
          sub: userRow.id,
          email: userRow.email,
          type: 'session',
          exp: Date.now() + 24 * 60 * 60 * 1000,
        },
        SESSION_SECRET,
      );

      res.status(201).json({ token, user: toUserProfile(userRow) });
    } catch (error) {
      console.error('Register error:', error);
      res.status(500).json({ error: 'Unable to complete registration right now.' });
    }
  });

  // Auth: Login
  app.post('/api/auth/login', (req, res) => {
    try {
      const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
      const password = typeof req.body?.password === 'string' ? req.body.password : '';

      if (!validateEmail(email) || !password) {
        res.status(400).json({ error: 'Email and password are required.' });
        return;
      }

      const userRow = db.prepare('SELECT * FROM users WHERE email = ?').get(email) as
        | UserRow
        | undefined;
      if (!userRow || !verifyPassword(password, userRow.password_hash)) {
        res.status(401).json({ error: 'Invalid email or password.' });
        return;
      }

      const token = signToken(
        {
          sub: userRow.id,
          email: userRow.email,
          type: 'session',
          exp: Date.now() + 24 * 60 * 60 * 1000,
        },
        SESSION_SECRET,
      );

      res.json({ token, user: toUserProfile(userRow) });
    } catch (error) {
      console.error('Login error:', error);
      res.status(500).json({ error: 'Unable to sign in right now.' });
    }
  });

  // Auth: Forgot Password (issues time-limited verification code)
  app.post('/api/auth/forgot-password', (req, res) => {
    try {
      const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
      if (!validateEmail(email)) {
        res.status(400).json({ error: 'Please enter a valid email address.' });
        return;
      }

      const userRow = db.prepare('SELECT id FROM users WHERE email = ?').get(email) as
        | { id: string }
        | undefined;

      if (!userRow) {
        res.json({
          message: 'If an account matches this email, a 6-digit recovery code has been generated.',
        });
        return;
      }

      const resetCode = String(crypto.randomInt(100000, 999999));
      const now = new Date().toISOString();
      const expiresAt = new Date(Date.now() + 15 * 60 * 1000).toISOString();

      db.prepare('UPDATE password_resets SET used = 1 WHERE user_id = ? AND used = 0').run(
        userRow.id,
      );
      db.prepare(
        `INSERT INTO password_resets (id, user_id, code_hash, expires_at, used, created_at)
         VALUES (?, ?, ?, ?, 0, ?)`,
      ).run(crypto.randomUUID(), userRow.id, hashResetCode(resetCode), expiresAt, now);

      res.json({
        message: 'A 6-digit recovery code has been generated and expires in 15 minutes.',
        sandboxCode: resetCode,
      });
    } catch (error) {
      console.error('Forgot password error:', error);
      res.status(500).json({ error: 'Unable to process password recovery.' });
    }
  });

  // Auth: Reset Password with code
  app.post('/api/auth/reset-password', (req, res) => {
    try {
      const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
      const code = typeof req.body?.code === 'string' ? req.body.code.trim() : '';
      const newPassword = typeof req.body?.newPassword === 'string' ? req.body.newPassword : '';

      if (!validateEmail(email) || !code) {
        res.status(400).json({ error: 'Email and verification code are required.' });
        return;
      }
      const pwCheck = validatePasswordStrength(newPassword);
      if (!pwCheck.valid) {
        res.status(400).json({ error: pwCheck.error });
        return;
      }

      const userRow = db.prepare('SELECT id FROM users WHERE email = ?').get(email) as
        | { id: string }
        | undefined;
      if (!userRow) {
        res.status(400).json({ error: 'Invalid or expired verification code.' });
        return;
      }

      const codeHash = hashResetCode(code);
      const resetRow = db
        .prepare(
          `SELECT id, expires_at FROM password_resets
           WHERE user_id = ? AND code_hash = ? AND used = 0
           ORDER BY created_at DESC LIMIT 1`,
        )
        .get(userRow.id, codeHash) as { id: string; expires_at: string } | undefined;

      if (!resetRow || Date.now() > Date.parse(resetRow.expires_at)) {
        res.status(400).json({ error: 'Invalid or expired verification code.' });
        return;
      }

      const newHash = hashPassword(newPassword);
      const now = new Date().toISOString();
      db.prepare('UPDATE users SET password_hash = ?, updated_at = ? WHERE id = ?').run(
        newHash,
        now,
        userRow.id,
      );
      db.prepare('UPDATE password_resets SET used = 1 WHERE id = ?').run(resetRow.id);

      res.json({ message: 'Your password has been updated. You can now sign in.' });
    } catch (error) {
      console.error('Reset password error:', error);
      res.status(500).json({ error: 'Unable to reset password.' });
    }
  });

  // Auth: Current Profile
  app.get('/api/auth/me', requireAuth, (req: AuthenticatedRequest, res) => {
    res.json({ user: toUserProfile(req.authUser!) });
  });

  // Profile: Update Full Name & Account Settings
  app.patch('/api/profile', requireAuth, (req: AuthenticatedRequest, res) => {
    try {
      const user = req.authUser!;
      const fullName =
        typeof req.body?.fullName === 'string' ? req.body.fullName.trim() : user.full_name;
      if (fullName.length < 2 || fullName.length > 80) {
        res.status(400).json({ error: 'Full name must be between 2 and 80 characters.' });
        return;
      }

      const currentSettings = parseAccountSettings(user.account_settings_json);
      const incoming = req.body?.accountSettings ?? {};
      const mergedSettings: AccountSettings = {
        defaultSort:
          incoming.defaultSort === 'date' ||
          incoming.defaultSort === 'name' ||
          incoming.defaultSort === 'size'
            ? incoming.defaultSort
            : currentSettings.defaultSort,
        defaultView:
          incoming.defaultView === 'list' || incoming.defaultView === 'grid'
            ? incoming.defaultView
            : currentSettings.defaultView,
        confirmDelete:
          typeof incoming.confirmDelete === 'boolean'
            ? incoming.confirmDelete
            : currentSettings.confirmDelete,
        previewAutoPlay:
          typeof incoming.previewAutoPlay === 'boolean'
            ? incoming.previewAutoPlay
            : currentSettings.previewAutoPlay,
      };

      const now = new Date().toISOString();
      db.prepare(
        'UPDATE users SET full_name = ?, account_settings_json = ?, updated_at = ? WHERE id = ?',
      ).run(fullName, JSON.stringify(mergedSettings), now, user.id);

      const updated = db.prepare('SELECT * FROM users WHERE id = ?').get(user.id) as unknown as UserRow;
      res.json({ user: toUserProfile(updated) });
    } catch (error) {
      console.error('Update profile error:', error);
      res.status(500).json({ error: 'Failed to update profile.' });
    }
  });

  // Profile: Change Password
  app.post('/api/profile/change-password', requireAuth, (req: AuthenticatedRequest, res) => {
    try {
      const user = req.authUser!;
      const currentPassword =
        typeof req.body?.currentPassword === 'string' ? req.body.currentPassword : '';
      const newPassword = typeof req.body?.newPassword === 'string' ? req.body.newPassword : '';

      if (!verifyPassword(currentPassword, user.password_hash)) {
        res.status(400).json({ error: 'Current password is incorrect.' });
        return;
      }

      const pwCheck = validatePasswordStrength(newPassword);
      if (!pwCheck.valid) {
        res.status(400).json({ error: pwCheck.error });
        return;
      }

      const now = new Date().toISOString();
      db.prepare('UPDATE users SET password_hash = ?, updated_at = ? WHERE id = ?').run(
        hashPassword(newPassword),
        now,
        user.id,
      );

      res.json({ message: 'Password updated successfully.' });
    } catch (error) {
      console.error('Change password error:', error);
      res.status(500).json({ error: 'Failed to update password.' });
    }
  });

  // Profile: Upload Avatar
  app.post(
    '/api/profile/avatar',
    requireAuth,
    (req: AuthenticatedRequest, res: Response) => {
      avatarUploadMiddleware.single('avatar')(req, res, (err) => {
        if (err) {
          res.status(400).json({ error: err.message || 'Avatar upload failed.' });
          return;
        }
        try {
          const user = req.authUser!;
          const file = req.file;
          if (!file) {
            res.status(400).json({ error: 'Please select an image file.' });
            return;
          }
          const ext = getFileExtension(file.originalname);
          if (!['.png', '.jpg', '.jpeg', '.webp'].includes(ext)) {
            res.status(400).json({ error: 'Profile picture must be PNG, JPG, or WebP.' });
            return;
          }

          const userAvatarDir = path.join(STORAGE_AVATARS_DIR, user.id);
          fs.mkdirSync(userAvatarDir, { recursive: true });
          const filename = `${crypto.randomUUID()}${ext}`;
          const targetPath = resolveSafeUserPath(STORAGE_AVATARS_DIR, user.id, filename);
          fs.writeFileSync(targetPath, file.buffer);

          const avatarUrl = `/api/profile/avatar/${user.id}/${filename}`;
          const now = new Date().toISOString();
          db.prepare('UPDATE users SET avatar_url = ?, updated_at = ? WHERE id = ?').run(
            avatarUrl,
            now,
            user.id,
          );

          const updated = db.prepare('SELECT * FROM users WHERE id = ?').get(user.id) as unknown as UserRow;
          res.json({ user: toUserProfile(updated) });
        } catch (uploadError) {
          console.error('Avatar save error:', uploadError);
          res.status(500).json({ error: 'Could not save profile picture.' });
        }
      });
    },
  );

  // Profile: Serve Avatar
  app.get('/api/profile/avatar/:userId/:filename', (req, res) => {
    try {
      const { userId, filename } = req.params;
      const ext = getFileExtension(filename);
      if (!PICTURE_EXTENSIONS.has(ext) || ext === '.svg') {
        res.status(400).end();
        return;
      }
      const targetPath = resolveSafeUserPath(STORAGE_AVATARS_DIR, userId, filename);
      if (!fs.existsSync(targetPath)) {
        res.status(404).end();
        return;
      }
      res.setHeader('Cache-Control', 'public, max-age=86400');
      res.sendFile(targetPath);
    } catch {
      res.status(403).end();
    }
  });

  // Folders: List
  app.get('/api/folders', requireAuth, (req: AuthenticatedRequest, res) => {
    const rows = db
      .prepare('SELECT * FROM folders WHERE user_id = ? ORDER BY LOWER(name) ASC')
      .all(req.authUser!.id) as unknown as FolderRow[];
    res.json({ folders: rows.map(toFolderItem) });
  });

  // Folders: Create
  app.post('/api/folders', requireAuth, (req: AuthenticatedRequest, res) => {
    try {
      const userId = req.authUser!.id;
      const rawName = typeof req.body?.name === 'string' ? req.body.name : '';
      const name = sanitizeFilename(rawName);
      const parentId =
        typeof req.body?.parentId === 'string' && req.body.parentId.trim()
          ? req.body.parentId.trim()
          : null;

      if (!rawName.trim() || name.length > 80) {
        res.status(400).json({ error: 'Folder name must be between 1 and 80 characters.' });
        return;
      }

      if (parentId) {
        const parentRow = db
          .prepare('SELECT id FROM folders WHERE id = ? AND user_id = ?')
          .get(parentId, userId);
        if (!parentRow) {
          res.status(404).json({ error: 'Parent folder not found.' });
          return;
        }
      }

      const duplicate = parentId
        ? db
            .prepare(
              'SELECT id FROM folders WHERE user_id = ? AND parent_id = ? AND LOWER(name) = LOWER(?)',
            )
            .get(userId, parentId, name)
        : db
            .prepare(
              'SELECT id FROM folders WHERE user_id = ? AND parent_id IS NULL AND LOWER(name) = LOWER(?)',
            )
            .get(userId, name);

      if (duplicate) {
        res.status(409).json({ error: 'A folder with this name already exists here.' });
        return;
      }

      const id = crypto.randomUUID();
      const now = new Date().toISOString();
      db.prepare(
        `INSERT INTO folders (id, user_id, parent_id, name, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?)`,
      ).run(id, userId, parentId, name, now, now);

      const created = db.prepare('SELECT * FROM folders WHERE id = ?').get(id) as unknown as FolderRow;
      res.status(201).json({ folder: toFolderItem(created) });
    } catch (error) {
      console.error('Create folder error:', error);
      res.status(500).json({ error: 'Failed to create folder.' });
    }
  });

  // Folders: Rename
  app.patch('/api/folders/:id', requireAuth, (req: AuthenticatedRequest, res) => {
    try {
      const userId = req.authUser!.id;
      const folderId = req.params.id;
      const rawName = typeof req.body?.name === 'string' ? req.body.name : '';
      const name = sanitizeFilename(rawName);

      if (!rawName.trim() || name.length > 80) {
        res.status(400).json({ error: 'Folder name must be between 1 and 80 characters.' });
        return;
      }

      const folder = db
        .prepare('SELECT * FROM folders WHERE id = ? AND user_id = ?')
        .get(folderId, userId) as FolderRow | undefined;
      if (!folder) {
        res.status(404).json({ error: 'Folder not found.' });
        return;
      }

      const now = new Date().toISOString();
      db.prepare('UPDATE folders SET name = ?, updated_at = ? WHERE id = ? AND user_id = ?').run(
        name,
        now,
        folderId,
        userId,
      );

      const updated = db.prepare('SELECT * FROM folders WHERE id = ?').get(folderId) as unknown as FolderRow;
      res.json({ folder: toFolderItem(updated) });
    } catch (error) {
      console.error('Rename folder error:', error);
      res.status(500).json({ error: 'Failed to rename folder.' });
    }
  });

  // Folders: Delete (safely moves contained files to parent folder/root)
  app.delete('/api/folders/:id', requireAuth, (req: AuthenticatedRequest, res) => {
    try {
      const userId = req.authUser!.id;
      const folderId = req.params.id;
      const folder = db
        .prepare('SELECT * FROM folders WHERE id = ? AND user_id = ?')
        .get(folderId, userId) as FolderRow | undefined;
      if (!folder) {
        res.status(404).json({ error: 'Folder not found.' });
        return;
      }

      db.prepare('UPDATE files SET folder_id = ? WHERE user_id = ? AND folder_id = ?').run(
        folder.parent_id,
        userId,
        folderId,
      );
      db.prepare('UPDATE folders SET parent_id = ? WHERE user_id = ? AND parent_id = ?').run(
        folder.parent_id,
        userId,
        folderId,
      );
      db.prepare('DELETE FROM folders WHERE id = ? AND user_id = ?').run(folderId, userId);

      res.json({ deleted: true });
    } catch (error) {
      console.error('Delete folder error:', error);
      res.status(500).json({ error: 'Failed to delete folder.' });
    }
  });

  // Files: List
  app.get('/api/files', requireAuth, (req: AuthenticatedRequest, res) => {
    const user = req.authUser!;
    const rows = db
      .prepare('SELECT * FROM files WHERE user_id = ? ORDER BY created_at DESC')
      .all(user.id) as unknown as FileRow[];
    const summary = getStorageSummary(user.id);
    res.json({
      files: rows.map(toFileRecord),
      storageUsedBytes: summary.usedBytes,
      totalFiles: summary.totalFiles,
      storageQuotaBytes: user.storage_quota_bytes,
    });
  });

  // Files: Upload
  app.post('/api/files/upload', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    uploadMiddleware.array('files', 10)(req, res, (err) => {
      if (err) {
        res.status(400).json({ error: err.message || 'Upload validation failed.' });
        return;
      }

      try {
        const user = req.authUser!;
        const uploaded = (req.files as Express.Multer.File[] | undefined) || [];
        if (uploaded.length === 0) {
          res.status(400).json({ error: 'Please select at least one file to upload.' });
          return;
        }

        const folderId =
          typeof req.body?.folderId === 'string' && req.body.folderId.trim()
            ? req.body.folderId.trim()
            : null;
        if (folderId) {
          const folderRow = db
            .prepare('SELECT id FROM folders WHERE id = ? AND user_id = ?')
            .get(folderId, user.id);
          if (!folderRow) {
            res.status(404).json({ error: 'Target folder not found.' });
            return;
          }
        }

        let runningUsed = getStorageSummary(user.id).usedBytes;
        const userDir = path.join(STORAGE_VAULT_DIR, user.id);
        fs.mkdirSync(userDir, { recursive: true });

        const createdRecords: FileRecord[] = [];
        const insertStmt = db.prepare(
          `INSERT INTO files (id, user_id, folder_id, original_name, storage_key, mime_type, category, size_bytes, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        );

        for (const item of uploaded) {
          const validation = validateUploadCandidate(
            item.originalname,
            item.mimetype,
            item.size,
            runningUsed,
            user.storage_quota_bytes,
          );
          if (!validation.valid || !validation.category || !validation.sanitizedName) {
            res.status(400).json({ error: validation.error || 'Invalid file upload.' });
            return;
          }

          const ext = getFileExtension(validation.sanitizedName);
          const storageKey = `${crypto.randomUUID()}${ext}`;
          const targetPath = resolveSafeUserPath(STORAGE_VAULT_DIR, user.id, storageKey);
          fs.writeFileSync(targetPath, item.buffer);

          const fileId = crypto.randomUUID();
          const now = new Date().toISOString();
          try {
            insertStmt.run(
              fileId,
              user.id,
              folderId,
              validation.sanitizedName,
              storageKey,
              item.mimetype || 'application/octet-stream',
              validation.category,
              item.size,
              now,
              now,
            );
          } catch (dbErr) {
            if (fs.existsSync(targetPath)) fs.unlinkSync(targetPath);
            throw dbErr;
          }

          runningUsed += item.size;
          const row = db.prepare('SELECT * FROM files WHERE id = ?').get(fileId) as unknown as FileRow;
          createdRecords.push(toFileRecord(row));
        }

        const summary = getStorageSummary(user.id);
        res.status(201).json({
          files: createdRecords,
          storageUsedBytes: summary.usedBytes,
          totalFiles: summary.totalFiles,
        });
      } catch (error) {
        console.error('Upload error:', error);
        res.status(500).json({ error: 'Unable to store uploaded files.' });
      }
    });
  });

  // Files: Rename or Move
  app.patch('/api/files/:id', requireAuth, (req: AuthenticatedRequest, res) => {
    try {
      const userId = req.authUser!.id;
      const fileId = req.params.id;
      const fileRow = db
        .prepare('SELECT * FROM files WHERE id = ? AND user_id = ?')
        .get(fileId, userId) as FileRow | undefined;

      if (!fileRow) {
        res.status(404).json({ error: 'File not found.' });
        return;
      }

      let nextName = fileRow.original_name;
      if (typeof req.body?.name === 'string') {
        const trimmed = req.body.name.trim();
        if (!trimmed) {
          res.status(400).json({ error: 'Filename cannot be empty.' });
          return;
        }
        nextName = sanitizeFilename(trimmed);
        if (!getFileExtension(nextName)) {
          const prevExt = getFileExtension(fileRow.original_name);
          if (prevExt) nextName = `${nextName}${prevExt}`;
        }
      }

      let nextFolderId = fileRow.folder_id;
      if (req.body?.folderId !== undefined) {
        if (req.body.folderId === null || req.body.folderId === '') {
          nextFolderId = null;
        } else if (typeof req.body.folderId === 'string') {
          const folderExists = db
            .prepare('SELECT id FROM folders WHERE id = ? AND user_id = ?')
            .get(req.body.folderId, userId);
          if (!folderExists) {
            res.status(404).json({ error: 'Target folder not found.' });
            return;
          }
          nextFolderId = req.body.folderId;
        }
      }

      const nextCategory = classifyFile(nextName, fileRow.mime_type);
      const now = new Date().toISOString();
      db.prepare(
        `UPDATE files SET original_name = ?, folder_id = ?, category = ?, updated_at = ?
         WHERE id = ? AND user_id = ?`,
      ).run(nextName, nextFolderId, nextCategory, now, fileId, userId);

      const updated = db.prepare('SELECT * FROM files WHERE id = ?').get(fileId) as unknown as FileRow;
      res.json({ file: toFileRecord(updated) });
    } catch (error) {
      console.error('Rename file error:', error);
      res.status(500).json({ error: 'Failed to update file.' });
    }
  });

  // Files: Delete
  app.delete('/api/files/:id', requireAuth, (req: AuthenticatedRequest, res) => {
    try {
      const userId = req.authUser!.id;
      const fileId = req.params.id;
      const fileRow = db
        .prepare('SELECT * FROM files WHERE id = ? AND user_id = ?')
        .get(fileId, userId) as FileRow | undefined;

      if (!fileRow) {
        res.status(404).json({ error: 'File not found.' });
        return;
      }

      const targetPath = resolveSafeUserPath(STORAGE_VAULT_DIR, userId, fileRow.storage_key);
      db.prepare('DELETE FROM files WHERE id = ? AND user_id = ?').run(fileId, userId);
      if (fs.existsSync(targetPath)) {
        fs.unlinkSync(targetPath);
      }

      const summary = getStorageSummary(userId);
      res.json({
        deleted: true,
        storageUsedBytes: summary.usedBytes,
        totalFiles: summary.totalFiles,
      });
    } catch (error) {
      console.error('Delete file error:', error);
      res.status(500).json({ error: 'Failed to delete file.' });
    }
  });

  // Files: Mint Short-Lived Scoped File Access Token (5 min)
  app.post('/api/files/:id/access-token', requireAuth, (req: AuthenticatedRequest, res) => {
    const userId = req.authUser!.id;
    const fileId = req.params.id;
    const fileRow = db
      .prepare('SELECT id FROM files WHERE id = ? AND user_id = ?')
      .get(fileId, userId);
    if (!fileRow) {
      res.status(404).json({ error: 'File not found.' });
      return;
    }

    const token = signToken(
      {
        sub: userId,
        email: req.authUser!.email,
        type: 'file',
        fileId,
        exp: Date.now() + 5 * 60 * 1000,
      },
      SESSION_SECRET,
    );

    res.json({ token });
  });

  // Files: Protected Download
  app.get('/api/files/:id/download', (req, res) => {
    try {
      const fileId = req.params.id;
      const user = resolveFileAccessUser(req, fileId);
      if (!user) {
        res.status(401).json({ error: 'Unauthorized file access.' });
        return;
      }

      const fileRow = db
        .prepare('SELECT * FROM files WHERE id = ? AND user_id = ?')
        .get(fileId, user.id) as FileRow | undefined;
      if (!fileRow) {
        res.status(404).json({ error: 'File not found.' });
        return;
      }

      const targetPath = resolveSafeUserPath(STORAGE_VAULT_DIR, user.id, fileRow.storage_key);
      if (!fs.existsSync(targetPath)) {
        res.status(404).json({ error: 'Stored file missing on disk.' });
        return;
      }

      const safeDownloadName = fileRow.original_name.replace(/["\r\n]/g, '_');
      res.setHeader('Content-Type', fileRow.mime_type || 'application/octet-stream');
      res.setHeader('Content-Disposition', `attachment; filename="${safeDownloadName}"`);
      res.sendFile(targetPath);
    } catch (error) {
      console.error('Download error:', error);
      res.status(500).json({ error: 'Failed to download file.' });
    }
  });

  // Files: Protected Inline Preview Content (with Range support for Video)
  app.get('/api/files/:id/content', (req, res) => {
    try {
      const fileId = req.params.id;
      const user = resolveFileAccessUser(req, fileId);
      if (!user) {
        res.status(401).json({ error: 'Unauthorized file access.' });
        return;
      }

      const fileRow = db
        .prepare('SELECT * FROM files WHERE id = ? AND user_id = ?')
        .get(fileId, user.id) as FileRow | undefined;
      if (!fileRow) {
        res.status(404).json({ error: 'File not found.' });
        return;
      }

      const targetPath = resolveSafeUserPath(STORAGE_VAULT_DIR, user.id, fileRow.storage_key);
      if (!fs.existsSync(targetPath)) {
        res.status(404).json({ error: 'Stored file missing on disk.' });
        return;
      }

      const ext = getFileExtension(fileRow.original_name);
      if (ext === '.svg') {
        res.setHeader('Content-Security-Policy', 'sandbox');
      }

      const stat = fs.statSync(targetPath);
      const range = req.headers.range;
      const contentType = fileRow.mime_type || 'application/octet-stream';

      if (range) {
        const parts = range.replace(/bytes=/, '').split('-');
        const start = Number.parseInt(parts[0], 10);
        const end = parts[1] ? Number.parseInt(parts[1], 10) : stat.size - 1;
        if (Number.isNaN(start) || start >= stat.size || end >= stat.size) {
          res.status(416).setHeader('Content-Range', `bytes */${stat.size}`).end();
          return;
        }
        const chunkSize = end - start + 1;
        res.writeHead(206, {
          'Content-Range': `bytes ${start}-${end}/${stat.size}`,
          'Accept-Ranges': 'bytes',
          'Content-Length': chunkSize,
          'Content-Type': contentType,
        });
        fs.createReadStream(targetPath, { start, end }).pipe(res);
        return;
      }

      res.setHeader('Content-Type', contentType);
      res.setHeader('Content-Length', stat.size);
      res.setHeader('Accept-Ranges', 'bytes');
      res.setHeader(
        'Content-Disposition',
        `inline; filename="${fileRow.original_name.replace(/["\r\n]/g, '_')}"`,
      );
      fs.createReadStream(targetPath).pipe(res);
    } catch (error) {
      console.error('Content preview error:', error);
      res.status(500).json({ error: 'Failed to stream preview.' });
    }
  });

  // Vite / Static Asset Mounting
  if (process.env.NODE_ENV === 'production') {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`CyberSite server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start CyberSite server:', err);
  process.exit(1);
});

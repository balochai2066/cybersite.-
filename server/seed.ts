import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { DEFAULT_QUOTA_BYTES } from '../src/utils/files.ts';
import { db, STORAGE_VAULT_DIR } from './db.ts';
import { hashPassword } from './security.ts';

function buildValidPdfBuffer(title: string, lines: string[]): Buffer {
  const escapePdfText = (input: string) =>
    input.replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)');

  const textCommands = [
    'BT',
    '/F1 18 Tf',
    '54 740 Td',
    `(${escapePdfText(title)}) Tj`,
    '/F1 11 Tf',
    '0 -28 Td',
    ...lines.flatMap((line) => [`(${escapePdfText(line)}) Tj`, '0 -18 Td']),
    'ET',
  ].join('\n');

  const objects: string[] = [
    '1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n',
    '2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n',
    '3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>\nendobj\n',
    `4 0 obj\n<< /Length ${Buffer.byteLength(textCommands, 'utf8')} >>\nstream\n${textCommands}\nendstream\nendobj\n`,
    '5 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n',
  ];

  let pdf = '%PDF-1.4\n';
  const offsets: number[] = [0];
  for (const obj of objects) {
    offsets.push(Buffer.byteLength(pdf, 'utf8'));
    pdf += obj;
  }

  const xrefStart = Buffer.byteLength(pdf, 'utf8');
  pdf += `xref\n0 ${objects.length + 1}\n`;
  pdf += '0000000000 65535 f \n';
  for (let i = 1; i < offsets.length; i += 1) {
    pdf += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefStart}\n%%EOF\n`;
  return Buffer.from(pdf, 'utf8');
}

function buildMinimalZipBuffer(filename: string, content: string): Buffer {
  const nameBuf = Buffer.from(filename, 'utf8');
  const dataBuf = Buffer.from(content, 'utf8');
  const crc = crc32(dataBuf);

  const localHeader = Buffer.alloc(30 + nameBuf.length);
  localHeader.writeUInt32LE(0x04034b50, 0);
  localHeader.writeUInt16LE(20, 4);
  localHeader.writeUInt16LE(0, 6);
  localHeader.writeUInt16LE(0, 8);
  localHeader.writeUInt16LE(0, 10);
  localHeader.writeUInt16LE(0, 12);
  localHeader.writeUInt32LE(crc, 14);
  localHeader.writeUInt32LE(dataBuf.length, 18);
  localHeader.writeUInt32LE(dataBuf.length, 22);
  localHeader.writeUInt16LE(nameBuf.length, 26);
  localHeader.writeUInt16LE(0, 28);
  nameBuf.copy(localHeader, 30);

  const centralOffset = localHeader.length + dataBuf.length;
  const centralHeader = Buffer.alloc(46 + nameBuf.length);
  centralHeader.writeUInt32LE(0x02014b50, 0);
  centralHeader.writeUInt16LE(20, 4);
  centralHeader.writeUInt16LE(20, 6);
  centralHeader.writeUInt16LE(0, 8);
  centralHeader.writeUInt16LE(0, 10);
  centralHeader.writeUInt16LE(0, 12);
  centralHeader.writeUInt16LE(0, 14);
  centralHeader.writeUInt32LE(crc, 16);
  centralHeader.writeUInt32LE(dataBuf.length, 20);
  centralHeader.writeUInt32LE(dataBuf.length, 24);
  centralHeader.writeUInt16LE(nameBuf.length, 28);
  centralHeader.writeUInt16LE(0, 30);
  centralHeader.writeUInt16LE(0, 32);
  centralHeader.writeUInt16LE(0, 34);
  centralHeader.writeUInt16LE(0, 36);
  centralHeader.writeUInt32LE(0, 38);
  centralHeader.writeUInt32LE(0, 42);
  nameBuf.copy(centralHeader, 46);

  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(0, 4);
  eocd.writeUInt16LE(0, 6);
  eocd.writeUInt16LE(1, 8);
  eocd.writeUInt16LE(1, 10);
  eocd.writeUInt32LE(centralHeader.length, 12);
  eocd.writeUInt32LE(centralOffset, 16);
  eocd.writeUInt16LE(0, 20);

  return Buffer.concat([localHeader, dataBuf, centralHeader, eocd]);
}

function crc32(buf: Buffer): number {
  let crc = 0xffffffff;
  for (let i = 0; i < buf.length; i += 1) {
    crc ^= buf[i];
    for (let j = 0; j < 8; j += 1) {
      crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}

export function seedDemoAccount(): void {
  const demoEmail = 'alex.mercer@cybersite.app';
  const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(demoEmail) as
    | { id: string }
    | undefined;
  if (existing) {
    return;
  }

  const userId = 'demo-alex-mercer';
  const now = new Date().toISOString();
  const passwordHash = hashPassword('CyberVault!2026');
  const avatarPath = '/src/assets/images/avatar_alex_mercer_1797190803062.jpg';

  db.prepare(
    `INSERT INTO users (id, email, full_name, password_hash, avatar_url, storage_quota_bytes, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
  ).run(userId, demoEmail, 'Alex Mercer', passwordHash, avatarPath, DEFAULT_QUOTA_BYTES, now, now);

  const userVaultDir = path.join(STORAGE_VAULT_DIR, userId);
  fs.mkdirSync(userVaultDir, { recursive: true });

  const folderSpecsId = crypto.randomUUID();
  const folderMediaId = crypto.randomUUID();
  const folderArchiveId = crypto.randomUUID();

  const insertFolder = db.prepare(
    `INSERT INTO folders (id, user_id, parent_id, name, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?)`,
  );

  insertFolder.run(folderSpecsId, userId, null, 'Architecture & Specs', now, now);
  insertFolder.run(folderMediaId, userId, null, 'Brand & Media', now, now);
  insertFolder.run(folderArchiveId, userId, null, 'Backups & Archives', now, now);

  const insertFile = db.prepare(
    `INSERT INTO files (id, user_id, folder_id, original_name, storage_key, mime_type, category, size_bytes, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  );

  const writeSeedFile = (
    folderId: string | null,
    originalName: string,
    mimeType: string,
    category: 'documents' | 'pdf' | 'pictures' | 'videos' | 'other',
    buffer: Buffer,
    offsetMinutes: number,
  ) => {
    const ext = path.extname(originalName);
    const storageKey = `${crypto.randomUUID()}${ext}`;
    fs.writeFileSync(path.join(userVaultDir, storageKey), buffer);
    const ts = new Date(Date.now() - offsetMinutes * 60_000).toISOString();
    insertFile.run(
      crypto.randomUUID(),
      userId,
      folderId,
      originalName,
      storageKey,
      mimeType,
      category,
      buffer.length,
      ts,
      ts,
    );
  };

  writeSeedFile(
    folderSpecsId,
    'Zero_Trust_Vault_Notes.md',
    'text/markdown',
    'documents',
    Buffer.from(
      `# CyberSite Personal Digital Storage\n\n## Vault Isolation Policy\n- Every file uploaded to CyberSite is stored in a user-scoped private directory.\n- Download and preview endpoints verify session ownership before streaming bytes.\n- File types and byte limits are validated both in the browser and on the server.\n\n## Retention Checklist\n1. Quarterly security audit scheduled.\n2. Automatic folder sorting enabled.\n3. Verify backup archive checksums monthly.\n`,
      'utf8',
    ),
    15,
  );

  writeSeedFile(
    null,
    'Q4_Storage_Allocation_2026.csv',
    'text/csv',
    'documents',
    Buffer.from(
      `Category,Item Count,Retention Policy,Encryption Tier\nDocuments,14,Standard 5Y,AES-256\nPDF Files,8,Compliance 7Y,AES-256\nPictures,22,Master Archive,AES-256\nVideos,4,Cold + Hot Cache,AES-256\nOther Files,3,Checksums Verified,AES-256\n`,
      'utf8',
    ),
    45,
  );

  writeSeedFile(
    folderSpecsId,
    'CyberSite_Security_Whitepaper.pdf',
    'application/pdf',
    'pdf',
    buildValidPdfBuffer('CyberSite Security & Storage Whitepaper', [
      'Document Classification: Private Personal Vault Reference',
      'Tagline: Your Personal Digital Storage',
      '',
      '1. Private Account Isolation',
      'Every registered account maintains isolated database records and private file storage.',
      'Access tokens are cryptographically signed and checked on every file read or write.',
      '',
      '2. Upload Validation & Path Confinement',
      'Files are checked against size limits, storage quotas, and safe MIME/extension rules.',
      'Server-side path resolution prevents traversal outside the user storage root.',
    ]),
    90,
  );

  const heroAsset = path.resolve(
    process.cwd(),
    'src/assets/images/cybersite_vault_backdrop_1797190800662.jpg',
  );
  if (fs.existsSync(heroAsset)) {
    writeSeedFile(
      folderMediaId,
      'Vault_Architecture_Render.jpg',
      'image/jpeg',
      'pictures',
      fs.readFileSync(heroAsset),
      180,
    );
  }

  const avatarAsset = path.resolve(
    process.cwd(),
    'src/assets/images/avatar_alex_mercer_1797190803062.jpg',
  );
  if (fs.existsSync(avatarAsset)) {
    writeSeedFile(
      folderMediaId,
      'Executive_Profile_Photo.jpg',
      'image/jpeg',
      'pictures',
      fs.readFileSync(avatarAsset),
      260,
    );
  }

  writeSeedFile(
    folderArchiveId,
    'Vault_Recovery_Archive.zip',
    'application/zip',
    'other',
    buildMinimalZipBuffer(
      'recovery-manifest.txt',
      'CyberSite Recovery Manifest\nOwner: alex.mercer@cybersite.app\nStatus: Verified\n',
    ),
    420,
  );
}

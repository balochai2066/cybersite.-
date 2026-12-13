import test from 'node:test';
import assert from 'node:assert/strict';
import {
  classifyFile,
  computeStorageStats,
  DEFAULT_QUOTA_BYTES,
  filterFiles,
  formatBytes,
  getPreviewKind,
  MAX_FILE_SIZE_BYTES,
  sanitizeFilename,
  sortFiles,
  validateUploadCandidate,
} from './files';
import type { FileRecord } from '../types/storage';

test('classifyFile separates documents, pdfs, pictures, videos, and other files', () => {
  assert.equal(classifyFile('quarterly-report.pdf', 'application/pdf'), 'pdf');
  assert.equal(classifyFile('architecture.docx', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'), 'documents');
  assert.equal(classifyFile('notes.md', 'text/markdown'), 'documents');
  assert.equal(classifyFile('sunset.jpg', 'image/jpeg'), 'pictures');
  assert.equal(classifyFile('demo-reel.mp4', 'video/mp4'), 'videos');
  assert.equal(classifyFile('archive.zip', 'application/zip'), 'other');
});

test('validateUploadCandidate enforces size, quota, and blocked extensions', () => {
  const ok = validateUploadCandidate('budget.csv', 'text/csv', 2048, 0, DEFAULT_QUOTA_BYTES);
  assert.equal(ok.valid, true);
  assert.equal(ok.category, 'documents');

  const blocked = validateUploadCandidate('installer.exe', 'application/octet-stream', 1024, 0, DEFAULT_QUOTA_BYTES);
  assert.equal(blocked.valid, false);

  const tooBig = validateUploadCandidate('huge.mp4', 'video/mp4', MAX_FILE_SIZE_BYTES + 1, 0, DEFAULT_QUOTA_BYTES);
  assert.equal(tooBig.valid, false);

  const overQuota = validateUploadCandidate('pic.png', 'image/png', 5000, DEFAULT_QUOTA_BYTES - 1000, DEFAULT_QUOTA_BYTES);
  assert.equal(overQuota.valid, false);
});

test('sanitizeFilename prevents traversal sequences', () => {
  assert.equal(sanitizeFilename('../../etc/passwd'), '.._.._etc_passwd');
  assert.equal(sanitizeFilename('  '), 'untitled-file');
  assert.equal(sanitizeFilename('my report (final).pdf'), 'my report (final).pdf');
});

test('formatBytes formats sizes cleanly', () => {
  assert.equal(formatBytes(0), '0 B');
  assert.equal(formatBytes(512), '512 B');
  assert.equal(formatBytes(1536), '1.50 KB');
  assert.equal(formatBytes(1024 * 1024 * 25), '25.0 MB');
});

test('getPreviewKind identifies supported inline preview types', () => {
  assert.equal(getPreviewKind('spec.pdf', 'application/pdf'), 'pdf');
  assert.equal(getPreviewKind('photo.png', 'image/png'), 'image');
  assert.equal(getPreviewKind('clip.webm', 'video/webm'), 'video');
  assert.equal(getPreviewKind('readme.md', 'text/markdown'), 'text');
  assert.equal(getPreviewKind('backup.zip', 'application/zip'), 'none');
});

test('sortFiles and filterFiles work across date, name, size, category, and query', () => {
  const sample: FileRecord[] = [
    {
      id: '1',
      userId: 'u1',
      folderId: null,
      originalName: 'Zebra.pdf',
      mimeType: 'application/pdf',
      category: 'pdf',
      sizeBytes: 300,
      createdAt: '2026-01-02T10:00:00Z',
      updatedAt: '2026-01-02T10:00:00Z',
    },
    {
      id: '2',
      userId: 'u1',
      folderId: 'f1',
      originalName: 'Alpha.png',
      mimeType: 'image/png',
      category: 'pictures',
      sizeBytes: 100,
      createdAt: '2026-01-03T10:00:00Z',
      updatedAt: '2026-01-03T10:00:00Z',
    },
    {
      id: '3',
      userId: 'u1',
      folderId: null,
      originalName: 'Budget.csv',
      mimeType: 'text/csv',
      category: 'documents',
      sizeBytes: 900,
      createdAt: '2026-01-01T10:00:00Z',
      updatedAt: '2026-01-01T10:00:00Z',
    },
  ];

  assert.deepEqual(
    sortFiles(sample, 'name', 'asc').map((f) => f.originalName),
    ['Alpha.png', 'Budget.csv', 'Zebra.pdf'],
  );
  assert.deepEqual(
    sortFiles(sample, 'size', 'desc').map((f) => f.id),
    ['3', '1', '2'],
  );
  assert.deepEqual(
    sortFiles(sample, 'date', 'desc').map((f) => f.id),
    ['2', '1', '3'],
  );

  assert.equal(filterFiles(sample, { category: 'pdf', ignoreFolderFilter: true }).length, 1);
  assert.equal(filterFiles(sample, { query: 'alp', ignoreFolderFilter: true }).length, 1);
  assert.equal(filterFiles(sample, { folderId: null }).length, 2);

  const stats = computeStorageStats(sample);
  assert.equal(stats.totalFiles, 3);
  assert.equal(stats.totalBytes, 1300);
  assert.equal(stats.byCategory.pdf.count, 1);
  assert.equal(stats.byCategory.pictures.count, 1);
  assert.equal(stats.byCategory.documents.count, 1);
});

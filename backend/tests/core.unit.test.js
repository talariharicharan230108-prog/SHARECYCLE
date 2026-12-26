'use strict';

const fs = require('fs').promises;
const os = require('os');
const path = require('path');
const { Readable, Writable } = require('stream');
const { pipeline } = require('stream/promises');

const {
  validateBorrowRequestTransition,
  validateTransactionTransition,
} = require('../src/constants');
const { escapeCsvCell, CsvTransformStream } = require('../src/utils/csvStream');
const {
  escapeRegex,
  parsePagination,
  parseSort,
  detectImageMimeFromMagicBytes,
  resolveSafeFilePath,
} = require('../src/utils/helpers');
const sqlite = require('../src/database/sqlite');

describe('ShareCycle Lean Core Unit Tests', () => {
  describe('State Machine Transitions', () => {
    test('allows OWNER to approve/reject PENDING borrow request and blocks BORROWER', () => {
      expect(validateBorrowRequestTransition('PENDING', 'APPROVED', ['OWNER']).allowed).toBe(true);
      expect(validateBorrowRequestTransition('PENDING', 'REJECTED', ['OWNER']).allowed).toBe(true);
      const blocked = validateBorrowRequestTransition('PENDING', 'APPROVED', ['BORROWER']);
      expect(blocked.allowed).toBe(false);
      expect(blocked.code).toBe('FORBIDDEN_TRANSITION');
    });

    test('blocks illegal jump APPROVED -> RETURNED', () => {
      const res = validateTransactionTransition('APPROVED', 'RETURNED', ['OWNER']);
      expect(res.allowed).toBe(false);
      expect(res.code).toBe('INVALID_TRANSITION');
    });

    test('allows APPROVED -> BORROWED -> RETURN_REQUESTED -> RETURNED', () => {
      expect(validateTransactionTransition('APPROVED', 'BORROWED', ['OWNER']).allowed).toBe(true);
      expect(validateTransactionTransition('BORROWED', 'RETURN_REQUESTED', ['BORROWER']).allowed).toBe(true);
      expect(validateTransactionTransition('RETURN_REQUESTED', 'RETURNED', ['OWNER']).allowed).toBe(true);
    });
  });

  describe('CSV Transform Stream & Formula Injection Neutralization', () => {
    test('neutralizes spreadsheet formula prefixes and quotes commas/quotes', () => {
      expect(escapeCsvCell('=CMD|calc')).toBe("'=CMD|calc");
      expect(escapeCsvCell('+1+2')).toBe("'+1+2");
      expect(escapeCsvCell('hello, world')).toBe('"hello, world"');
      expect(escapeCsvCell('say "hi"')).toBe('"say ""hi"""');
    });

    test('streams MongoDB-like objects into RFC-4180 CSV', async () => {
      const rows = [
        { title: 'Casio Calculator', status: 'RETURNED' },
        { title: '=EVIL()', status: 'BORROWED' },
      ];
      const transform = new CsvTransformStream([
        { label: 'Title', key: 'title' },
        { label: 'Status', key: 'status' },
      ]);
      const chunks = [];
      const sink = new Writable({
        write(chunk, _enc, cb) {
          chunks.push(chunk.toString('utf8'));
          cb();
        },
      });
      await pipeline(Readable.from(rows), transform, sink);
      const output = chunks.join('');
      expect(output).toContain('Title,Status\r\n');
      expect(output).toContain('Casio Calculator,RETURNED\r\n');
      expect(output).toContain("'=EVIL(),BORROWED\r\n");
    });
  });

  describe('Security Utilities', () => {
    test('escapes regex metacharacters and enforces sort allowlist', () => {
      expect(escapeRegex('a.*+?^${}()|[]\\b')).toBe('a\\.\\*\\+\\?\\^\\$\\{\\}\\(\\)\\|\\[\\]\\\\b');
      expect(parsePagination({ page: '-2', limit: '999' })).toEqual({ page: 1, limit: 100, skip: 0 });
      expect(parseSort('__proto__', { newest: { createdAt: -1 } }, { createdAt: -1 })).toEqual({
        createdAt: -1,
      });
    });

    test('blocks directory traversal filenames', () => {
      const baseDir = path.join(os.tmpdir(), 'sc-safe');
      expect(resolveSafeFilePath(baseDir, '../../.env')).toBeNull();
      expect(resolveSafeFilePath(baseDir, '.hidden')).toBeNull();
      expect(resolveSafeFilePath(baseDir, 'item-1.png')).toBe(path.join(baseDir, 'item-1.png'));
    });

    test('detects valid PNG magic bytes and rejects spoofed files', async () => {
      const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'sc-magic-'));
      const pngFile = path.join(tmpDir, 'real.png');
      const fakeFile = path.join(tmpDir, 'fake.png');
      try {
        await fs.writeFile(pngFile, Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13]));
        await fs.writeFile(fakeFile, Buffer.from('NOT AN IMAGE'));
        expect(await detectImageMimeFromMagicBytes(pngFile)).toBe('image/png');
        expect(await detectImageMimeFromMagicBytes(fakeFile)).toBeNull();
      } finally {
        await fs.rm(tmpDir, { recursive: true, force: true });
      }
    });
  });

  describe('SQLite Foreign Keys & Parameterized Queries', () => {
    beforeAll(async () => {
      await sqlite.connectSqlite(':memory:');
    });
    afterAll(async () => {
      await sqlite.disconnectSqlite();
    });

    test('enforces FK constraint and neutralizes SQL injection attempt', async () => {
      const rows = await sqlite.all('SELECT code FROM institutions;');
      expect(rows.length).toBeGreaterThanOrEqual(1);

      await expect(
        sqlite.run('INSERT INTO departments (institution_id, code, name) VALUES (?, ?, ?);', [
          999999,
          'FAKE',
          'Invalid FK Dept',
        ])
      ).rejects.toThrow();

      const sqli = await sqlite.all('SELECT * FROM institutions WHERE code = ?;', [
        "DEMO_ENG' OR '1'='1",
      ]);
      expect(sqli).toHaveLength(0);
    });
  });
});

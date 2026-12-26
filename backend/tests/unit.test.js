'use strict';

const fs = require('fs').promises;
const os = require('os');
const path = require('path');
const { Readable, Writable } = require('stream');
const { pipeline } = require('stream/promises');

const {
  validateBorrowRequestTransition,
  validateTransactionTransition,
} = require('../src/constants/transitions');
const { computeTrustScore } = require('../src/services/trustService');
const { escapeCsvCell, CsvTransformStream } = require('../src/utils/csvStream');
const { escapeRegex, parsePagination, parseSort } = require('../src/utils/queryUtils');
const {
  detectImageMimeFromMagicBytes,
  resolveSafeFilePath,
} = require('../src/utils/fileUtils');
const sqlite = require('../src/database/sqlite');

describe('ShareCycle Unit Tests', () => {
  describe('State Machine Transitions', () => {
    test('allows OWNER to approve or reject a PENDING borrow request', () => {
      expect(validateBorrowRequestTransition('PENDING', 'APPROVED', ['OWNER']).allowed).toBe(true);
      expect(validateBorrowRequestTransition('PENDING', 'REJECTED', ['OWNER']).allowed).toBe(true);
    });

    test('blocks BORROWER from approving their own request', () => {
      const res = validateBorrowRequestTransition('PENDING', 'APPROVED', ['BORROWER']);
      expect(res.allowed).toBe(false);
      expect(res.code).toBe('FORBIDDEN_TRANSITION');
    });

    test('blocks invalid jump from APPROVED directly to RETURNED', () => {
      const res = validateTransactionTransition('APPROVED', 'RETURNED', ['OWNER']);
      expect(res.allowed).toBe(false);
      expect(res.code).toBe('INVALID_TRANSITION');
    });

    test('allows controlled lifecycle APPROVED -> BORROWED -> RETURN_REQUESTED -> RETURNED', () => {
      expect(validateTransactionTransition('APPROVED', 'BORROWED', ['OWNER']).allowed).toBe(true);
      expect(validateTransactionTransition('BORROWED', 'RETURN_REQUESTED', ['BORROWER']).allowed).toBe(true);
      expect(validateTransactionTransition('RETURN_REQUESTED', 'RETURNED', ['OWNER']).allowed).toBe(true);
    });

    test('allows SYSTEM to transition BORROWED -> OVERDUE but blocks BORROWER', () => {
      expect(validateTransactionTransition('BORROWED', 'OVERDUE', ['SYSTEM']).allowed).toBe(true);
      expect(validateTransactionTransition('BORROWED', 'OVERDUE', ['BORROWER']).allowed).toBe(false);
    });
  });

  describe('Trust Score Engine', () => {
    test('returns base score of 50 for brand new student', () => {
      expect(computeTrustScore({})).toBe(50);
    });

    test('increases score for completed and on-time returns plus positive reviews', () => {
      const score = computeTrustScore({
        completedReturns: 5,
        onTimeReturns: 5,
        overdueCount: 0,
        verifiedDisputesAgainst: 0,
        averageRating: 5,
        reviewCount: 5,
      });
      expect(score).toBe(95);
    });

    test('penalizes overdue returns and upheld disputes and clamps at 0', () => {
      const score = computeTrustScore({
        completedReturns: 0,
        onTimeReturns: 0,
        overdueCount: 5,
        verifiedDisputesAgainst: 4,
        averageRating: 1,
        reviewCount: 5,
      });
      expect(score).toBe(0);
    });

    test('never exceeds 100 even with high counts', () => {
      const score = computeTrustScore({
        completedReturns: 100,
        onTimeReturns: 100,
        averageRating: 5,
        reviewCount: 50,
      });
      expect(score).toBe(100);
    });
  });

  describe('CSV Stream & Formula Injection Neutralization', () => {
    test('neutralizes dangerous spreadsheet formulas and quotes commas', () => {
      expect(escapeCsvCell('=CMD|calc')).toBe("'=CMD|calc");
      expect(escapeCsvCell('+1+2')).toBe("'+1+2");
      expect(escapeCsvCell('hello, world')).toBe('"hello, world"');
      expect(escapeCsvCell('say "hi"')).toBe('"say ""hi"""');
    });

    test('streams objects into RFC-4180 CSV via Transform stream', async () => {
      const rows = [
        { title: 'Casio Calculator', status: 'RETURNED' },
        { title: '=MALICIOUS()', status: 'BORROWED' },
      ];
      const transform = new CsvTransformStream([
        { label: 'Title', key: 'title' },
        { label: 'Status', key: 'status' },
      ]);
      const chunks = [];
      const sink = new Writable({
        write(chunk, _encoding, callback) {
          chunks.push(chunk.toString('utf8'));
          callback();
        },
      });
      await pipeline(Readable.from(rows), transform, sink);
      const output = chunks.join('');
      expect(output).toContain('Title,Status\r\n');
      expect(output).toContain('Casio Calculator,RETURNED\r\n');
      expect(output).toContain("'=MALICIOUS(),BORROWED\r\n");
    });
  });

  describe('Query & File Security Utilities', () => {
    test('escapes regex metacharacters to prevent ReDoS', () => {
      expect(escapeRegex('a.*+?^${}()|[]\\b')).toBe('a\\.\\*\\+\\?\\^\\$\\{\\}\\(\\)\\|\\[\\]\\\\b');
    });

    test('clamps pagination and allows only whitelisted sort fields', () => {
      expect(parsePagination({ page: '-5', limit: '999' })).toEqual({ page: 1, limit: 100, skip: 0 });
      expect(parseSort('evil_field', { newest: { createdAt: -1 } }, { createdAt: -1 })).toEqual({
        createdAt: -1,
      });
    });

    test('blocks directory traversal filenames', () => {
      const baseDir = path.join(os.tmpdir(), 'sharecycle-safe');
      expect(resolveSafeFilePath(baseDir, '../../.env')).toBeNull();
      expect(resolveSafeFilePath(baseDir, '.hidden')).toBeNull();
      expect(resolveSafeFilePath(baseDir, 'item-123.png')).toBe(path.join(baseDir, 'item-123.png'));
    });

    test('detects real PNG magic bytes and rejects spoofed text files', async () => {
      const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'sc-magic-'));
      const pngFile = path.join(tmpDir, 'real.png');
      const fakeFile = path.join(tmpDir, 'fake.png');
      try {
        await fs.writeFile(pngFile, Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d]));
        await fs.writeFile(fakeFile, Buffer.from('NOT A REAL IMAGE SCRIPT'));
        expect(await detectImageMimeFromMagicBytes(pngFile)).toBe('image/png');
        expect(await detectImageMimeFromMagicBytes(fakeFile)).toBeNull();
      } finally {
        await fs.rm(tmpDir, { recursive: true, force: true });
      }
    });
  });

  describe('SQLite Relational Constraints & Parameterized CRUD', () => {
    beforeAll(async () => {
      await sqlite.connectSqlite(':memory:');
    });

    afterAll(async () => {
      await sqlite.disconnectSqlite();
    });

    test('seeds institutions and enforces foreign key integrity', async () => {
      const rows = await sqlite.all('SELECT code, email_domain FROM institutions;');
      expect(rows.length).toBeGreaterThanOrEqual(1);

      await expect(
        sqlite.run(
          'INSERT INTO departments (institution_id, code, name) VALUES (?, ?, ?);',
          [999999, 'FAKE', 'Invalid Foreign Key Dept']
        )
      ).rejects.toThrow();
    });

    test('parameterized query safely ignores SQL injection string', async () => {
      const injected = "DEMO_ENG' OR '1'='1";
      const result = await sqlite.all('SELECT * FROM institutions WHERE code = ?;', [injected]);
      expect(result).toHaveLength(0);
    });
  });
});

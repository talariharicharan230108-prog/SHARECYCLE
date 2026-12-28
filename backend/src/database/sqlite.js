'use strict';

const fs = require('fs');
const path = require('path');
const sqlite3 = require('sqlite3').verbose();
const config = require('../config/env');
const logger = require('../config/logger');

let db = null;

/**
 * Promisified wrappers around sqlite3 so all relational database operations
 * use clean async/await with strictly parameterized `?` queries.
 */
function run(sql, params = []) {
  return new Promise((resolve, reject) => {
    if (!db) return reject(new Error('SQLite database is not initialized'));
    db.run(sql, params, function onComplete(err) {
      if (err) return reject(err);
      resolve({ lastID: this.lastID, changes: this.changes });
    });
  });
}

function get(sql, params = []) {
  return new Promise((resolve, reject) => {
    if (!db) return reject(new Error('SQLite database is not initialized'));
    db.get(sql, params, (err, row) => {
      if (err) return reject(err);
      resolve(row || null);
    });
  });
}

function all(sql, params = []) {
  return new Promise((resolve, reject) => {
    if (!db) return reject(new Error('SQLite database is not initialized'));
    db.all(sql, params, (err, rows) => {
      if (err) return reject(err);
      resolve(rows || []);
    });
  });
}

async function initializeSchema() {
  // Enforce relational foreign keys on every connection
  await run('PRAGMA foreign_keys = ON;');
  await run('PRAGMA journal_mode = WAL;');

  await run(`
    CREATE TABLE IF NOT EXISTS institutions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      code TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      email_domain TEXT NOT NULL UNIQUE,
      city TEXT NOT NULL,
      state TEXT NOT NULL,
      is_verified INTEGER NOT NULL DEFAULT 1 CHECK (is_verified IN (0, 1)),
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
  `);

  await run(`
    CREATE TABLE IF NOT EXISTS departments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      institution_id INTEGER NOT NULL,
      code TEXT NOT NULL,
      name TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE (institution_id, code),
      FOREIGN KEY (institution_id) REFERENCES institutions(id) ON DELETE CASCADE
    );
  `);

  await run(`
    CREATE TABLE IF NOT EXISTS student_verifications (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      institution_id INTEGER NOT NULL,
      department_id INTEGER,
      student_roll_number TEXT NOT NULL,
      institutional_email TEXT NOT NULL UNIQUE,
      verification_status TEXT NOT NULL DEFAULT 'PENDING'
        CHECK (verification_status IN ('VERIFIED', 'PENDING', 'REVOKED')),
      verified_at TEXT,
      notes TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE (institution_id, student_roll_number),
      FOREIGN KEY (institution_id) REFERENCES institutions(id) ON DELETE CASCADE,
      FOREIGN KEY (department_id) REFERENCES departments(id) ON DELETE SET NULL
    );
  `);

  await run(`
    CREATE INDEX IF NOT EXISTS idx_departments_institution
    ON departments (institution_id);
  `);

  await run(`
    CREATE INDEX IF NOT EXISTS idx_verifications_email
    ON student_verifications (institutional_email);
  `);

  await run(`
    CREATE INDEX IF NOT EXISTS idx_verifications_inst_roll
    ON student_verifications (institution_id, student_roll_number);
  `);
}

async function seedDefaultInstitutionsIfEmpty() {
  // Remove legacy demo institutions if present (cascades their demo departments/verifications)
  await run(`DELETE FROM institutions WHERE code IN ('DEMO_ENG', 'NIT_DEMO');`);

  const defaults = [
    {
      code: 'AURORA',
      name: 'AURORA DEEMED TO BE UNIVERSITY',
      email_domain: 'aurora.edu.in',
      city: 'Hyderabad',
      state: 'Telangana',
      departments: [
        ['AIML', 'Artificial Intelligence & Machine Learning'],
        ['CSE', 'Computer Science & Engineering'],
        ['ECE', 'Electronics & Communication Engineering'],
        ['DS', 'Data Science'],
        ['IT', 'Information Technology'],
      ],
      verifications: [
        ['AIML2024001', 'ananya.aiml@aurora.edu.in', 'VERIFIED'],
        ['ADMIN001', 'admin@aurora.edu.in', 'VERIFIED'],
      ],
    },
    {
      code: 'NIAT',
      name: 'NXTWAVE INSTITUTE OF ADVANCED TECHNOLOGY',
      email_domain: 'niat.ac.in',
      city: 'Hyderabad',
      state: 'Telangana',
      departments: [
        ['AIML', 'Artificial Intelligence & Machine Learning'],
        ['CSE', 'Computer Science & Engineering'],
        ['DS', 'Data Science'],
        ['CYBER', 'Cyber Security'],
      ],
      verifications: [
        ['CSE2024001', 'student@niat.ac.in', 'VERIFIED'],
      ],
    },
  ];

  for (const inst of defaults) {
    await run(
      `INSERT OR IGNORE INTO institutions (code, name, email_domain, city, state, is_verified)
       VALUES (?, ?, ?, ?, ?, 1);`,
      [inst.code, inst.name, inst.email_domain, inst.city, inst.state]
    );
    const instRow = await get('SELECT id FROM institutions WHERE code = ?;', [inst.code]);
    if (!instRow) continue;
    const institutionId = instRow.id;

    const deptIdByCode = {};
    for (const [deptCode, deptName] of inst.departments) {
      await run(
        `INSERT OR IGNORE INTO departments (institution_id, code, name)
         VALUES (?, ?, ?);`,
        [institutionId, deptCode, deptName]
      );
      const deptRow = await get(
        'SELECT id FROM departments WHERE institution_id = ? AND code = ?;',
        [institutionId, deptCode]
      );
      if (deptRow) deptIdByCode[deptCode] = deptRow.id;
    }

    for (const [rollNo, email, status] of inst.verifications) {
      const deptMatch = rollNo.match(/^[A-Z]+/);
      const deptId = deptMatch && deptIdByCode[deptMatch[0]] ? deptIdByCode[deptMatch[0]] : null;
      await run(
        `INSERT OR IGNORE INTO student_verifications
         (institution_id, department_id, student_roll_number, institutional_email, verification_status, verified_at, notes)
         VALUES (?, ?, ?, ?, ?, datetime('now'), ?);`,
        [institutionId, deptId, rollNo, email, status, 'Pre-seeded verified campus record']
      );
    }
  }

  logger.info('Seeded default SQLite institutions (AURORA & NIAT), departments, and verification records.');
}

async function connectSqlite(dbPath = config.sqliteDbPath) {
  if (dbPath !== ':memory:') {
    fs.mkdirSync(path.dirname(dbPath), { recursive: true });
  }

  await new Promise((resolve, reject) => {
    db = new sqlite3.Database(dbPath, (err) => {
      if (err) return reject(err);
      resolve();
    });
  });

  await initializeSchema();
  await seedDefaultInstitutionsIfEmpty();

  logger.info('SQLite relational DB connected', { dbPath });
  return db;
}

async function disconnectSqlite() {
  if (!db) return;
  const activeDb = db;
  db = null;
  await new Promise((resolve, reject) => {
    activeDb.close((err) => {
      if (err) return reject(err);
      resolve();
    });
  });
  logger.info('SQLite database closed cleanly');
}

function getSqliteHealth() {
  return { status: db ? 'connected' : 'disconnected' };
}

module.exports = {
  connectSqlite,
  disconnectSqlite,
  getSqliteHealth,
  run,
  get,
  all,
};

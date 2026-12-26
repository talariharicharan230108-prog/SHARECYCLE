'use strict';

const sqlite = require('../database/sqlite');
const { ApiError } = require('../utils/helpers');
const { logAudit } = require('./auditService');
const { AUDIT_ACTIONS } = require('../constants');

/**
 * Relational Institution & Verification Service backed by SQLite.
 * ALL queries use strictly parameterized `?` placeholders to prevent SQL injection.
 */

async function listInstitutions({ verifiedOnly = true } = {}) {
  const sql = verifiedOnly
    ? `SELECT id, code, name, email_domain, city, state, is_verified, created_at, updated_at
       FROM institutions WHERE is_verified = 1 ORDER BY name ASC;`
    : `SELECT id, code, name, email_domain, city, state, is_verified, created_at, updated_at
       FROM institutions ORDER BY name ASC;`;

  const institutions = await sqlite.all(sql);
  const departments = await sqlite.all(
    `SELECT id, institution_id, code, name FROM departments ORDER BY code ASC;`
  );

  const deptMap = new Map();
  for (const dept of departments) {
    if (!deptMap.has(dept.institution_id)) deptMap.set(dept.institution_id, []);
    deptMap.get(dept.institution_id).push(dept);
  }

  return institutions.map((inst) => ({
    ...inst,
    is_verified: Boolean(inst.is_verified),
    departments: deptMap.get(inst.id) || [],
  }));
}

async function getInstitutionById(id) {
  const inst = await sqlite.get(
    `SELECT id, code, name, email_domain, city, state, is_verified, created_at, updated_at
     FROM institutions WHERE id = ?;`,
    [id]
  );
  if (!inst) throw ApiError.notFound('Institution not found');

  const departments = await sqlite.all(
    `SELECT id, institution_id, code, name, created_at
     FROM departments WHERE institution_id = ? ORDER BY code ASC;`,
    [id]
  );
  return { ...inst, is_verified: Boolean(inst.is_verified), departments };
}

async function createInstitution(payload, req = null) {
  const { code, name, emailDomain, city, state, isVerified = true } = payload;
  const result = await sqlite.run(
    `INSERT INTO institutions (code, name, email_domain, city, state, is_verified)
     VALUES (?, ?, ?, ?, ?, ?);`,
    [code.toUpperCase(), name, emailDomain.toLowerCase(), city, state, isVerified ? 1 : 0]
  );
  const created = await getInstitutionById(result.lastID);
  await logAudit({
    action: AUDIT_ACTIONS.INSTITUTION_CREATED,
    resourceType: 'INSTITUTION',
    resourceId: String(created.id),
    metadata: { code: created.code },
    req,
  });
  return created;
}

async function updateInstitution(id, payload, req = null) {
  const existing = await sqlite.get('SELECT * FROM institutions WHERE id = ?;', [id]);
  if (!existing) throw ApiError.notFound('Institution not found');

  await sqlite.run(
    `UPDATE institutions
     SET name = ?, email_domain = ?, city = ?, state = ?, is_verified = ?, updated_at = datetime('now')
     WHERE id = ?;`,
    [
      payload.name ?? existing.name,
      (payload.emailDomain ?? existing.email_domain).toLowerCase(),
      payload.city ?? existing.city,
      payload.state ?? existing.state,
      payload.isVerified === undefined ? existing.is_verified : payload.isVerified ? 1 : 0,
      id,
    ]
  );

  const updated = await getInstitutionById(id);
  await logAudit({
    action: AUDIT_ACTIONS.INSTITUTION_UPDATED,
    resourceType: 'INSTITUTION',
    resourceId: String(id),
    metadata: { code: updated.code, isVerified: updated.is_verified },
    req,
  });
  return updated;
}

async function deleteInstitution(id, req = null) {
  const existing = await sqlite.get('SELECT id, code FROM institutions WHERE id = ?;', [id]);
  if (!existing) throw ApiError.notFound('Institution not found');

  await sqlite.run('DELETE FROM institutions WHERE id = ?;', [id]);
  await logAudit({
    action: AUDIT_ACTIONS.INSTITUTION_DELETED,
    resourceType: 'INSTITUTION',
    resourceId: String(id),
    metadata: { code: existing.code },
    req,
  });
  return { deletedId: id };
}

async function addDepartment(institutionId, { code, name }, req = null) {
  const inst = await sqlite.get('SELECT id, code FROM institutions WHERE id = ?;', [institutionId]);
  if (!inst) throw ApiError.notFound('Institution not found');

  const result = await sqlite.run(
    `INSERT INTO departments (institution_id, code, name) VALUES (?, ?, ?);`,
    [institutionId, code.toUpperCase(), name]
  );
  const created = await sqlite.get(
    'SELECT id, institution_id, code, name, created_at FROM departments WHERE id = ?;',
    [result.lastID]
  );
  await logAudit({
    action: AUDIT_ACTIONS.DEPARTMENT_CREATED,
    resourceType: 'DEPARTMENT',
    resourceId: String(created.id),
    metadata: { institutionCode: inst.code, departmentCode: created.code },
    req,
  });
  return created;
}

async function listVerifications({ institutionId, status } = {}) {
  const conditions = [];
  const params = [];
  if (institutionId) {
    conditions.push('sv.institution_id = ?');
    params.push(institutionId);
  }
  if (status) {
    conditions.push('sv.verification_status = ?');
    params.push(status);
  }
  const whereClause = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
  return sqlite.all(
    `SELECT sv.id, sv.student_roll_number, sv.institutional_email, sv.verification_status,
            sv.verified_at, sv.notes, sv.created_at, sv.updated_at,
            i.code AS institution_code, i.name AS institution_name,
            d.code AS department_code, d.name AS department_name
     FROM student_verifications sv
     INNER JOIN institutions i ON i.id = sv.institution_id
     LEFT JOIN departments d ON d.id = sv.department_id
     ${whereClause}
     ORDER BY sv.created_at DESC;`,
    params
  );
}

async function createVerification(payload, req = null) {
  const {
    institutionId,
    departmentId = null,
    studentRollNumber,
    institutionalEmail,
    verificationStatus = 'VERIFIED',
    notes = '',
  } = payload;

  const inst = await sqlite.get('SELECT id, code FROM institutions WHERE id = ?;', [institutionId]);
  if (!inst) throw ApiError.notFound('Institution not found');

  if (departmentId !== null) {
    const dept = await sqlite.get(
      'SELECT id FROM departments WHERE id = ? AND institution_id = ?;',
      [departmentId, institutionId]
    );
    if (!dept) throw ApiError.badRequest('Department does not belong to the specified institution');
  }

  const verifiedAtSql = verificationStatus === 'VERIFIED' ? "datetime('now')" : 'NULL';
  const result = await sqlite.run(
    `INSERT INTO student_verifications
     (institution_id, department_id, student_roll_number, institutional_email, verification_status, verified_at, notes)
     VALUES (?, ?, ?, ?, ?, ${verifiedAtSql}, ?);`,
    [institutionId, departmentId, studentRollNumber.toUpperCase(), institutionalEmail.toLowerCase(), verificationStatus, notes]
  );

  const created = await sqlite.get('SELECT * FROM student_verifications WHERE id = ?;', [result.lastID]);
  await logAudit({
    action: AUDIT_ACTIONS.VERIFICATION_CREATED,
    resourceType: 'STUDENT_VERIFICATION',
    resourceId: String(created.id),
    metadata: { institutionCode: inst.code, status: verificationStatus },
    req,
  });
  return created;
}

async function updateVerificationStatus(id, { verificationStatus, notes }, req = null) {
  const existing = await sqlite.get('SELECT * FROM student_verifications WHERE id = ?;', [id]);
  if (!existing) throw ApiError.notFound('Verification record not found');

  const verifiedAtSql = verificationStatus === 'VERIFIED' ? "datetime('now')" : 'NULL';
  await sqlite.run(
    `UPDATE student_verifications
     SET verification_status = ?, notes = ?, verified_at = ${verifiedAtSql}, updated_at = datetime('now')
     WHERE id = ?;`,
    [verificationStatus, notes ?? existing.notes, id]
  );

  const updated = await sqlite.get('SELECT * FROM student_verifications WHERE id = ?;', [id]);
  await logAudit({
    action: AUDIT_ACTIONS.VERIFICATION_UPDATED,
    resourceType: 'STUDENT_VERIFICATION',
    resourceId: String(id),
    metadata: { verificationStatus },
    req,
  });
  return updated;
}

async function verifyStudentAgainstRegistry({ email, institutionCode, departmentCode, studentRollNumber }) {
  const normalizedEmail = String(email || '').toLowerCase();
  const domain = normalizedEmail.includes('@') ? normalizedEmail.split('@')[1] : '';

  const record = await sqlite.get(
    `SELECT sv.verification_status, sv.student_roll_number,
            i.code AS institution_code, i.email_domain, i.is_verified AS inst_verified,
            d.code AS department_code
     FROM student_verifications sv
     INNER JOIN institutions i ON i.id = sv.institution_id
     LEFT JOIN departments d ON d.id = sv.department_id
     WHERE sv.institutional_email = ?;`,
    [normalizedEmail]
  );

  if (record) {
    return {
      isInstitutionVerified: record.verification_status === 'VERIFIED' && Boolean(record.inst_verified),
      institutionCode: record.institution_code || institutionCode || null,
      departmentCode: record.department_code || departmentCode || null,
      studentRollNumber: record.student_roll_number || studentRollNumber || null,
      verificationSource: 'REGISTRY_RECORD',
    };
  }

  let institution = null;
  if (institutionCode) {
    institution = await sqlite.get(
      'SELECT id, code, email_domain, is_verified FROM institutions WHERE code = ?;',
      [institutionCode.toUpperCase()]
    );
  } else if (domain) {
    institution = await sqlite.get(
      'SELECT id, code, email_domain, is_verified FROM institutions WHERE email_domain = ?;',
      [domain]
    );
  }

  let validatedDeptCode = departmentCode ? departmentCode.toUpperCase() : null;
  if (institution && validatedDeptCode) {
    const dept = await sqlite.get(
      'SELECT code FROM departments WHERE institution_id = ? AND code = ?;',
      [institution.id, validatedDeptCode]
    );
    if (!dept) validatedDeptCode = null;
  }

  return {
    isInstitutionVerified: Boolean(
      institution && institution.is_verified && domain === institution.email_domain
    ),
    institutionCode: institution ? institution.code : institutionCode ? institutionCode.toUpperCase() : null,
    departmentCode: validatedDeptCode,
    studentRollNumber: studentRollNumber ? studentRollNumber.toUpperCase() : null,
    verificationSource: institution ? 'EMAIL_DOMAIN_MATCH' : 'UNVERIFIED',
  };
}

module.exports = {
  listInstitutions,
  getInstitutionById,
  createInstitution,
  updateInstitution,
  deleteInstitution,
  addDepartment,
  listVerifications,
  createVerification,
  updateVerificationStatus,
  verifyStudentAgainstRegistry,
};

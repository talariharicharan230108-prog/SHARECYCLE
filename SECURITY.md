# ShareCycle Security Architecture

## 1. Authentication & Session Security
- **Password Hashing:** `bcryptjs` with configurable cost factor (`BCRYPT_SALT_ROUNDS`, default `12`). Plain-text passwords are never stored or returned (`select: false` + `toJSON` transform).
- **Strong Password Policy:** Enforced server-side (8–72 chars, uppercase, lowercase, digit, special character).
- **Scoped JWTs:** Signed with HS256 using explicit `issuer`, `audience`, and `expiresIn` claims.
- **Immediate Token Revocation:** Each `User` stores an integer `tokenVersion` (`select: false`). Logging out, suspending, or deactivating an account atomically increments `tokenVersion`, immediately invalidating all previously issued tokens without needing external Redis infrastructure.
- **Never Trust Client Roles or Reputation:** Registration and profile update validators explicitly reject `role`, `trustScore`, `trustBreakdown`, `accountStatus`, and `isInstitutionVerified`. `role` is also marked `immutable: true` at the Mongoose schema level.

## 2. Authorization (RBAC + Ownership)
- **Role-Based Access Control:** `authorizeRoles('ADMIN')` protects all active `/api/admin/*`
  routes and SQLite write endpoints. Dispute resolution authorization is source/planned only;
  `/api/disputes/:id/resolve` is not mounted by the current active router.
- **Resource Ownership:** Only the item owner (or admin) can edit/delete an item; only the owner can approve/reject requests; only the borrower can cancel pending requests; only participants can view a transaction or submit a review.
- **State-Machine Authorization:** Every status transition checks both validity **and** permitted actor context (`OWNER`, `BORROWER`, `ADMIN`, `SYSTEM`).

## 3. Injection & Input Security
- **NoSQL Injection Prevention:** `middleware/sanitize.js` recursively strips keys starting with `$` or containing `.`, blocks `__proto__`/`constructor`/`prototype`, and strips null bytes `\0` from `req.body`, `req.query`, and `req.params`.
- **SQL Injection Prevention:** Every SQLite query uses parameterized `?` placeholders—zero string interpolation.
- **ReDoS Protection:** Search strings pass through `escapeRegex()` before constructing MongoDB `RegExp` queries.
- **CSV Formula Injection Protection:** `utils/csvStream.js` prefixes cells beginning with `=`, `+`, `-`, `@`, `\t`, or `\r` with `'`.
- **Request Validation:** `express-validator` enforces types, lengths, ISO dates, numeric bounds, ObjectIds, and enum allowlists on every route.

## 4. File Upload & Download Security
- **Extension & MIME Whitelist:** Only `.jpg`, `.jpeg`, `.png`, `.webp`.
- **Safe Filenames:** Randomized UUID filenames prevent collisions and overwrite attacks.
- **Size & Count Limits:** Configurable max size (default 5 MB), max 5 item images, max 4 dispute images.
- **Magic-Byte Content Verification:** `uploadGuard.js` reads the first 12 bytes of every uploaded file using `fs.promises.open` to confirm real JPEG/PNG/WebP signatures. Spoofed files are immediately unlinked and rejected with `400`.
- **Path Traversal Prevention:** `resolveSafeFilePath()` guarantees requested filenames resolve strictly inside the configured upload directory.
- **Private Dispute Evidence Access:** Source/planned dispute evidence is intended to be served
  through `GET /api/files/disputes/:filename` with JWT plus reporter/respondent/admin
  verification. That dispute evidence flow is not an active mounted API in the current router.

## 5. HTTP, Operational & Logging Security
- **Security Headers:** `helmet` enabled (X-Powered-By disabled, `X-Content-Type-Options: nosniff`).
- **CORS:** Strict origin allowlist via `CORS_ORIGINS`.
- **Rate Limiting:** Global API limiter, strict auth limiter (login/register), and upload limiter.
- **Body Limits:** `1mb` cap on JSON and URL-encoded payloads.
- **Centralized Error Handling:** Hides raw stack traces and database internals when `NODE_ENV=production`.
- **Secret Redaction:** `logger.redactSensitive()` recursively replaces passwords, tokens, secrets, cookies, and authorization headers before writing logs or `AuditLogs`.
- **Safe Environment Config:** `.env` is gitignored; `.env.example` provides documented placeholders.

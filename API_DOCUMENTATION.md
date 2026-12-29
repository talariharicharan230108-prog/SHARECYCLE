# ShareCycle API Documentation

Base URL: `http://localhost:5000/api`  
Authentication: `Authorization: Bearer <JWT>`

## Active Route Status

`backend/src/routes/index.js` mounts all **11 routers** (`/auth`, `/users`, `/institutions`, `/items`, `/borrow-requests`, `/transactions`, `/reviews`, `/disputes`, `/notifications`, `/files`, `/admin`) plus `/health`, alongside the root `GET /` route in `backend/src/app.js` — **54 total HTTP endpoints (1 root + 53 under `/api`)**. Express also serves a zero-build static demo UI at `/app` (`backend/public/`).

`backend/src/models/index.js` exports all **8 Mongoose models**: `User`, `Item`, `BorrowRequest`, `Transaction`, `Review`, `Dispute`, `Notification`, and `AuditLog`. SQLite stores the 3 normalized relational tables: `institutions`, `departments`, and `student_verifications`.

## Response Envelope

**Success:**
```json
{
  "success": true,
  "message": "Items retrieved successfully",
  "data": { "items": [] },
  "meta": { "total": 12, "page": 1, "limit": 12, "totalPages": 1, "hasNextPage": false, "hasPrevPage": false }
}
```

**Error:**
```json
{
  "success": false,
  "code": "VALIDATION_ERROR",
  "message": "Validation failed",
  "details": [{ "field": "email", "message": "Please enter a valid email address" }],
  "requestId": "uuid"
}
```

---

## 0. Root & Health (2 endpoints)
| Method | Full Route | Auth | Description |
| --- | --- | --- | --- |
| `GET` | `/` | Public | Returns API metadata (`name`, `tagline`, `version`, `apiBase`, `health`, `demoUi`). |
| `GET` | `/api/health` | Public | Reports MongoDB connection + transaction topology and SQLite status (`200` healthy / `503` degraded). |

*(Static UI: `GET /app` serves `backend/public/` directly from Express.)*

---

## 1. Authentication (`/api/auth` — 4 endpoints)
| Method | Endpoint | Auth | Description |
| --- | --- | --- | --- |
| `POST` | `/auth/register` | Public (`authLimiter`) | Register a `STUDENT` account (blocks client-supplied `role`/`accountStatus`); verifies against SQLite registry. Returns JWT + user + `verificationSource`. |
| `POST` | `/auth/login` | Public (`authLimiter`) | Authenticate active account and return HS256 JWT + user. |
| `GET` | `/auth/me` | Bearer JWT | Return current authenticated user (`passwordHash` and `tokenVersion` omitted). |
| `POST` | `/auth/logout` | Bearer JWT | Increment `tokenVersion` to immediately revoke existing JWTs. |

---

## 2. Users (`/api/users` — 3 endpoints)
| Method | Endpoint | Auth | Description |
| --- | --- | --- | --- |
| `GET` | `/users/profile` | Bearer JWT | Own profile plus counts (`listedItems`, `activeBorrowings`, `pendingRequestsReceived`, `pendingRequestsSent`, `completedTransactions`). |
| `PATCH` | `/users/profile` | Bearer JWT | Update allowed profile fields (`fullName`, `phone`, `bio`, `yearOfStudy`, `departmentCode`, `studentRollNumber`). Blocks `role`, `trustScore`, `trustBreakdown`, `accountStatus`, `isInstitutionVerified`. |
| `GET` | `/users/:id` | Bearer JWT | Public profile (`toPublicProfile()`), up to 12 active listings, and up to 10 recent reviews. |

---

## 3. Institutions & Verification Registry (`/api/institutions` — 10 endpoints, SQLite)
| Method | Endpoint | Auth | Description |
| --- | --- | --- | --- |
| `GET` | `/institutions` | Public | Lists verified institutions (`is_verified = 1`) and nested departments. |
| `GET` | `/institutions/all` | ADMIN | Lists all institutions (verified & unverified) and nested departments. |
| `GET` | `/institutions/verifications` | ADMIN | List student verification registry records (optional `?institutionId=`, `?status=`). |
| `POST` | `/institutions/verifications` | ADMIN | Create verification record (checks department belongs to institution). |
| `PATCH` | `/institutions/verifications/:id` | ADMIN | Update verification status (`VERIFIED`, `PENDING`, `REVOKED`) and `notes`. |
| `GET` | `/institutions/:id` | ADMIN | Get single institution with departments. |
| `POST` | `/institutions` | ADMIN | Create institution record. |
| `PATCH` | `/institutions/:id` | ADMIN | Update institution details / `isVerified`. |
| `DELETE` | `/institutions/:id` | ADMIN | Delete institution (cascades departments and student verifications). |
| `POST` | `/institutions/:institutionId/departments` | ADMIN | Add department under institution. |

---

## 4. Items (`/api/items` — 6 endpoints)
| Method | Endpoint | Auth | Description |
| --- | --- | --- | --- |
| `GET` | `/items` | Public | Search & filter (`search`, `category`, `condition`, `status`, `available`, `institutionCode`, `sort`, `page`, `limit`). Sets `X-Total-Count` header. |
| `GET` | `/items/my-items` | Bearer JWT | List authenticated user's own non-deleted items (optional `?status=` and pagination). |
| `GET` | `/items/:id` | Public | Item details plus anonymized `bookedRanges` from active reservation transactions. |
| `POST` | `/items` | Bearer JWT (`uploadLimiter`) | Create item (JSON or `multipart/form-data` with up to 5 `images`, magic-byte verified). Blocks client-supplied `owner`. |
| `PATCH` | `/items/:id` | Owner/Admin (`uploadLimiter`) | Update item details, tags, availability, or append images (max 5 total). |
| `DELETE` | `/items/:id` | Owner/Admin | Soft-delete item (`deletedAt`, `status = ARCHIVED`), cancel pending requests, unlink image files. Blocked if active transaction exists. |

Allowed `sort` values: `newest`, `oldest`, `popular`, `title_asc`, `title_desc`.  
Allowed `category` values: `Books`, `Electronics`, `Academic Equipment`, `Sports Equipment`, `Accessories`, `Other`.  
Allowed `condition` values: `NEW`, `LIKE_NEW`, `GOOD`, `FAIR`, `WORN`.

---

## 5. Borrow Requests (`/api/borrow-requests` — 6 endpoints)
| Method | Endpoint | Auth | Description |
| --- | --- | --- | --- |
| `POST` | `/borrow-requests` | Bearer JWT | Submit borrow request (`itemId`, `startDate`, `endDate`, `message?`). Checks future start date, `maxBorrowDays`, self-borrow, duplicate pending, and date overlaps. |
| `GET` | `/borrow-requests/sent` | Bearer JWT | Requests submitted by the user (exposes `ownerContactPhone` only when `APPROVED`). |
| `GET` | `/borrow-requests/received` | Bearer JWT | Requests received for user's items (exposes `ownerContactPhone` only when `APPROVED`). |
| `PATCH` | `/borrow-requests/:id/approve` | Owner | Requires valid `ownerPhone` (10–15 digits). Atomically approves, creates transaction, auto-rejects overlapping pending requests, and syncs item status. |
| `PATCH` | `/borrow-requests/:id/reject` | Owner | Reject a pending request with optional `decisionNote`. |
| `PATCH` | `/borrow-requests/:id/cancel` | Borrower/Admin | Cancel a pending request. |

---

## 6. Transactions & Streaming Exports (`/api/transactions` — 7 endpoints)
| Method | Endpoint | Auth | Description |
| --- | --- | --- | --- |
| `GET` | `/transactions` | Bearer JWT | List user's borrowing/lending transactions (`role`, `status`, `page`, `limit`). Masks `ownerContactPhone` when inactive. |
| `GET` | `/transactions/export/csv` | Bearer JWT | **Stream** own transaction history as RFC-4180 CSV (`my-sharecycle-transactions.csv`, O(1) memory, formula-injection safe). |
| `GET` | `/transactions/:id` | Participant/Admin | Full transaction detail with status `history` (masks `ownerContactPhone` when inactive). |
| `PATCH` | `/transactions/:id/hand-over` | Owner | `APPROVED → BORROWED` (`conditionAtHandover`, `handoverNotes?`). |
| `PATCH` | `/transactions/:id/request-return` | Borrower | `BORROWED \| OVERDUE → RETURN_REQUESTED` (`returnNotes?`). |
| `PATCH` | `/transactions/:id/confirm-return` | Owner/Admin | `BORROWED \| OVERDUE \| RETURN_REQUESTED → RETURNED` (`conditionAtReturn`, `returnNotes?`). Computes `isLateReturn`, updates item `borrowCount`/`condition`. |
| `PATCH` | `/transactions/:id/cancel` | Borrower/Owner/Admin | `APPROVED → CANCELLED` (or `DISPUTED → CANCELLED` for Admin). |

---

## 7. Reviews (`/api/reviews` — 2 endpoints)
| Method | Endpoint | Auth | Description |
| --- | --- | --- | --- |
| `POST` | `/reviews` | Participant | Submit integer rating `1–5` after transaction is `RETURNED` (1 review per participant per txn). Recalculates reviewee trust score & sends notification. |
| `GET` | `/reviews/:userId` | Public | Paginated reviews received by a user. |

---

## 8. Disputes (`/api/disputes` — 3 endpoints)
| Method | Endpoint | Auth | Description |
| --- | --- | --- | --- |
| `POST` | `/disputes` | Participant/Admin (`uploadLimiter`) | Open dispute (`multipart/form-data`, up to 4 private `evidenceImages`, magic-byte verified). Transitions active transaction to `DISPUTED` & notifies respondent. |
| `GET` | `/disputes` | Bearer JWT | List disputes (`ADMIN` sees all; students see only disputes where they are `reporter` or `respondent`). |
| `PATCH` | `/disputes/:id/resolve` | ADMIN | Move dispute to `UNDER_REVIEW`, `RESOLVED`, or `DISMISSED`; sets `faultUser` when upheld, updates transaction status, recalculates trust scores, notifies both parties. |

---

## 9. Notifications (`/api/notifications` — 3 endpoints)
| Method | Endpoint | Auth | Description |
| --- | --- | --- | --- |
| `GET` | `/notifications` | Bearer JWT | Paginated notifications plus `unreadCount` (supports `?unreadOnly=true` / `?isRead=true\|false`). |
| `PATCH` | `/notifications/read-all` | Bearer JWT | Mark all unread notifications for the current user as read. |
| `PATCH` | `/notifications/:id/read` | Owner | Mark single notification owned by the current user as read. |

---

## 10. Files (`/api/files` — 2 endpoints)
| Method | Endpoint | Auth | Description |
| --- | --- | --- | --- |
| `GET` | `/files/items/:filename` | Public | Streams item image from `uploads/items/` with path-traversal protection (`Cache-Control: private, max-age=3600`). |
| `GET` | `/files/disputes/:filename` | Reporter/Respondent/Admin | Verifies ownership/role against MongoDB `Dispute` document and streams evidence image from `uploads/disputes/` (`Cache-Control: private, no-store`). |

---

## 11. Admin (`/api/admin` — 6 endpoints)
All endpoints require both valid JWT and `role === 'ADMIN'`.
| Method | Endpoint | Description |
| --- | --- | --- |
| `GET` | `/admin/dashboard` | Real-time MongoDB + SQLite aggregated metrics (`users`, `items`, `requests`, `transactions`, `registry`). |
| `GET` | `/admin/users` | Paginated user list with `role`, `accountStatus`, and regex `search` filters. |
| `PATCH` | `/admin/users/:id/status` | Update account status (`ACTIVE`, `SUSPENDED`, `DEACTIVATED`); increments `tokenVersion` to revoke JWTs if inactive. |
| `GET` | `/admin/transactions` | Monitor all platform transactions (optional `?status=` and pagination). |
| `GET` | `/admin/audit-logs` | Paginated immutable audit log records (optional `?action=`, `?resourceType=`). |
| `GET` | `/admin/reports/transactions.csv` | **Stream** all transactions as RFC-4180 CSV (`sharecycle-all-transactions.csv`, optional `?status=`). |

> **Note:** Overdue detection & upcoming-return reminders run automatically on a background schedule (`backend/src/jobs/overdueJob.js`, configurable via `OVERDUE_JOB_ENABLED`, `OVERDUE_CHECK_INTERVAL_MINUTES`, `REMINDER_HOURS_BEFORE_DUE`). Manual job trigger routes, NDJSON exports, audit-log CSV exports, and `/admin/disputes` are not mounted in the current router (use `GET /api/disputes` as `ADMIN` to list all disputes).

---

## Common HTTP Status Codes
- `200 OK` / `201 Created` — Success
- `400 Bad Request` — Validation, invalid ObjectId, invalid dates, spoofed/oversized upload
- `401 Unauthorized` — Missing, expired, invalid, or revoked JWT
- `403 Forbidden` — Role mismatch, ownership violation, inactive account, forbidden state transition
- `404 Not Found` — Missing resource or route
- `409 Conflict` — Duplicate email/review/dispute, overlapping booking, invalid state jump, item in use
- `429 Too Many Requests` — Rate limit triggered
- `500 Internal Server Error` — Unexpected error (stack traces hidden in production)
- `503 Service Unavailable` — One or both databases disconnected (`/api/health`)

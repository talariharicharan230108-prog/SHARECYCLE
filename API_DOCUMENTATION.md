# ShareCycle API Documentation

Base URL: `http://localhost:5000/api`  
Authentication: `Authorization: Bearer <JWT>`

## Active-route status

The current `backend/src/routes/index.js` mounts auth, institutions, items, borrow requests,
transactions, files, and admin routes. Reviews, disputes, notifications, and trust-score
operations are **not mounted as active APIs** even if source modules/models exist in the
repository. Treat references to those features below or in older documents as
**unmounted/planned** until their routers and model exports are integrated and tested.

The active model barrel (`backend/src/models/index.js`) exports `User`, `Item`,
`BorrowRequest`, `Transaction`, and `AuditLog`; `Review`, `Dispute`, and `Notification`
are not currently exported there.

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

## 1. Health & Institutions (SQLite)
| Method | Endpoint | Auth | Description |
| --- | --- | --- | --- |
| `GET` | `/health` | Public | Reports MongoDB & SQLite health + transaction topology |
| `GET` | `/institutions` | Public | Lists verified institutions and nested departments |
| `GET` | `/institutions/all` | ADMIN | Lists all institutions (verified & unverified) |
| `GET` | `/institutions/:id` | ADMIN | Get single institution with departments |
| `POST` | `/institutions` | ADMIN | Create institution record |
| `PATCH` | `/institutions/:id` | ADMIN | Update institution |
| `DELETE` | `/institutions/:id` | ADMIN | Delete institution (cascades departments) |
| `POST` | `/institutions/:institutionId/departments` | ADMIN | Add department under institution |
| `GET` | `/institutions/verifications` | ADMIN | List student verification registry records |
| `POST` | `/institutions/verifications` | ADMIN | Create verification record |
| `PATCH` | `/institutions/verifications/:id` | ADMIN | Update verification status (`VERIFIED`, `PENDING`, `REVOKED`) |

---

## 2. Authentication
| Method | Endpoint | Auth | Description |
| --- | --- | --- | --- |
| `POST` | `/auth/register` | Public (rate-limited) | Register student (`role` forbidden from client); verifies against SQLite |
| `POST` | `/auth/login` | Public (rate-limited) | Authenticate and return HS256 JWT + user |
| `GET` | `/auth/me` | Bearer JWT | Return current authenticated user |
| `POST` | `/auth/logout` | Bearer JWT | Increment `tokenVersion` to immediately revoke existing JWTs |

---

## 3. Users
| Method | Endpoint | Auth | Description |
| --- | --- | --- | --- |
| `GET` | `/users/profile` | Bearer JWT | Own profile + dashboard counters |
| `PATCH` | `/users/profile` | Bearer JWT | Update allowed profile fields (blocks `role`, `trustScore`, `accountStatus`) |
| `GET` | `/users/:id` | Bearer JWT | Public profile, active listings, and recent reviews |

---

## 4. Items
| Method | Endpoint | Auth | Description |
| --- | --- | --- | --- |
| `GET` | `/items` | Public | Search & filter (`search`, `category`, `condition`, `status`, `available`, `institutionCode`, `sort`, `page`, `limit`) |
| `GET` | `/items/my-items` | Bearer JWT | List authenticated user's own items |
| `GET` | `/items/:id` | Public | Item details + anonymized reserved date ranges |
| `POST` | `/items` | Bearer JWT | Create item (JSON or `multipart/form-data` with up to 5 `images`) |
| `PATCH` | `/items/:id` | Owner/Admin | Update item details, availability, or add images |
| `DELETE` | `/items/:id` | Owner/Admin | Soft-delete item (blocked if active transaction exists) |

Allowed `sort` values: `newest`, `oldest`, `popular`, `title_asc`, `title_desc`.  
Allowed `category` values: `Books`, `Electronics`, `Academic Equipment`, `Sports Equipment`, `Accessories`, `Other`.  
Allowed `condition` values: `NEW`, `LIKE_NEW`, `GOOD`, `FAIR`, `WORN`.

---

## 5. Borrow Requests
| Method | Endpoint | Auth | Description |
| --- | --- | --- | --- |
| `POST` | `/borrow-requests` | Bearer JWT | Submit borrow request (`itemId`, `startDate`, `endDate`, `message?`) |
| `GET` | `/borrow-requests/sent` | Bearer JWT | Requests submitted by the user |
| `GET` | `/borrow-requests/received` | Bearer JWT | Requests received for user's items |
| `PATCH` | `/borrow-requests/:id/approve` | Owner | Atomically approve, create transaction, auto-reject overlapping pending requests |
| `PATCH` | `/borrow-requests/:id/reject` | Owner | Reject a pending request |
| `PATCH` | `/borrow-requests/:id/cancel` | Borrower/Admin | Cancel a pending request |

---

## 6. Transactions & Streaming Exports
| Method | Endpoint | Auth | Description |
| --- | --- | --- | --- |
| `GET` | `/transactions` | Bearer JWT | List user's borrowing/lending transactions (`role`, `status`, `page`, `limit`) |
| `GET` | `/transactions/export/csv` | Bearer JWT | **Stream** own transaction history as CSV |
| `GET` | `/transactions/:id` | Participant/Admin | Full transaction detail with status history |
| `PATCH` | `/transactions/:id/hand-over` | Owner | `APPROVED → BORROWED` (`conditionAtHandover`, `handoverNotes?`) |
| `PATCH` | `/transactions/:id/request-return` | Borrower | `BORROWED | OVERDUE → RETURN_REQUESTED` |
| `PATCH` | `/transactions/:id/confirm-return` | Owner/Admin | `RETURN_REQUESTED | OVERDUE → RETURNED` (`conditionAtReturn`, updates trust score) |
| `PATCH` | `/transactions/:id/cancel` | Participant/Admin | `APPROVED → CANCELLED` (only before handover) |

---

## 7. Reviews — UNMOUNTED/PLANNED
| Method | Endpoint | Auth | Description |
| --- | --- | --- | --- |
| `POST` | `/reviews` | Participant | Submit rating `1–5` after transaction is `RETURNED` (1 review per participant per txn) |
| `GET` | `/reviews/:userId` | Public | Paginated reviews received by a user |

---

## 8. Disputes — UNMOUNTED/PLANNED
| Method | Endpoint | Auth | Description |
| --- | --- | --- | --- |
| `POST` | `/disputes` | Participant/Admin | Open dispute (`multipart/form-data`, up to 4 private `evidenceImages`) |
| `GET` | `/disputes` | Participant/Admin | List disputes (students see only their own) |
| `PATCH` | `/disputes/:id/resolve` | ADMIN | Transition dispute to `UNDER_REVIEW`, `RESOLVED`, or `DISMISSED` and recalculate trust scores |

---

## 9. Notifications — UNMOUNTED/PLANNED
| Method | Endpoint | Auth | Description |
| --- | --- | --- | --- |
| `GET` | `/notifications` | Bearer JWT | Paginated notifications + `unreadCount` |
| `PATCH` | `/notifications/read-all` | Bearer JWT | Mark all user notifications as read |
| `PATCH` | `/notifications/:id/read` | Owner | Mark single notification as read |

---

## 10. Files (Authorized Streaming)
| Method | Endpoint | Auth | Description |
| --- | --- | --- | --- |
| `GET` | `/files/items/:filename` | Public | Streams item image with path-traversal protection |
| `GET` | `/files/disputes/:filename` | UNMOUNTED/PLANNED | Private dispute evidence stream; no active dispute route currently supplies this flow |

---

## 11. Admin
All endpoints require both valid JWT and `role === 'ADMIN'`.
| Method | Endpoint | Description |
| --- | --- | --- |
| `GET` | `/admin/dashboard` | Real-time MongoDB + SQLite aggregated metrics |
| `GET` | `/admin/users` | Paginated user list with search/role/status filters |
| `PATCH` | `/admin/users/:id/status` | Update account status (`ACTIVE`, `SUSPENDED`, `DEACTIVATED`); revokes JWTs if inactive |
| `GET` | `/admin/transactions` | Monitor all platform transactions & overdue records |
| `GET` | `/admin/disputes` | UNMOUNTED/PLANNED |
| `GET` | `/admin/audit-logs` | Paginated immutable audit log records |
| `POST` | `/admin/jobs/overdue-scan` | Manually trigger an idempotent overdue & reminder scan |
| `GET` | `/admin/reports/transactions.csv` | **Stream** all transactions as CSV |
| `GET` | `/admin/reports/transactions.ndjson` | **Stream** all transactions as NDJSON |
| `GET` | `/admin/reports/audit-logs.csv` | **Stream** audit logs as CSV |

## Common HTTP Status Codes
- `200 OK` / `201 Created` — Success
- `400 Bad Request` — Validation, invalid ObjectId, invalid dates, spoofed upload
- `401 Unauthorized` — Missing, expired, invalid, or revoked JWT
- `403 Forbidden` — Role mismatch, ownership violation, inactive account, forbidden state transition
- `404 Not Found` — Missing resource or route
- `409 Conflict` — Duplicate email/review, overlapping booking, invalid state jump, item in use
- `429 Too Many Requests` — Rate limit triggered
- `500 Internal Server Error` — Unexpected error (stack traces hidden in production)

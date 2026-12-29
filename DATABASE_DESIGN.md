# ShareCycle Database Design

## 1. Why Both MongoDB and SQLite Are Used

ShareCycle uses a deliberate **polyglot persistence** architecture:

| Database | Responsibility | Why It Fits |
| --- | --- | --- |
| **MongoDB (Mongoose — 8 models)** | Core application data: `User`, `Item`, `BorrowRequest`, `Transaction`, `Review`, `Dispute`, `Notification`, `AuditLog` | Flexible document structures for status histories, embedded image metadata, dynamic trust breakdowns, text search, and aggregation pipelines for dashboards. |
| **SQLite (Relational — 3 tables)** | Institutional reference & student verification registry: `institutions`, `departments`, `student_verifications` | Strictly tabular, hierarchical, normalized records with enforced foreign-key cascades (`PRAGMA foreign_keys = ON`), `CHECK` and `UNIQUE` constraints, and strictly parameterized `?` SQL queries. |

### Avoiding Unnecessary Duplication
Full student profiles, credentials, and activity history live **only in MongoDB**. SQLite stores only institutional reference data and verification records. On registration, ShareCycle verifies the student against SQLite (`institutionService.verifyStudentAgainstRegistry`) and persists only lightweight reference keys on the MongoDB `User` document:
- `institutionCode`
- `departmentCode`
- `studentRollNumber`
- `isInstitutionVerified`

### Local Disk & Production Storage Note
Both the SQLite database file (`backend/data/sharecycle_institutions.sqlite`, WAL mode) and uploaded image files (`backend/uploads/items/`, `backend/uploads/disputes/`) live on **local disk**. That keeps local setup zero-dependency and fast, but for production deployments on ephemeral containers or multi-instance clusters, mount persistent storage volumes for SQLite/uploads or move image storage to object/cloud storage (e.g., S3, GCS, Azure Blob) and consider a managed relational database if horizontal scaling is required.

---

## 2. MongoDB Collections & Indexes (All 8 Models Exported in `backend/src/models/index.js`)

All Mongoose schemas use `versionKey: false`. Field-level `index: true` / `unique: true` options and compound `schema.index(...)` definitions below reflect the exact schema files in `backend/src/models/`.

### 2.1 `users` (`User.js`)
- **Fields:** `fullName`, `email` (unique, lowercase), `passwordHash` (`select: false`), `role` (`STUDENT`/`ADMIN`, immutable), `accountStatus` (`ACTIVE`/`SUSPENDED`/`DEACTIVATED`), `institutionCode`, `departmentCode`, `studentRollNumber`, `isInstitutionVerified`, `phone`, `bio`, `yearOfStudy`, `trustScore` (0–100, default `50`), `trustBreakdown` (`completedReturns`, `onTimeReturns`, `overdueCount`, `verifiedDisputesAgainst`, `averageRating`, `reviewCount`, `lastCalculatedAt`), `tokenVersion` (`select: false`), `lastLoginAt`, `timestamps`.
- **Indexes:**
  - `{ email: 1 }` (unique)
  - `{ accountStatus: 1 }`
  - `{ institutionCode: 1 }`
  - `{ institutionCode: 1, departmentCode: 1 }`
  - `{ role: 1, accountStatus: 1 }`

### 2.2 `items` (`Item.js`)
- **Fields:** `owner` (ObjectId → `User`), `title`, `description`, `category`, `condition`, `images[]` (max 5: `filename`, `originalName`, `mimeType`, `sizeBytes`, `url`), `pickupLocation`, `tags[]` (max 10), `maxBorrowDays` (1–60, default `14`), `isAvailable`, `status` (`AVAILABLE`/`RESERVED`/`BORROWED`/`UNAVAILABLE`/`ARCHIVED`), `institutionCode`, `borrowCount`, `isBookingLocked` (`select: false`), `bookingLockedAt` (`select: false`), `deletedAt` (soft delete), `timestamps`.
- **Indexes:**
  - `{ owner: 1 }`
  - `{ category: 1 }`
  - `{ condition: 1 }`
  - `{ isAvailable: 1 }`
  - `{ status: 1 }`
  - `{ institutionCode: 1 }`
  - `{ deletedAt: 1 }`
  - `{ deletedAt: 1, status: 1, category: 1, createdAt: -1 }`
  - `{ owner: 1, deletedAt: 1, createdAt: -1 }`
  - Text index: `{ title: 'text', description: 'text', tags: 'text' }`

### 2.3 `borrowrequests` (`BorrowRequest.js`)
- **Fields:** `item` (→ `Item`), `owner` (→ `User`), `borrower` (→ `User`), `startDate`, `endDate` (validated `> startDate`), `message`, `status` (`PENDING`, `APPROVED`, `REJECTED`, `CANCELLED`), `decisionNote`, `decidedAt`, `decidedBy` (→ `User`), `ownerContactPhone` (`select: false`, exposed only while `APPROVED`), `transaction` (→ `Transaction`), `timestamps`.
- **Indexes:**
  - `{ item: 1 }`, `{ owner: 1 }`, `{ borrower: 1 }`, `{ status: 1 }`
  - `{ item: 1, status: 1, startDate: 1, endDate: 1 }` (overlap lookups)
  - `{ borrower: 1, item: 1, status: 1 }` (duplicate active request checks)
  - `{ owner: 1, status: 1, createdAt: -1 }`
  - `{ borrower: 1, createdAt: -1 }`

### 2.4 `transactions` (`Transaction.js`)
- **Fields:** `borrowRequest` (unique → `BorrowRequest`), `item`, `owner`, `borrower`, `startDate`, `expectedReturnDate` (validated `> startDate`), `handedOverAt`, `returnRequestedAt`, `actualReturnDate`, `isLateReturn`, `wasOverdue`, `overdueDetectedAt`, `reminderSentAt`, `status` (`APPROVED`, `BORROWED`, `RETURN_REQUESTED`, `OVERDUE`, `DISPUTED`, `RETURNED`, `REJECTED`, `CANCELLED`), `conditionAtHandover`, `handoverNotes`, `conditionAtReturn`, `returnNotes`, `ownerContactPhone` (`select: false`, exposed only while status is active), `history[]` (`status`, `changedBy`, `actorRole`, `note`, `changedAt`), `timestamps`.
- **Indexes:**
  - `{ borrowRequest: 1 }` (unique — guarantees 1 transaction per request)
  - `{ item: 1 }`, `{ owner: 1 }`, `{ borrower: 1 }`, `{ status: 1 }`
  - `{ item: 1, status: 1, startDate: 1, expectedReturnDate: 1 }` (atomic overlap check)
  - `{ borrower: 1, status: 1, createdAt: -1 }`
  - `{ owner: 1, status: 1, createdAt: -1 }`
  - *(Note: adding `{ status: 1, expectedReturnDate: 1 }` is recommended if transaction volume grows, to further speed up `overdueService.runOverdueScan()`.)*

### 2.5 `reviews` (`Review.js`)
- **Fields:** `transaction` (→ `Transaction`), `item` (→ `Item`), `reviewer` (→ `User`), `reviewee` (→ `User`), `reviewerRole` (`OWNER`/`BORROWER`), `rating` (integer 1–5), `comment` (max 600), `timestamps`.
- **Indexes:**
  - `{ transaction: 1 }`, `{ reviewer: 1 }`, `{ reviewee: 1 }`
  - `{ transaction: 1, reviewer: 1 }` (unique — prevents duplicate reviews)
  - `{ reviewee: 1, createdAt: -1 }`

### 2.6 `disputes` (`Dispute.js`)
- **Fields:** `transaction`, `item`, `reporter`, `respondent`, `reason` (`DAMAGED_ITEM`, `LATE_RETURN`, `MISSING_PARTS`, `NOT_AS_DESCRIBED`, `NO_SHOW`, `MISCONDUCT`, `OTHER`), `description` (10–1500), `evidenceImages[]` (max 4, served via authenticated `/api/files/disputes/:filename`), `status` (`OPEN`, `UNDER_REVIEW`, `RESOLVED`, `DISMISSED`), `outcome` (`NONE`, `UPHELD_AGAINST_BORROWER`, `UPHELD_AGAINST_OWNER`, `MUTUAL_RESOLUTION`, `DISMISSED_NO_FAULT`), `faultUser`, `resolutionNotes`, `resolvedBy`, `resolvedAt`, `previousTransactionStatus`, `resolutionHistory[]`, `timestamps`.
- **Indexes:**
  - `{ transaction: 1 }`, `{ reporter: 1 }`, `{ respondent: 1 }`, `{ status: 1 }`, `{ faultUser: 1 }`
  - `{ status: 1, createdAt: -1 }`
  - `{ faultUser: 1, status: 1, outcome: 1 }`

### 2.7 `notifications` (`Notification.js`)
- **Fields:** `recipient` (→ `User`), `type` (14 enum values from `NOTIFICATION_TYPES`), `title` (max 120), `message` (max 500), `resourceType` (`ITEM`, `BORROW_REQUEST`, `TRANSACTION`, `REVIEW`, `DISPUTE`, `USER`, or `null`), `resourceId`, `isRead` (default `false`), `readAt`, `timestamps`.
- **Indexes:**
  - `{ recipient: 1 }`, `{ isRead: 1 }`
  - `{ recipient: 1, isRead: 1, createdAt: -1 }`

### 2.8 `auditlogs` (`AuditLog.js`)
- **Fields:** `actor`, `actorRole` (`STUDENT`, `ADMIN`, `SYSTEM`, `ANONYMOUS`), `action`, `resourceType`, `resourceId`, `metadata` (`Mixed`), `ipAddress`, `userAgent`, `requestId`, `createdAt` (`updatedAt: false`, append-only with `pre('updateOne')` immutability guard).
- **Indexes:**
  - `{ actor: 1 }`, `{ action: 1 }`, `{ resourceType: 1 }`
  - `{ createdAt: -1 }`
  - `{ resourceType: 1, resourceId: 1, createdAt: -1 }`
  - `{ action: 1, createdAt: -1 }`

---

## 3. SQLite Relational Schema (`backend/data/sharecycle_institutions.sqlite`)

Initialized automatically by `backend/src/database/sqlite.js` with `PRAGMA foreign_keys = ON;` and `PRAGMA journal_mode = WAL;`.

- **`institutions`** — `id` (PK), `code` (UNIQUE), `name`, `email_domain` (UNIQUE), `city`, `state`, `is_verified` (`CHECK IN (0, 1)`), `created_at`, `updated_at`.
- **`departments`** — `id` (PK), `institution_id` (FK → `institutions(id) ON DELETE CASCADE`), `code`, `name`, `created_at`. Constraint: `UNIQUE (institution_id, code)`. Index: `idx_departments_institution (institution_id)`.
- **`student_verifications`** — `id` (PK), `institution_id` (FK → `institutions(id) ON DELETE CASCADE`), `department_id` (FK → `departments(id) ON DELETE SET NULL`), `student_roll_number`, `institutional_email` (UNIQUE), `verification_status` (`CHECK IN ('VERIFIED', 'PENDING', 'REVOKED')`, default `'PENDING'`), `verified_at`, `notes`, `created_at`, `updated_at`. Constraint: `UNIQUE (institution_id, student_roll_number)`. Indexes: `idx_verifications_email (institutional_email)`, `idx_verifications_inst_roll (institution_id, student_roll_number)`.

Default seed on startup deletes legacy `DEMO_ENG` and `NIT_DEMO` rows and inserts `AURORA` (`aurora.edu.in`) and `NIAT` (`niat.ac.in`) with departments and 3 pre-verified records.

```mermaid
erDiagram
    INSTITUTIONS ||--o{ DEPARTMENTS : contains
    INSTITUTIONS ||--o{ STUDENT_VERIFICATIONS : verifies
    DEPARTMENTS ||--o{ STUDENT_VERIFICATIONS : classifies

    INSTITUTIONS {
        INTEGER id PK
        TEXT code UK
        TEXT name
        TEXT email_domain UK
        TEXT city
        TEXT state
        INTEGER is_verified "CHECK (0,1)"
        TEXT created_at
        TEXT updated_at
    }
    DEPARTMENTS {
        INTEGER id PK
        INTEGER institution_id FK
        TEXT code
        TEXT name
        TEXT created_at
    }
    STUDENT_VERIFICATIONS {
        INTEGER id PK
        INTEGER institution_id FK
        INTEGER department_id FK
        TEXT student_roll_number
        TEXT institutional_email UK
        TEXT verification_status "CHECK VERIFIED/PENDING/REVOKED"
        TEXT verified_at
        TEXT notes
        TEXT created_at
        TEXT updated_at
    }
```

---

## 4. Concurrency & Atomic Reservation Strategy

At startup, `database/mongo.js` runs `{ hello: 1 }` to detect whether MongoDB supports multi-document ACID transactions:
1. **Replica Set / MongoDB Atlas (`MONGODB_TRANSACTION`):** `borrowService.approveBorrowRequest` runs inside `session.withTransaction(...)`—checking overlaps, conditionally flipping `PENDING → APPROVED`, creating the `Transaction`, auto-rejecting overlapping pending requests, and syncing item status atomically.
2. **Standalone Local MongoDB (`ATOMIC_LOCK_FALLBACK`):** Acquires a per-item atomic lock using `Item.findOneAndUpdate({ _id, isBookingLocked: { $ne: true } }, { $set: { isBookingLocked: true, bookingLockedAt: now } })` with a 30-second stale-lock timeout, runs the overlap check + conditional status update + transaction creation, and releases the lock in `finally`. If creation fails, the request reverts cleanly to `PENDING`.

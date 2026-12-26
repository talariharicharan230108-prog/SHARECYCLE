# ShareCycle Database Design

## 1. Why Both MongoDB and SQLite Are Used
ShareCycle uses a deliberate **polyglot persistence** architecture:

| Database | Responsibility | Why It Fits |
| --- | --- | --- |
| **MongoDB (Mongoose)** | Core application data: `Users`, `Items`, `BorrowRequests`, `Transactions`, `Reviews`, `Disputes`, `Notifications`, `AuditLogs` | Flexible document structures for status histories, embedded image metadata, dynamic trust breakdowns, text search, and aggregation pipelines for dashboards. |
| **SQLite (Relational)** | Institutional reference & verification registry: `institutions`, `departments`, `student_verifications` | Strictly tabular, hierarchical, normalized records with strong foreign-key enforcement (`PRAGMA foreign_keys = ON`), `CHECK` constraints, and parameterized SQL queries. |

### Avoiding Unnecessary Duplication
Full student profiles, credentials, and activity history live **only in MongoDB**. SQLite stores only institutional reference data and verification records. On registration, ShareCycle verifies the student against SQLite and persists only lightweight reference keys on the MongoDB `User` document:
- `institutionCode`
- `departmentCode`
- `studentRollNumber`
- `isInstitutionVerified`

---

> **Mounted-model boundary:** the active `backend/src/models/index.js` exports only `User`,
> `Item`, `BorrowRequest`, `Transaction`, and `AuditLog`. Review, dispute, notification,
> and other source model files are **unmounted/planned** from the active API unless explicitly
> integrated. The broader MongoDB collection list below is therefore source/design context,
> not a claim that every collection is reachable through the current Express router.

## 2. MongoDB Collections & Indexes

### 2.1 `users`
- **Fields:** `fullName`, `email` (unique, lowercase), `passwordHash` (`select: false`), `role` (`STUDENT`/`ADMIN`, immutable), `accountStatus`, `institutionCode`, `departmentCode`, `studentRollNumber`, `isInstitutionVerified`, `phone`, `bio`, `yearOfStudy`, `trustScore` (0–100), `trustBreakdown`, `tokenVersion` (`select: false`), `lastLoginAt`, `timestamps`.
- **Indexes:** `{ email: 1 }` (unique), `{ institutionCode: 1, departmentCode: 1 }`, `{ role: 1, accountStatus: 1 }`, `{ trustScore: 1 }`.

### 2.2 `items`
- **Fields:** `owner` (ObjectId → `User`), `title`, `description`, `category`, `condition`, `images[]`, `pickupLocation`, `tags[]`, `maxBorrowDays`, `isAvailable`, `status`, `institutionCode`, `borrowCount`, `isBookingLocked` (`select: false`), `bookingLockedAt` (`select: false`), `deletedAt` (soft delete), `timestamps`.
- **Indexes:**
  - `{ deletedAt: 1, status: 1, category: 1, createdAt: -1 }`
  - `{ deletedAt: 1, isAvailable: 1, condition: 1 }`
  - `{ owner: 1, deletedAt: 1, createdAt: -1 }`
  - Text index: `{ title: 'text', description: 'text', tags: 'text' }`

### 2.3 `borrowrequests`
- **Fields:** `item` (→ `Item`), `owner` (→ `User`), `borrower` (→ `User`), `startDate`, `endDate`, `message`, `status` (`PENDING`, `APPROVED`, `REJECTED`, `CANCELLED`), `decisionNote`, `decidedAt`, `decidedBy`, `transaction` (→ `Transaction`), `timestamps`.
- **Indexes:**
  - `{ item: 1, status: 1, startDate: 1, endDate: 1 }` (overlap lookups)
  - `{ borrower: 1, item: 1, status: 1 }` (duplicate active request checks)
  - `{ owner: 1, status: 1, createdAt: -1 }`

### 2.4 `transactions`
- **Fields:** `borrowRequest` (unique → `BorrowRequest`), `item`, `owner`, `borrower`, `startDate`, `expectedReturnDate`, `handedOverAt`, `returnRequestedAt`, `actualReturnDate`, `overdueDetectedAt`, `wasOverdue`, `reminderSentAt`, `status`, `conditionAtHandover`, `handoverNotes`, `conditionAtReturn`, `returnNotes`, `history[]`, `timestamps`.
- **Indexes:**
  - `{ borrowRequest: 1 }` (unique — guarantees 1 transaction per request)
  - `{ item: 1, status: 1, startDate: 1, expectedReturnDate: 1 }` (atomic overlap check)
  - `{ status: 1, expectedReturnDate: 1 }` (fast overdue scan)
  - `{ borrower: 1, status: 1, createdAt: -1 }`, `{ owner: 1, status: 1, createdAt: -1 }`

### 2.5 `reviews`
- **Fields:** `transaction`, `item`, `reviewer`, `reviewee`, `reviewerRole` (`OWNER`/`BORROWER`), `rating` (int 1–5), `comment`, `timestamps`.
- **Indexes:** `{ transaction: 1, reviewer: 1 }` (unique — prevents duplicate reviews), `{ reviewee: 1, createdAt: -1 }`.

### 2.6 `disputes`
- **Fields:** `transaction`, `item`, `reporter`, `respondent`, `reason`, `description`, `evidenceImages[]`, `status`, `outcome`, `faultUser`, `resolutionNotes`, `resolvedBy`, `resolvedAt`, `previousTransactionStatus`, `resolutionHistory[]`, `timestamps`.
- **Indexes:** `{ status: 1, createdAt: -1 }`, `{ faultUser: 1, status: 1, outcome: 1 }`.

### 2.7 `notifications`
- **Fields:** `recipient`, `type`, `title`, `message`, `resourceType`, `resourceId`, `isRead`, `readAt`, `timestamps`.
- **Indexes:** `{ recipient: 1, isRead: 1, createdAt: -1 }`.

### 2.8 `auditlogs`
- **Fields:** `actor`, `actorRole`, `action`, `resourceType`, `resourceId`, `metadata`, `ipAddress`, `userAgent`, `requestId`, `createdAt` (no `updatedAt`, append-only).
- **Indexes:** `{ createdAt: -1 }`, `{ resourceType: 1, resourceId: 1, createdAt: -1 }`, `{ action: 1, createdAt: -1 }`.

---

## 3. SQLite Relational Schema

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

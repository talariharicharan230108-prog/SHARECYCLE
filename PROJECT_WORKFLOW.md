# ShareCycle Project Workflow & Technical Guide

> **Active-route boundary:** the workflow below covers the mounted core borrowing lifecycle.
> Reviews, disputes, notifications, trust-score recalculation, overdue jobs, and NDJSON flows
> may have source modules, but are **unmounted/planned** unless their routes and model barrels
> are integrated. Do not present those flows as live APIs from the current router.

## 1. End-to-End Borrowing Lifecycle

```mermaid
flowchart LR
    A[Student Lists Item] --> B[Borrower Requests Dates]
    B --> C{Owner Decision}
    C -->|Reject| R[REJECTED]
    C -->|Borrower Cancels| X[CANCELLED]
    C -->|Approve Atomically| T[Transaction: APPROVED]
    T -->|Owner Confirms Handover| B1[BORROWED]
    B1 -->|Past Due Date - Background Job| O[OVERDUE]
    B1 -->|Borrower Requests Return| RR[RETURN_REQUESTED]
    O -->|Borrower Requests Return| RR
    RR -->|Owner Confirms Return| RET[RETURNED]
    O -->|Owner Confirms Return| RET
    B1 -->|Dispute Raised| D[DISPUTED]
    RR -->|Dispute Raised| D
    O -->|Dispute Raised| D
    D -->|Admin Resolves| RET
    RET --> REV[Mutual Reviews + Trust Score Update]
```

## 2. State Machine Rules (`src/constants/transitions.js`)
Every mutation validates `(currentStatus, nextStatus, actorRoles)` centrally:
- **BorrowRequest:** Only `PENDING` can transition to `APPROVED` (`OWNER`), `REJECTED` (`OWNER`), or `CANCELLED` (`BORROWER` / `ADMIN`).
- **Transaction:**
  - `APPROVED → BORROWED` (`OWNER`), `CANCELLED` (`BORROWER` / `OWNER` / `ADMIN`)
  - `BORROWED → RETURN_REQUESTED` (`BORROWER`), `OVERDUE` (`SYSTEM` / `ADMIN`), `DISPUTED` (`OWNER` / `BORROWER` / `ADMIN`)
  - `OVERDUE → RETURN_REQUESTED` (`BORROWER`), `RETURNED` (`OWNER` / `ADMIN`), `DISPUTED` (`OWNER` / `BORROWER` / `ADMIN`)
  - `RETURN_REQUESTED → RETURNED` (`OWNER` / `ADMIN`), `DISPUTED` (`OWNER` / `BORROWER` / `ADMIN`)
  - `DISPUTED → RETURNED` / `OVERDUE` / `CANCELLED` (`ADMIN` only)

## 3. Overdue Detection Background Job (`src/jobs/overdueJob.js`)
- Starts automatically after DB connection when `OVERDUE_JOB_ENABLED=true`.
- Runs periodically (default every 15 minutes) using `setInterval().unref()` so graceful shutdown is never blocked.
- Uses **atomic conditional updates** (`{ _id, status: 'BORROWED' } → { status: 'OVERDUE' }`) so concurrent runs remain strictly idempotent.
- Sends **24-hour upcoming return reminders** once per transaction (`reminderSentAt: null`).
- Logs a `SYSTEM` audit event, notifies both borrower and owner, and recalculates affected borrower trust scores.

## 4. Trust Score Formula — PLANNED (`src/services/trustService.js`)
Server-only calculation (range **0 – 100**, base **50**):
- **Completed returns:** `+4` each (capped at `+24`)
- **On-time returns:** `+3` bonus each (capped at `+18`)
- **Overdue records:** `-6` each (capped at `-30`)
- **Verified disputes upheld against user:** `-12` each (capped at `-36`)
- **Review score delta:** `((avgRating - 3) × 5) × min(reviewCount / 5, 1)` (range `-10` to `+10`)

## 5. Streaming Report Exports (`src/services/reportService.js`)
Instead of loading thousands of documents into Node.js RAM with `.find().toArray()`, ShareCycle connects:
```text
MongoDB Query.cursor()  ──►  CsvTransformStream / NdjsonTransformStream  ──►  HTTP Response (res)
```
Managed via `stream/promises` `pipeline()` with an `AbortController` tied to `req.on('close')` so aborted client downloads cleanly close the MongoDB cursor and prevent memory leaks.

## 6. 7-Day Demonstration Checklist
- **Health & Dual DB:** Call `GET /api/health` and `GET /api/institutions`.
- **Auth & Security:** Register student → confirm SQLite verification badge → show role-escalation block (`400`) → show logout token revocation (`401 TOKEN_REVOKED`).
- **Items & Search:** List item with photo (mention magic-byte check) → search/filter/sort → show non-owner edit blocked (`403`).
- **Borrowing & Concurrency:** Two students request overlapping dates → owner approves one → show conflict auto-rejected and new overlap blocked (`409`).
- **Lifecycle & Overdue:** Handover → trigger `POST /api/admin/jobs/overdue-scan` → request return → confirm return → submit review → inspect updated Trust Score.
- **Disputes, Audit & Streams:** Raise dispute → resolve as Admin → inspect Audit Logs → download streaming CSV report.

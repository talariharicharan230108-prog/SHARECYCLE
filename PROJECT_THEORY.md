# ShareCycle — Complete Project Theory

## 1. Project Overview

ShareCycle is a full-stack, peer-to-peer campus resource-sharing platform based on the idea:

> Why buy when you can borrow?

Students list resources such as books, electronics, academic equipment, sports equipment, and accessories. Another student submits a borrowing request for a date range. The item owner approves or rejects the request. Approval creates a transaction whose state advances through handover, borrowing, return request, and return. Administrators monitor users, registry data, transactions, and audit records.

The repository demonstrates several backend engineering concepts:

- REST API design and Express middleware composition
- JWT authentication and role/ownership authorization
- MongoDB document modeling with Mongoose
- SQLite relational data modeling and foreign-key constraints
- Polyglot persistence
- File upload validation and secure streaming
- Transactional concurrency and standalone-MongoDB fallback locking
- Finite-state lifecycle management
- Search, filtering, sorting, pagination, logging, and audit trails
- Streaming exports
- React/Vite and a zero-build fallback UI

---

## 2. Goals and Scope

### Functional goals

- Maintain a verified institutional/department registry.
- Register and authenticate students.
- Restrict administrative operations to administrators.
- Allow users to publish and manage resource listings.
- Search and filter available resources.
- Submit, approve, reject, and cancel borrow requests.
- Convert an approved borrow request into a transaction.
- Track handover and return events.
- Allow administrators to monitor and control the platform.
- Stream CSV reports instead of loading all records into memory.

### Primary actors

| Actor | Responsibilities |
| --- | --- |
| Student | Registers, lists items, requests items, lends and borrows resources, manages own profile |
| Borrower | Requests resources and initiates return |
| Owner | Approves/rejects requests and confirms handover/return |
| Administrator | Manages users, registry records, transactions, dashboard data, and audit logs |
| System | Performs scheduled or manually triggered overdue processing |

One authenticated user can act in several contexts. For example, a student can be both an item owner and borrower in different transactions.

### Explicit trust boundary

The server is the authority for:

- Roles
- Account status
- Institutional verification
- Trust/reputation values
- State transitions
- Ownership
- Date and overlap validation
- File authenticity

Client-supplied values for privileged fields must be rejected.

---

## 3. High-Level Architecture

```text
Browser / React UI / Static UI
            |
            v
Express application
  - security middleware
  - CORS
  - sanitization
  - validation
  - authentication / authorization
  - route handlers
  - centralized error handling
            |
    +-------+-------+
    |               |
    v               v
MongoDB         SQLite
Mongoose        Institutional
core domain     relational registry
```

### Polyglot persistence

MongoDB stores dynamic application/domain documents:

- Users
- Items
- Borrow requests
- Transactions
- Audit records
- Additional review/dispute/notification models in source

SQLite stores normalized institutional registry data:

- Institutions
- Departments
- Student verification records

The databases are complementary rather than replicas. MongoDB user documents retain lightweight references such as `institutionCode`, `departmentCode`, and `studentRollNumber`; they do not duplicate the complete relational registry.

---

## 4. Technology Stack

### Backend

- Node.js
- Express
- Mongoose/MongoDB
- SQLite3
- JWT (jsonwebtoken)
- bcryptjs
- express-validator
- Multer
- Helmet
- CORS middleware
- express-rate-limit
- Jest and Supertest

### Frontend

- React
- Vite
- Axios
- Tailwind configuration
- React/Vite source UI
- Built-in Express static fallback UI under `backend/public`

### Infrastructure/configuration

- Environment variables loaded from `backend/.env`
- Local MongoDB or MongoDB Memory Server
- SQLite WAL mode
- Local uploads directory
- JSON/text logs

---

## 5. Repository Layout

Important areas include:

```text
backend/
  src/
    server.js             Process/bootstrap entry point
    app.js                Express application composition
    routes/               HTTP route definitions
    controllers/          Controller-style modules in source
    services/             Business operations
    models/               Mongoose schemas
    middleware/           Security, auth, validation, upload, error handling
    validators/           Request validators
    database/             MongoDB and SQLite connections
    constants/            Statuses and state transitions
    config/               Environment, CORS, logger, upload configuration
    jobs/                 Overdue processing
    utils/                Shared helpers
  public/                 Built-in static UI
  tests/                  Unit and integration tests
  postman/                Postman collection/environment
frontend/
  src/                    React/Vite application
```

Documentation:

- `README.md`
- `API_DOCUMENTATION.md`
- `DATABASE_DESIGN.md`
- `PROJECT_WORKFLOW.md`
- `SECURITY.md`

---

## 6. Application Startup

`backend/src/server.js` performs:

1. Import application and database modules.
2. Connect to SQLite.
3. Connect to MongoDB.
4. Create the Express app.
5. Start the HTTP server on the configured port.
6. Register graceful-shutdown handlers.
7. Handle fatal, uncaught, and unhandled errors.

Startup requires MongoDB and SQLite to be available. SQLite initialization creates or updates the relational schema. MongoDB connection health and topology are reported by the health endpoint.

The process uses HTTP over Express rather than starting Express directly, allowing an explicit `http.Server` for lifecycle control.

---

## 7. MongoDB Domain Model

### User

The user model contains:

- Full name
- Unique normalized email
- Password hash
- Role
- Account status
- Institution code
- Department code
- Student roll number
- Institutional verification flag
- Optional phone/year of study
- Token version
- Last-login timestamp
- Creation/update timestamps

Password hash and token version are selected out by default and removed from JSON responses. The role is immutable at the schema level.

### Item

An item contains:

- Owner reference
- Title and description
- Category
- Condition
- Images
- Pickup location
- Tags
- Maximum borrowing period
- Availability/status
- Institution code
- Borrow count
- Booking-lock fields
- Soft-deletion timestamp

Items are soft-deleted by setting `deletedAt`, preserving historical references. Active transactions should block deletion.

### Borrow request

A borrow request connects:

- Requested item
- Owner
- Borrower
- Start/end dates
- Optional message
- Status
- Decision note and decision metadata
- Optional transaction reference

Core statuses are:

- `PENDING`
- `APPROVED`
- `REJECTED`
- `CANCELLED`

### Transaction

A transaction represents an accepted borrowing lifecycle and contains:

- Borrow request reference
- Item
- Owner
- Borrower
- Start date
- Expected return date
- Handover/return timestamps
- Handover and return details
- Status history
- Status

Core statuses include:

- `APPROVED`
- `BORROWED`
- `RETURN_REQUESTED`
- `OVERDUE`
- `RETURNED`
- `CANCELLED`
- `DISPUTED`

### Audit log

Audit logs record actor, role, action, resource type/resource ID, metadata, IP address, user agent, request ID, and timestamp. This creates an append-oriented trail of administrative and domain events.

Additional source models for review, dispute, and notification exist. Their active API availability depends on route mounting discussed in Section 21.

---

## 8. SQLite Institutional Model

### Institutions

An institution has:

- Code
- Name
- Email domain
- City
- State
- Verification state
- Timestamps

### Departments

A department belongs to an institution and has a code and name. The institution/department pair is unique.

### Student verification records

A record associates:

- Institution
- Optional department
- Student roll number
- Institutional email
- Verification status
- Verification timestamp
- Notes

Statuses are:

- `VERIFIED`
- `PENDING`
- `REVOKED`

Foreign keys use cascade or set-null behavior, and parameterized queries protect against SQL injection.

`PRAGMA foreign_keys = ON` and SQLite WAL mode are enabled.

### Registration verification

Registration matches institutional and student information against SQLite. The MongoDB user stores lightweight reference keys plus `isInstitutionVerified`. This avoids copying the entire institutional registry into MongoDB.

---

## 9. Authentication

### Password handling

- Passwords are hashed using bcryptjs.
- The cost factor is configurable.
- Password policy is enforced by validation.
- Plain-text passwords are never stored or returned.

### Login

The login flow:

1. Validate credentials.
2. Find the user and explicitly select the password hash.
3. Compare the supplied password using bcrypt.
4. Check account status.
5. Issue a signed JWT.
6. Update last-login metadata.

### JWT structure

The JWT is signed with HS256 and includes:

- Subject/user identity
- Role/account context used by the server
- Explicit issuer
- Explicit audience
- Expiration

The code should remain the source of truth for exact claim names.

### Token revocation

The user has a `tokenVersion`. Logout or an account status change increments this value, causing previously issued tokens to fail server validation. This is a lightweight alternative to a token revocation store such as Redis.

This is not true cryptographic invalidation of a token already held by a client; it is application-level rejection based on version checking.

---

## 10. Authorization

### RBAC

Roles include student and administrator. Admin-only middleware protects administrative and privileged institutional operations.

### Ownership

Ownership checks protect:

- Item edits/deletes
- Borrow-request decisions
- Transaction access
- Private evidence access

Ownership does not replace RBAC: e.g., an owner who is not an administrator may not access admin-only resources.

### State-machine authorization

Every status mutation is expected to validate:

1. Current status
2. Requested target status
3. Actor context

Actor contexts include owner, borrower, administrator, and system.

This prevents a syntactically valid API call from performing an unauthorized or invalid lifecycle jump.

---

## 11. Borrowing Lifecycle

The main lifecycle is:

```text
Item listed
  -> Borrow request PENDING
  -> Owner approves/rejects
  -> On approval: Transaction APPROVED
  -> Owner confirms handover
  -> Transaction BORROWED
  -> Borrower requests return
  -> Transaction RETURN_REQUESTED
  -> Owner confirms return
  -> Transaction RETURNED
```

If the due date passes, overdue logic can move an eligible `BORROWED` transaction to `OVERDUE`. A borrower can request return from overdue status, and the owner/admin can confirm return.

Cancellation is allowed only in appropriate states and for appropriate actors.

The borrow request and item availability are not updated independently without concurrency controls. Approval must atomically prevent overlapping approved reservations.

---

## 12. Concurrency and Reservation Strategy

### Date overlap

Two reservations overlap if:

```text
existingStart <= requestedEnd
and
existingEnd >= requestedStart
```

Boundary semantics should be defined consistently; a full-day date model commonly treats touching boundaries as a conflict unless a no-touching rule is explicitly implemented.

### Replica set/Atlas

When MongoDB reports replica-set or mongos topology, ShareCycle can use multi-document MongoDB transactions:

- Check overlap
- Validate request state
- Update the request
- Create the transaction
- Reject overlapping pending requests
- Update item availability/state

The operations are committed or rolled back as a unit.

### Standalone MongoDB fallback

For standalone MongoDB, where multi-document transactions may not be supported:

1. Acquire an item-specific atomic lock.
2. Time out stale locks.
3. Perform the overlap and reservation operations.
4. Release the lock.

This is narrower than a full ACID transaction but provides application-level serialization for the same item.

The lock strategy must be evaluated carefully under process crashes: stale lock handling and crash recovery are operational concerns.

---

## 13. API Request Pipeline

A typical request follows:

```text
HTTP request
  -> Helmet/security headers
  -> CORS
  -> request logger/correlation ID
  -> body parser
  -> request sanitization
  -> route match
  -> rate limiting
  -> upload parsing/guards, if applicable
  -> validators
  -> authentication
  -> authorization
  -> service operation
  -> standardized response
  -> centralized error handler
```

Success responses use a consistent envelope with success, message, data, and optional pagination metadata.

Errors use a consistent code/message/details/request-ID shape where applicable.

---

## 14. Active API Surface

The active router mounts:

- `/api/auth`
- `/api/institutions`
- `/api/items`
- `/api/borrow-requests`
- `/api/transactions`
- `/api/files`
- `/api/admin`

The health route is `/api/health`.

Core endpoint groups include:

- Health
- Authentication
- Institutional registry
- Items
- Borrow requests
- Transactions
- Files
- Administration

The exact route and mounted status should be checked against `backend/src/routes/index.js`, because route files that exist on disk are not necessarily mounted.

---

## 15. Search, Filtering, Sorting, and Pagination

Items support concepts such as:

- Text search
- Category
- Condition
- Status
- Availability
- Institution
- Sort mode
- Page
- Limit

Search input should be escaped when converted to a regular expression to prevent regex metacharacter interpretation and ReDoS risk.

Pagination should:

- Bound page and limit values
- Calculate skip
- Count matching records
- Return total and next/previous-page metadata

The allowlist approach to sorting avoids arbitrary/sensitive field sorting.

---

## 16. File Handling

### Upload

Item uploads use Multer and can be constrained by:

- Count
- MIME type
- Extension
- Size
- Filename

Magic-byte verification reads file signatures rather than trusting only the extension or client MIME header.

### Filename safety

Randomized filenames reduce overwrite and collision risk. Path-traversal-safe resolution ensures a download name cannot escape the upload root.

### Private evidence

Dispute evidence should be served through an authorized stream rather than an unrestricted static path.

---

## 17. Security Architecture

### HTTP protection

- Helmet security headers
- CORS allowlist
- API and auth rate limiting
- Request body limits
- X-Powered-By disabled
- Request correlation IDs

### Input protection

- express-validator allowlists and bounds
- Recursive sanitization
- `$`, `.`, prototype-pollution key protection
- Null-byte removal
- Parameterized SQLite SQL
- Escaped MongoDB search expressions

### Secret handling

- Passwords and tokens are not logged
- Sensitive fields are redacted recursively
- Environment secret examples are placeholders
- Production should use a strong externally managed JWT secret

### Centralized errors

The error handler should avoid exposing:

- Database internals
- Stack traces
- Implementation details

In production.

---

## 18. Logging and Auditing

Logging has two concerns:

- **Operational logs:** application events and unexpected failures
- **Audit logs:** append-oriented records of meaningful actions

Audit metadata is redacted where necessary. Request IDs help correlate an API request with application and audit data.

Audit should not be used as a substitute for authorization or input validation.

---

## 19. Streaming Reports

CSV/NDJSON exports should use MongoDB cursors and streams instead of loading the full result set into memory.

Conceptually:

```text
MongoDB cursor
  -> transform stream
  -> HTTP response
```

Streaming benefits:

- Lower Node.js memory usage
- Faster response initiation
- Better support for large datasets

The pipeline must handle:

- Client abort
- Cursor cleanup
- Stream errors
- Header setup
- CSV formula injection

CSV formula cells beginning with characters such as `=`, `+`, `-`, `@`, tab, or carriage return should be neutralized for spreadsheet safety.

---

## 20. Frontends

### React/Vite

The React frontend communicates with the API using Axios, stores the JWT in browser local storage, and provides authentication, item, borrowing, transaction, and admin interactions.

Browser local storage is convenient but is vulnerable to JavaScript/XSS access. A production design should evaluate HttpOnly Secure cookies or hardened CSP/token-storage alternatives.

### Built-in static UI

The backend serves `backend/public` at `/app`. This fallback can run without Vite/Rollup and is useful when the native Rollup binary is blocked or unavailable.

Local verification described in this repository required MongoDB and had a frontend Rollup application-control issue in the environment.

---

## 21. Documentation vs. Active Implementation Boundary

This distinction is essential:

- Source files for reviews, disputes, notifications, and trust services exist.
- `backend/src/routes/index.js` in the current repository only mounts auth, institutions, items, borrow requests, transactions, files, and admin.
- Therefore, route availability described in broader documentation should not be assumed until the corresponding router is mounted.
- `backend/src/models/index.js` may not export every model file present in `src/models`.

Similarly, some documentation describes features such as:

- Reviews
- Disputes
- Notifications
- Trust score
- Overdue job
- NDJSON reports

The source may contain partial implementations or modules, but active end-to-end availability must be confirmed by route mounting and integration tests.

Before academic/project demonstration or submission, the team should reconcile:

1. Active route mount table
2. API documentation
3. Database-design document
4. Project workflow
5. Frontend API calls
6. Test coverage

---

## 22. Finite-State Machine Theory

A finite-state machine consists of:

- States
- Allowed transitions
- Actors permitted for transitions
- Guards/conditions
- Actions performed during transitions

ShareCycle centralizes borrow-request and transaction transitions.

Example:

```text
PENDING -> APPROVED  (OWNER)
PENDING -> REJECTED  (OWNER)
PENDING -> CANCELLED (BORROWER / ADMIN)
```

Transaction examples:

```text
APPROVED -> BORROWED (OWNER)
BORROWED -> RETURN_REQUESTED (BORROWER)
RETURN_REQUESTED -> RETURNED (OWNER / ADMIN)
APPROVED -> CANCELLED (BORROWER / OWNER / ADMIN)
```

Invalid transitions should fail with an explicit domain error rather than directly updating status.

State machines improve:

- Lifecycle consistency
- Authorization
- Testability
- Debugging
- Auditability

---

## 23. Trust and Reputation (if/when active)

Source documentation describes a server-only trust score based on:

- Completed returns
- On-time returns
- Overdue records
- Verified disputes
- Review rating

A generic formula described in project documentation is:

- Base: 50
- Completed returns: +4, capped
- On-time returns: bonus, capped
- Overdue records: negative, capped
- Uphold disputes against user: negative, capped
- Review delta: derived from average rating and review count

The exact active implementation should be verified before citing as implemented or mounted behavior.

Trust values must never be client-authoritative. Recalculation should be server-side and preferably based on auditable underlying records.

---

## 24. Testing Strategy

Recommended test groups:

### Unit tests

- State transitions
- Validators
- CSV formula escaping/stream behavior
- Magic-byte checks
- SQLite constraints
- Utility functions

### Integration/API tests

- Authentication
- Authorization
- Institutional data
- Item CRUD
- Borrow request lifecycle
- Transaction lifecycle
- Concurrency
- Streaming exports
- Error envelopes

### Security tests

- Missing/expired/revoked JWT
- Role escalation
- Ownership violations
- SQL/NoSQL injection attempts
- Prototype pollution keys
- Spoofed uploads
- Path traversal

### Concurrency tests

- Simultaneous overlapping requests
- Approval races
- Lock timeout/recovery
- Duplicate approval

Tests requiring MongoDB may use an ephemeral test deployment or `TEST_MONGO_URI`.

---

## 25. Deployment and Operations

### Required services

- Node.js compatible runtime
- MongoDB
- SQLite filesystem
- Persistent upload/log directories
- Environment variables/secrets

### Production considerations

- Use HTTPS
- Use a strong JWT secret
- Restrict CORS origins
- Set secure process and file permissions
- Run MongoDB with appropriate topology
- Configure backups for MongoDB and SQLite
- Monitor disk usage for uploads/logs
- Rotate or centralize logs
- Use a reverse proxy/process manager
- Pin and scan dependencies
- Add health/readiness probes

### SQLite operational concern

SQLite can be suitable for the small relational registry but should not be assumed to scale as the entire application database. MongoDB owns the high-volume core domain.

### MongoDB operational concern

Standalone fallback locking differs from replica-set ACID transactions. Production reservation guarantees should be based on topology that supports the chosen strategy.

---

## 26. Current Repository/Environment Notes

Based on repository/runtime evidence:

- Backend `.env` is configured for local MongoDB port 27017.
- The backend may run with MongoDB Memory Server for local development.
- The project includes a built-in static fallback UI at `/app`.
- The React/Vite frontend can be blocked in environments where Windows Application Control blocks the Rollup native binary.
- The static fallback is therefore valuable for a local demonstration.
- `npm test` is aligned to the passing lean core unit/API suites
  (`tests/core.unit.test.js` and `tests/core.api.test.js`). The broader legacy
  `tests/unit.test.js` and `tests/api.integration.test.js` suites are not the default gate
  and currently reference optional modules/constants/routes that are not mounted in the lean core.

These are environment limitations, not necessarily application-code defects.

---

## 27. Academic/Viva Theory Questions

### Why MongoDB and SQLite?

MongoDB fits variable, high-change application documents and relationships involving users/items/transactions. SQLite fits a normalized, constrained institutional registry and is an example of deliberate polyglot persistence.

### What is RBAC?

Role-Based Access Control grants permissions according to an account role such as STUDENT or ADMIN.

### What is the difference between authentication and authorization?

Authentication establishes who the caller is. Authorization decides what that caller may do.

### Why JWT plus tokenVersion?

JWTs allow stateless identity claims. `tokenVersion` provides application-level revocation for logout/account suspension without a separate revocation database.

### Why soft delete?

Soft deletion preserves historical references and allows auditability instead of destroying data. Application queries must consistently exclude deleted records.

### What is an atomic operation?

An atomic operation is observed as all-or-nothing by concurrent users. MongoDB replica-set transactions provide multi-document atomicity; standalone fallback strategies emulate narrower reservation serialization.

### What is a state machine?

A state machine specifies allowed states and transitions. It prevents invalid lifecycle changes.

### What is streaming?

Streaming processes data incrementally through pipeline stages instead of loading all records into memory.

### What is the OWASP relevance?

The project addresses categories such as injection, broken access control, security misconfiguration, sensitive data exposure, and unsafe file handling. Security is defense in depth; no one control replaces the rest.

### What are the main limitations?

- JWT stored in browser local storage can be exposed through XSS.
- Standalone MongoDB fallback is not a full replica-set transaction.
- Route/documentation drift may exist for optional modules.
- Caching/Redis is not used for revocation or distributed locking.
- Scheduled-job and optional-module deployment status should be verified.
- Additional modules should not be claimed as active until route-mounted and tested.

---

## 28. Suggested Viva Presentation Structure

1. Problem statement and objective
2. Actors and use cases
3. High-level architecture
4. Polyglot persistence justification
5. MongoDB schemas
6. SQLite schema
7. Authentication and JWT revocation
8. RBAC and ownership
9. Borrowing lifecycle
10. State-machine transitions
11. Concurrency strategy
12. File security
13. API/error conventions
14. Logging/auditing
15. Streaming exports
16. Testing
17. Live demonstration
18. Limitations and future improvements

---

## 29. Future Improvements

- Reconcile and mount optional review/dispute/notification routers or remove stale documentation.
- Add refresh-token and secure cookie strategy.
- Add Redis for distributed rate limiting/revocation/locks.
- Use MongoDB replica set for guaranteed transactional reservations.
- Add OpenAPI/Swagger.
- Add CI/CD pipelines.
- Add automated dependency/security scanning.
- Add object storage for uploads.
- Add centralized log and metrics collection.
- Add dispute/review/notification end-to-end integration.
- Add full overdue-scheduler observability.
- Add database migrations/seeding versioning.
- Add a formal API and threat model.

---

## 30. Final Theoretical Summary

ShareCycle is a backend-centric campus resource-sharing system combining Express APIs, JWT security, MongoDB domain persistence, SQLite institutional registry persistence, state-controlled borrowing workflows, role/ownership authorization, secure file handling, auditability, and streaming reports.

Its strongest architectural ideas are polyglot persistence, centralized state transitions, explicit ownership boundaries, and MongoDB topology-aware concurrency handling.

For accurate presentations, only claim features that are both present in source and active through the Express router. The repository should be presented as a work in progress if optional modules are documented but not mounted.

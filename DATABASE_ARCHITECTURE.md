# Database Architecture

MongoDB / Mongoose data design for the Enterprise Vendor Management & Procurement System.

> **Status:** Design only. No Mongoose models, schemas, or backend code exist yet — this document is the plan the next implementation phase will build from. See [ARCHITECTURE.md](ARCHITECTURE.md) for the application-layer architecture this data layer plugs into (`backend/src/modules/*/*.model.ts` are currently empty skeletons awaiting this design).

## Table of Contents

1. [Design Principles](#1-design-principles)
2. [Global Conventions](#2-global-conventions)
3. [Enum Reference](#3-enum-reference)
4. [Entity Relationship Diagram](#4-entity-relationship-diagram)
5. [Collection Designs](#5-collection-designs)
   - [5.1 User](#51-user)
   - [5.2 Role](#52-role)
   - [5.3 Permission](#53-permission)
   - [5.4 Department](#54-department)
   - [5.5 ApprovalMatrix](#55-approvalmatrix)
   - [5.6 Vendor (recommended addition)](#56-vendor-recommended-addition)
   - [5.7 Requirement](#57-requirement)
   - [5.8 RequirementItem](#58-requirementitem)
   - [5.9 VendorSubmission](#59-vendorsubmission)
   - [5.10 VendorDocument](#510-vendordocument)
   - [5.11 Quotation](#511-quotation)
   - [5.12 QuotationItem](#512-quotationitem)
   - [5.13 QuotationComparison](#513-quotationcomparison)
   - [5.14 PurchaseOrder](#514-purchaseorder)
   - [5.15 PurchaseOrderItem](#515-purchaseorderitem)
   - [5.16 Grn](#516-grn)
   - [5.17 Invoice](#517-invoice)
   - [5.18 Payment](#518-payment)
   - [5.19 Notification](#519-notification)
   - [5.20 ActivityLog](#520-activitylog)
   - [5.21 AuditLog](#521-auditlog)
   - [5.22 Setting](#522-setting)
6. [Approval Matrix — Business Logic Deep Dive](#6-approval-matrix--business-logic-deep-dive)
7. [Vendor Secure Link Flow — Design Deep Dive](#7-vendor-secure-link-flow--design-deep-dive)
8. [Lifecycle Diagrams](#8-lifecycle-diagrams)
   - [8.1 Requirement Lifecycle](#81-requirement-lifecycle)
   - [8.2 Quotation Lifecycle](#82-quotation-lifecycle)
9. [Soft Delete Strategy](#9-soft-delete-strategy)
10. [Audit & Timeline Strategy](#10-audit--timeline-strategy)
11. [Indexing Strategy Summary](#11-indexing-strategy-summary)
12. [Transactions](#12-transactions)
13. [Future Scalability](#13-future-scalability)
14. [Recommendations Before Implementation](#14-recommendations-before-implementation)

---

## 1. Design Principles

- **Item-level traceability.** A procurement chain — what was *requested* → what was *quoted* → what was *ordered* → what was *received* → what was *invoiced* — must be traceable line-by-line, not just document-by-document. This is why `RequirementItem`, `QuotationItem`, and `PurchaseOrderItem` are separate collections with explicit back-references, rather than embedded arrays: each stage needs to be queried, reported on, and audited independently (e.g. "show spend on this item category across all requirements this year").
- **Reference over embed, except for true sub-documents.** Anything with its own lifecycle, its own approval, or that's queried independently gets a collection + `ObjectId` reference. Anything that only ever exists *as part of* its parent (approval sub-records on a `Quotation`, line items on a `Grn`) is embedded.
- **No hardcoded business rules in code.** Approval limits, director assignments, and numbering formats live in the database (`ApprovalMatrix`, `Setting`), not in application constants — directly per the stated requirement.
- **Snapshot at decision time.** Anything that drives an approval or a financial commitment (which director limit applied, what the quoted price was) is copied onto the transactional document at the moment it matters, not just referenced live. Editing an `ApprovalMatrix` limit next month must never retroactively change how last month's quotation was routed or approved.
- **Vendors are data, not identities.** Every vendor-facing flow is inbound-only through a signed, expiring, single-use link — there is no vendor auth boundary to design.
- **Every collection is either mutable-with-history or immutable-by-design**, never ambiguous. `ActivityLog` and `AuditLog` are append-only. Everything else uses soft delete + status fields.

## 2. Global Conventions

These apply to every collection below unless a collection explicitly overrides one.

### 2.1 Identifiers & References

- Primary key: MongoDB default `_id: ObjectId`.
- Every reference field is a Mongoose `{ type: Schema.Types.ObjectId, ref: '<ModelName>' }`.
- Model names are **singular PascalCase** (`User`, `PurchaseOrder`, `Grn`) — `Grn` (not `GRN`) to match the acronym-casing convention already used in the scaffolded backend (`GrnController`, `GrnService` in `backend/src/modules/grn/`).
- Collection names are **explicit, snake_case, plural** (set via the schema's `collection` option) rather than left to Mongoose's automatic pluralization, so compound names stay unambiguous (`purchase_order_items`, not an auto-pluralized guess). See the [naming table](#model--collection-naming) below.
- Human-facing identifiers (`REQ-2026-000123`, `PO-2026-000045`) are a **separate, indexed, unique string field** on each transactional document — never the `_id`. Generated via the `Counter` pattern described in [§14](#14-recommendations-before-implementation).

### 2.2 Timestamps

`{ timestamps: true }` (→ `createdAt`, `updatedAt`) on every collection **except** `ActivityLog` and `AuditLog`, which use `{ timestamps: { createdAt: true, updatedAt: false } }` — log entries are immutable, so "last updated" is a meaningless, and dangerous, field to expose.

### 2.3 Soft Delete Pattern

Applied to master/reference and transactional collections (full rationale in [§9](#9-soft-delete-strategy)):

| Field | Type | Default |
|---|---|---|
| `isDeleted` | Boolean | `false` |
| `deletedAt` | Date \| null | `null` |
| `deletedBy` | ObjectId ref `User` \| null | `null` |

Every query in the service layer will need a default `{ isDeleted: false }` filter (a Mongoose query plugin/middleware, not a business-logic concern — noted for the implementation phase).

### 2.4 Monetary Values

All monetary fields use **`Schema.Types.Decimal128`**, not `Number`. Native JS floating point (`Number`) accumulates rounding error across tax calculations and multi-item totals — unacceptable for a financial system. Every field described as "Decimal128" below carries this rule; it is not repeated per-field in the tables.

### 2.5 Human-Readable Numbering

MongoDB has no native auto-increment. Every collection that needs a sequential business-facing number (`Requirement`, `Quotation` is vendor-submitted so exempt, `PurchaseOrder`, `Grn`, `Invoice`, `Payment`, `Vendor`) draws from a shared, atomically-incremented `Counter` collection — see the [recommendation in §14](#14-recommendations-before-implementation) for why this isn't folded into `Setting`.

### 2.6 Polymorphic References

`Notification`, `ActivityLog`, and `AuditLog` all need to point at "whatever entity this event is about," which can be any collection. Mongoose's native answer is a `refPath`:

```
relatedEntityType: { type: String, enum: [...collection model names], required: true }
relatedEntityId:   { type: Schema.Types.ObjectId, required: true, refPath: 'relatedEntityType' }
```

This is used consistently across all three collections instead of three different ad-hoc shapes.

### Model → Collection Naming

| Model | Collection | Model | Collection |
|---|---|---|---|
| `User` | `users` | `QuotationComparison` | `quotation_comparisons` |
| `Role` | `roles` | `PurchaseOrder` | `purchase_orders` |
| `Permission` | `permissions` | `PurchaseOrderItem` | `purchase_order_items` |
| `Department` | `departments` | `Grn` | `grns` |
| `ApprovalMatrix` | `approval_matrix` | `Invoice` | `invoices` |
| `Vendor` | `vendors` | `Payment` | `payments` |
| `Requirement` | `requirements` | `Notification` | `notifications` |
| `RequirementItem` | `requirement_items` | `ActivityLog` | `activity_logs` |
| `VendorSubmission` | `vendor_submissions` | `AuditLog` | `audit_logs` |
| `VendorDocument` | `vendor_documents` | `Setting` | `settings` |
| `Quotation` | `quotations` | `Counter` (recommended) | `counters` |
| `QuotationItem` | `quotation_items` | | |

---

## 3. Enum Reference

Centralized here for lookup; each also appears next to the field that uses it.

| Enum | Values |
|---|---|
| `RoleCode` | `SUPER_ADMIN`, `CEO`, `HOD`, `DEPARTMENT_USER`, `DIRECTOR_1`, `DIRECTOR_2`, `ACCOUNTS_DEPARTMENT`, `PAYMENT_DEPARTMENT` — **must stay identical to** `backend/src/shared/constants/roles.constants.ts` |
| `RequirementStatus` | `DRAFT`, `PENDING_HOD_APPROVAL`, `HOD_REJECTED`, `APPROVED`, `QUOTATION_COLLECTION`, `QUOTATION_COMPARISON`, `QUOTATION_SELECTED`, `PO_ISSUED`, `COMPLETED`, `CANCELLED`, `CLOSED` |
| `QuotationStatus` | `SUBMITTED`, `UNDER_REVIEW`, `SHORTLISTED`, `NOT_SELECTED`, `SELECTED`, `PENDING_DIRECTOR_APPROVAL`, `PENDING_CEO_APPROVAL`, `APPROVED`, `REJECTED`, `EXPIRED`, `CONVERTED_TO_PO`, `CANCELLED` |
| `ApprovalActionStatus` | `PENDING`, `APPROVED`, `REJECTED` |
| `ApprovalRoute` | `DIRECTOR`, `CEO` |
| `PurchaseOrderStatus` | `DRAFT`, `ISSUED`, `ACKNOWLEDGED`, `PARTIALLY_RECEIVED`, `FULLY_RECEIVED`, `CLOSED`, `CANCELLED` |
| `GrnStatus` | `DRAFT`, `PENDING_VERIFICATION`, `VERIFIED`, `REJECTED`, `CLOSED` |
| `ItemCondition` | `GOOD`, `DAMAGED`, `PARTIAL_DAMAGE` |
| `InvoiceStatus` | `SUBMITTED`, `PENDING_VERIFICATION`, `VERIFIED`, `DISPUTED`, `APPROVED_FOR_PAYMENT`, `PARTIALLY_PAID`, `PAID`, `REJECTED`, `CANCELLED` |
| `PaymentStatus` | `PENDING`, `PROCESSING`, `COMPLETED`, `FAILED`, `CANCELLED`, `REVERSED` |
| `PaymentMethod` | `BANK_TRANSFER`, `CHEQUE`, `UPI`, `NEFT`, `RTGS`, `DEMAND_DRAFT`, `CASH`, `OTHER` |
| `VendorStatus` | `PENDING_VERIFICATION`, `ACTIVE`, `INACTIVE`, `BLACKLISTED` |
| `VendorSubmissionStatus` | `LINK_SENT`, `LINK_OPENED`, `IN_PROGRESS`, `SUBMITTED`, `EXPIRED`, `REVOKED` |
| `DocumentType` | `GST_CERTIFICATE`, `PAN_CARD`, `CANCELLED_CHEQUE`, `COMPANY_REGISTRATION_CERTIFICATE`, `MSME_CERTIFICATE`, `ISO_CERTIFICATE`, `AUTHORIZATION_LETTER`, `OTHER` |
| `NotificationChannel` | `IN_APP`, `EMAIL`, `WHATSAPP`, `PUSH` |
| `NotificationPriority` | `LOW`, `NORMAL`, `HIGH`, `URGENT` |
| `NotificationType` | `REQUIREMENT_SUBMITTED`, `REQUIREMENT_APPROVAL_PENDING`, `REQUIREMENT_APPROVED`, `REQUIREMENT_REJECTED`, `VENDOR_INVITED`, `QUOTATION_RECEIVED`, `QUOTATION_APPROVAL_PENDING`, `QUOTATION_APPROVED`, `QUOTATION_REJECTED`, `PO_ISSUED`, `GRN_RECORDED`, `INVOICE_SUBMITTED`, `INVOICE_VERIFIED`, `PAYMENT_PROCESSED`, `PAYMENT_COMPLETED`, `SYSTEM_ANNOUNCEMENT` |
| `AuditAction` | `CREATE`, `UPDATE`, `DELETE`, `SOFT_DELETE`, `RESTORE`, `APPROVE`, `REJECT`, `LOGIN`, `LOGOUT`, `LOGIN_FAILED`, `PERMISSION_CHANGE`, `STATUS_CHANGE`, `EXPORT`, `PASSWORD_CHANGE` |
| `ActivityAction` | `CREATED`, `UPDATED`, `SUBMITTED`, `APPROVED`, `REJECTED`, `STATUS_CHANGED`, `COMMENT_ADDED`, `DOCUMENT_UPLOADED`, `ASSIGNED`, `CANCELLED`, `COMPLETED` |
| `EntityType` (for `refPath`) | `User`, `Department`, `ApprovalMatrix`, `Vendor`, `Requirement`, `VendorSubmission`, `Quotation`, `PurchaseOrder`, `Grn`, `Invoice`, `Payment`, `Setting` |
| `SettingDataType` | `STRING`, `NUMBER`, `BOOLEAN`, `OBJECT`, `ARRAY` |

---

## 4. Entity Relationship Diagram

```mermaid
erDiagram
    ROLE ||--o{ USER : "assigned to"
    PERMISSION }o--o{ ROLE : "granted to"
    DEPARTMENT ||--o{ USER : "employs"
    DEPARTMENT ||--o| APPROVAL_MATRIX : "configured for"
    USER ||--o{ APPROVAL_MATRIX : "is director1 / director2 in"

    DEPARTMENT ||--o{ REQUIREMENT : "raises"
    USER ||--o{ REQUIREMENT : "requests / HOD-approves"
    REQUIREMENT ||--o{ REQUIREMENT_ITEM : "line items"

    REQUIREMENT ||--o{ VENDOR_SUBMISSION : "invites vendor via link"
    VENDOR ||--o{ VENDOR_SUBMISSION : "identified by"
    VENDOR_SUBMISSION ||--o| QUOTATION : "produces"
    VENDOR ||--o{ VENDOR_DOCUMENT : "uploads"

    REQUIREMENT ||--o{ QUOTATION : "receives"
    VENDOR ||--o{ QUOTATION : "submits"
    QUOTATION ||--o{ QUOTATION_ITEM : "line items"
    REQUIREMENT_ITEM ||--o{ QUOTATION_ITEM : "quoted against"

    REQUIREMENT ||--o| QUOTATION_COMPARISON : "compared in"
    QUOTATION }o--o{ QUOTATION_COMPARISON : "evaluated in"

    QUOTATION ||--o| PURCHASE_ORDER : "converted to"
    PURCHASE_ORDER ||--o{ PURCHASE_ORDER_ITEM : "line items"
    QUOTATION_ITEM ||--o{ PURCHASE_ORDER_ITEM : "ordered from"
    VENDOR ||--o{ PURCHASE_ORDER : "issued to"
    DEPARTMENT ||--o{ PURCHASE_ORDER : "raised by"

    PURCHASE_ORDER ||--o{ GRN : "received against"
    PURCHASE_ORDER_ITEM ||--o{ GRN : "line items received in"

    PURCHASE_ORDER ||--o{ INVOICE : "billed against"
    GRN }o--o{ INVOICE : "supports (3-way match)"
    VENDOR ||--o{ INVOICE : "submits"

    INVOICE ||--o{ PAYMENT : "settled by"
    VENDOR ||--o{ PAYMENT : "receives"

    USER ||--o{ NOTIFICATION : "receives"
    USER ||--o{ ACTIVITY_LOG : "performs"
    USER ||--o{ AUDIT_LOG : "performs"
```

> `Notification`, `ActivityLog`, and `AuditLog` also each point at an *arbitrary* entity (any box in this diagram) via the polymorphic `refPath` described in [§2.6](#26-polymorphic-references) — Mermaid's `erDiagram` syntax can't express a "points at any of the following" relationship, so those edges are omitted here rather than drawn misleadingly.

---

## 5. Collection Designs

Each section below is a complete plan for one Mongoose model: fields (name, type, required/default, validation), relationships, indexes, business-rule notes, and one realistic example document. Field tables are the schema *plan* — the literal `new Schema({...})` code is deliberately not written here, per the brief.

---

### 5.1 User

**Purpose:** every internal system actor (Super Admin, CEO, HOD, Department User, Director 1/2, Accounts, Payment). Vendors are never stored here.

| Field | Type | Required | Default | Validation / Notes |
|---|---|---|---|---|
| `employeeId` | String | No | — | unique, sparse (optional HRMS integration later) |
| `firstName` | String | Yes | — | trim, maxlength 50 |
| `lastName` | String | Yes | — | trim, maxlength 50 |
| `email` | String | Yes | — | unique, lowercase, trim, regex email format |
| `phone` | String | No | — | regex `^[0-9]{10}$` (adjust per locale) |
| `passwordHash` | String | Yes | — | `select: false` — never returned by default queries |
| `role` | ObjectId ref `Role` | Yes | — | |
| `department` | ObjectId ref `Department` | No | `null` | required *by application-layer rule* when role code is `HOD` or `DEPARTMENT_USER`; `null` for `SUPER_ADMIN`, `CEO`, `ACCOUNTS_DEPARTMENT`, `PAYMENT_DEPARTMENT`; Directors are linked to department(s) via `ApprovalMatrix`, not here (a director can oversee more than one department) |
| `isActive` | Boolean | No | `true` | disable login without deleting the account |
| `isEmailVerified` | Boolean | No | `false` | |
| `lastLoginAt` | Date | No | `null` | |
| `sessions` | [SessionSubSchema] | No | `[]` | see below — refresh-token tracking, embedded rather than a new top-level collection |
| `isDeleted` / `deletedAt` / `deletedBy` | soft delete | No | see [§2.3](#23-soft-delete-pattern) | |

**`SessionSubSchema`** (embedded, supports multi-device login + refresh-token revocation):

| Field | Type | Notes |
|---|---|---|
| `refreshTokenHash` | String | SHA-256 of the refresh token — never store the raw token |
| `userAgent` | String | |
| `ipAddress` | String | |
| `issuedAt` | Date | |
| `expiresAt` | Date | |
| `revokedAt` | Date \| null | set on logout / forced revocation |

**Relationships:** `role → Role`, `department → Department`. Referenced *by* almost everything (`requestedBy`, `approvedBy`, `invitedBy`, `receivedBy`, `processedBy`, etc.).

**Indexes**

| Index | Type | Purpose |
|---|---|---|
| `{ email: 1 }` | unique | login lookup, uniqueness |
| `{ employeeId: 1 }` | unique, sparse | HRMS lookup |
| `{ department: 1, role: 1 }` | compound | "all HODs/users in department X" |
| `{ 'sessions.refreshTokenHash': 1 }` | sparse | refresh-token verification/revocation |
| `{ isDeleted: 1, isActive: 1 }` | compound | active-user listings |

**Example document**

```json
{
  "_id": "65f0a1b2c3d4e5f6a7b8c9d0",
  "employeeId": "EMP-0042",
  "firstName": "Rahul",
  "lastName": "Sharma",
  "email": "rahul.sharma@company.com",
  "phone": "9876543210",
  "role": "65f0a1b2c3d4e5f6a7b8c001",
  "department": "65f0a1b2c3d4e5f6a7b8c101",
  "isActive": true,
  "isEmailVerified": true,
  "lastLoginAt": "2026-07-18T09:12:00.000Z",
  "sessions": [
    {
      "refreshTokenHash": "a3f5...c2",
      "userAgent": "Expo/57 (iOS 18)",
      "ipAddress": "49.36.12.4",
      "issuedAt": "2026-07-18T09:12:00.000Z",
      "expiresAt": "2026-08-17T09:12:00.000Z",
      "revokedAt": null
    }
  ],
  "isDeleted": false,
  "deletedAt": null,
  "deletedBy": null,
  "createdAt": "2025-01-10T08:00:00.000Z",
  "updatedAt": "2026-07-18T09:12:00.000Z"
}
```

---

### 5.2 Role

**Purpose:** DB-driven RBAC layer. The 8 roles from the project's fixed `Role` enum are seeded here as system roles; the collection exists so permissions can be re-composed without a code change, without touching the fixed set of 8 role *codes* the business logic (especially Approval Matrix routing) depends on.

| Field | Type | Required | Default | Validation / Notes |
|---|---|---|---|---|
| `name` | String | Yes | — | unique, e.g. "Department User" |
| `code` | String enum `RoleCode` | Yes | — | unique, immutable once created — this is what system logic checks (`role.code === 'CEO'`), never `name` |
| `description` | String | No | — | |
| `permissions` | [ObjectId ref `Permission`] | No | `[]` | |
| `isSystemRole` | Boolean | No | `true` | the 8 seeded roles; `code` and `isSystemRole` are immutable for these — enforced at service layer |
| `isActive` | Boolean | No | `true` | |
| `isDeleted` / `deletedAt` / `deletedBy` | soft delete | No | | non-system roles only — system roles can never be deleted |

**Relationships:** `permissions[] → Permission`. Referenced by `User.role`.

**Indexes:** `{ code: 1 }` unique · `{ name: 1 }` unique.

**Example document**

```json
{
  "_id": "65f0a1b2c3d4e5f6a7b8c001",
  "name": "Department User",
  "code": "DEPARTMENT_USER",
  "description": "Raises requirements on behalf of their department",
  "permissions": ["65f0a1b2c3d4e5f6a7b8d001", "65f0a1b2c3d4e5f6a7b8d002"],
  "isSystemRole": true,
  "isActive": true,
  "isDeleted": false,
  "createdAt": "2025-01-01T00:00:00.000Z",
  "updatedAt": "2025-01-01T00:00:00.000Z"
}
```

---

### 5.3 Permission

**Purpose:** granular permission catalog (`module:action`), so roles can be composed/recomposed as the system grows without new enum values in code.

| Field | Type | Required | Default | Validation / Notes |
|---|---|---|---|---|
| `module` | String | Yes | — | matches a backend module name, e.g. `requirements`, `purchase-orders` |
| `action` | String | Yes | — | e.g. `create`, `read`, `update`, `delete`, `approve`, `reject` |
| `code` | String | Yes | — | unique, `` `${module}:${action}` ``, e.g. `quotations:approve` |
| `description` | String | No | — | |

**Indexes:** `{ code: 1 }` unique · `{ module: 1, action: 1 }` compound.

**Example document**

```json
{
  "_id": "65f0a1b2c3d4e5f6a7b8d002",
  "module": "requirements",
  "action": "create",
  "code": "requirements:create",
  "description": "Create a new requirement",
  "createdAt": "2025-01-01T00:00:00.000Z",
  "updatedAt": "2025-01-01T00:00:00.000Z"
}
```

---

### 5.4 Department

**Purpose:** pure organizational unit. Deliberately does **not** hold approval limits or director assignments — that configurable, business-rule-heavy data lives in `ApprovalMatrix` ([§6](#6-approval-matrix--business-logic-deep-dive)) so it can be versioned/edited independently of the department's identity.

| Field | Type | Required | Default | Validation / Notes |
|---|---|---|---|---|
| `name` | String | Yes | — | unique, trim |
| `code` | String | Yes | — | unique, uppercase, e.g. `FIN`, `IT`, `OPS` |
| `hod` | ObjectId ref `User` | No | `null` | current Head of Department — routes `Requirement` approval |
| `description` | String | No | — | |
| `isActive` | Boolean | No | `true` | |
| `isDeleted` / `deletedAt` / `deletedBy` | soft delete | No | | |

**Relationships:** `hod → User`. Referenced by `User.department`, `ApprovalMatrix.department`, `Requirement.department`, `PurchaseOrder.department` (denormalized).

**Indexes:** `{ code: 1 }` unique · `{ name: 1 }` unique · `{ isActive: 1 }`.

**Example document**

```json
{
  "_id": "65f0a1b2c3d4e5f6a7b8c101",
  "name": "Information Technology",
  "code": "IT",
  "hod": "65f0a1b2c3d4e5f6a7b8c9d5",
  "description": "IT infrastructure, software & hardware procurement",
  "isActive": true,
  "isDeleted": false,
  "createdAt": "2025-01-05T00:00:00.000Z",
  "updatedAt": "2025-01-05T00:00:00.000Z"
}
```

---

### 5.5 ApprovalMatrix

**Purpose:** the single, completely-configurable source of truth for "who approves a quotation for department X, and at what spend level does it escalate to the CEO." Full business-logic walkthrough in [§6](#6-approval-matrix--business-logic-deep-dive).

| Field | Type | Required | Default | Validation / Notes |
|---|---|---|---|---|
| `department` | ObjectId ref `Department` | Yes | — | one **active** matrix per department (enforced by partial unique index below) |
| `director1` | ObjectId ref `User` | Yes | — | must resolve to a `User` whose `role.code === 'DIRECTOR_1'` (app-layer check) |
| `director2` | ObjectId ref `User` | Yes | — | must resolve to `role.code === 'DIRECTOR_2'`; must differ from `director1` |
| `directorApprovalLimit` | Decimal128 | Yes | — | min `0`; amount ≤ this → dual-director route, amount > this → CEO route |
| `currency` | String | No | `'INR'` | ISO 4217 code |
| `isActive` | Boolean | No | `true` | exactly one active matrix per department |
| `effectiveFrom` | Date | Yes | `now` | |
| `effectiveTo` | Date \| null | No | `null` | set when superseded — keeps history without deleting |
| `remarks` | String | No | — | |
| `createdBy` / `updatedBy` | ObjectId ref `User` | Yes / No | — | must be a `SUPER_ADMIN` (app-layer check) |
| `isDeleted` / `deletedAt` / `deletedBy` | soft delete | No | | |

**Relationships:** `department → Department`, `director1 → User`, `director2 → User`.

**Indexes**

| Index | Type | Purpose |
|---|---|---|
| `{ department: 1, isActive: 1 }` | unique (partial: `isActive: true`) | exactly one active matrix per department |
| `{ director1: 1 }`, `{ director2: 1 }` | single | "which departments is this director responsible for" |
| `{ effectiveFrom: -1 }` | single | history queries |

**Example document**

```json
{
  "_id": "65f0a1b2c3d4e5f6a7b8c201",
  "department": "65f0a1b2c3d4e5f6a7b8c101",
  "director1": "65f0a1b2c3d4e5f6a7b8c301",
  "director2": "65f0a1b2c3d4e5f6a7b8c302",
  "directorApprovalLimit": "500000.00",
  "currency": "INR",
  "isActive": true,
  "effectiveFrom": "2026-01-01T00:00:00.000Z",
  "effectiveTo": null,
  "remarks": "FY2026-27 limits approved by board",
  "createdBy": "65f0a1b2c3d4e5f6a7b8c001",
  "isDeleted": false,
  "createdAt": "2025-12-20T00:00:00.000Z",
  "updatedAt": "2025-12-20T00:00:00.000Z"
}
```

---

### 5.6 Vendor (recommended addition)

> **Not in the original 21-collection list — added deliberately.** `VendorSubmissions` and `VendorDocuments` capture individual *events* (one invitation, one upload). Without a persistent `Vendor` master record, there is nowhere for `PurchaseOrder`, `Grn`, `Invoice`, and `Payment` to point that represents "this company" across repeat business — no way to enforce GSTIN uniqueness, blacklist a vendor, or answer "show every PO ever issued to this vendor." The backend scaffold already reserves a `vendors` module for exactly this. Full reasoning in [§14](#14-recommendations-before-implementation); flagging it inline here since every downstream collection references it.

| Field | Type | Required | Default | Validation / Notes |
|---|---|---|---|---|
| `vendorCode` | String | Yes | — | unique, system-generated (`VEN-000123`) |
| `companyName` | String | Yes | — | trim, indexed for search |
| `legalName` | String | No | — | |
| `gstin` | String | No | — | unique, sparse (not every vendor is GST-registered); uppercase; regex-validated GSTIN format |
| `pan` | String | No | — | uppercase, regex-validated PAN format |
| `category` | [String] | No | `[]` | free-form tags now; candidate for a `VendorCategory` master collection later (see [§14](#14-recommendations-before-implementation)) |
| `contactPersons` | [ContactPersonSubSchema] | No | `[]` | see below |
| `address` | AddressSubSchema | No | — | see below |
| `bankDetails` | BankDetailsSubSchema | No | — | `select: false`; see below |
| `msmeRegistered` | Boolean | No | `false` | |
| `rating` | Number | No | `null` | 0–5, computed from delivery/quality performance — future feature, field reserved now |
| `status` | String enum `VendorStatus` | No | `PENDING_VERIFICATION` | |
| `blacklistReason` | String | No | — | required *by application rule* when `status === 'BLACKLISTED'` |
| `onboardedVia` | ObjectId ref `VendorSubmission` | No | — | the submission that first created this record |
| `isDeleted` / `deletedAt` / `deletedBy` | soft delete | No | | |

**`ContactPersonSubSchema`:** `name` (String, required), `designation` (String), `email` (String), `phone` (String), `isPrimary` (Boolean, default `false`).

**`AddressSubSchema`:** `line1`, `line2`, `city`, `state`, `country` (default `'India'`), `pincode`.

**`BankDetailsSubSchema`:** `accountHolderName`, `accountNumber` (masked/encrypted at rest — see [§14](#14-recommendations-before-implementation)), `ifscCode`, `bankName`, `branch`.

**Relationships:** referenced by `VendorSubmission.vendor`, `VendorDocument.vendor`, `Quotation.vendor`, `PurchaseOrder.vendor`, `Grn.vendor`, `Invoice.vendor`, `Payment.vendor`.

**Indexes**

| Index | Type | Purpose |
|---|---|---|
| `{ vendorCode: 1 }` | unique | |
| `{ gstin: 1 }` | unique, sparse | prevent duplicate vendor onboarding |
| `{ companyName: 'text' }` | text | vendor search |
| `{ status: 1, isDeleted: 1 }` | compound | active/blacklisted vendor listings |

**Example document**

```json
{
  "_id": "65f0a1b2c3d4e5f6a7b8e001",
  "vendorCode": "VEN-000123",
  "companyName": "Bluewave Office Supplies Pvt Ltd",
  "legalName": "Bluewave Office Supplies Private Limited",
  "gstin": "24AAECB1234F1Z5",
  "pan": "AAECB1234F",
  "category": ["Office Supplies", "Stationery"],
  "contactPersons": [
    { "name": "Priya Mehta", "designation": "Sales Manager", "email": "priya@bluewave.example", "phone": "9820012345", "isPrimary": true }
  ],
  "address": { "line1": "204 Trade Center", "city": "Ahmedabad", "state": "Gujarat", "country": "India", "pincode": "380015" },
  "msmeRegistered": true,
  "rating": 4.2,
  "status": "ACTIVE",
  "onboardedVia": "65f0a1b2c3d4e5f6a7b8f001",
  "isDeleted": false,
  "createdAt": "2026-02-10T00:00:00.000Z",
  "updatedAt": "2026-06-01T00:00:00.000Z"
}
```

---

### 5.7 Requirement

**Purpose:** the root of a procurement cycle — a Department User's stated need, HOD-approved before it goes out for vendor quotations.

| Field | Type | Required | Default | Validation / Notes |
|---|---|---|---|---|
| `requirementNumber` | String | Yes | — | unique, system-generated (`REQ-2026-000123`) |
| `title` | String | Yes | — | maxlength 200 |
| `description` | String | No | — | |
| `department` | ObjectId ref `Department` | Yes | — | |
| `requestedBy` | ObjectId ref `User` | Yes | — | |
| `status` | String enum `RequirementStatus` | No | `DRAFT` | see [§8.1](#81-requirement-lifecycle) |
| `priority` | String enum (`LOW`,`NORMAL`,`HIGH`,`URGENT`) | No | `NORMAL` | |
| `requiredByDate` | Date | No | — | when the department needs the goods/services by |
| `estimatedBudget` | Decimal128 | No | — | department's own estimate, pre-quotation |
| `hodApproval` | ApprovalActionSubSchema | No | `{status:'PENDING'}` | see below |
| `submittedAt` | Date | No | — | set when status leaves `DRAFT` |
| `quotationValidityDays` | Number | No | `15` | how long invited vendors have to respond — copied onto each `VendorSubmission.tokenExpiresAt` |
| `selectedQuotation` | ObjectId ref `Quotation` | No | `null` | set once a winner is chosen |
| `attachments` | [AttachmentSubSchema] | No | `[]` | see [§5.16](#516-grn) for the shared sub-schema shape |
| `isDeleted` / `deletedAt` / `deletedBy` | soft delete | No | | |

**`ApprovalActionSubSchema`** (reused shape across `Requirement.hodApproval` and each entry in `Quotation.approvals`): `status` (String enum `ApprovalActionStatus`, default `PENDING`), `user` (ObjectId ref `User`), `remarks` (String), `actionedAt` (Date).

**Relationships:** `department → Department`, `requestedBy → User`, `hodApproval.user → User`, `selectedQuotation → Quotation`. Referenced by `RequirementItem.requirement`, `VendorSubmission.requirement`, `Quotation.requirement`, `QuotationComparison.requirement`, `PurchaseOrder.requirement`.

**Indexes**

| Index | Type | Purpose |
|---|---|---|
| `{ requirementNumber: 1 }` | unique | |
| `{ department: 1, status: 1, createdAt: -1 }` | compound | department's requirement list, filtered by status |
| `{ requestedBy: 1, createdAt: -1 }` | compound | "my requirements" |
| `{ status: 1, 'hodApproval.user': 1 }` | compound | HOD's pending-approval queue |

**Example document**

```json
{
  "_id": "65f0a1b2c3d4e5f6a7b8f101",
  "requirementNumber": "REQ-2026-000045",
  "title": "20x Developer Laptops",
  "description": "Replacement laptops for the platform engineering team",
  "department": "65f0a1b2c3d4e5f6a7b8c101",
  "requestedBy": "65f0a1b2c3d4e5f6a7b8c9d0",
  "status": "QUOTATION_COLLECTION",
  "priority": "HIGH",
  "requiredByDate": "2026-09-01T00:00:00.000Z",
  "estimatedBudget": "1800000.00",
  "hodApproval": {
    "status": "APPROVED",
    "user": "65f0a1b2c3d4e5f6a7b8c9d5",
    "remarks": "Approved — budgeted for Q3",
    "actionedAt": "2026-07-16T10:00:00.000Z"
  },
  "submittedAt": "2026-07-15T09:00:00.000Z",
  "quotationValidityDays": 15,
  "selectedQuotation": null,
  "attachments": [],
  "isDeleted": false,
  "createdAt": "2026-07-15T08:45:00.000Z",
  "updatedAt": "2026-07-16T10:00:00.000Z"
}
```

---

### 5.8 RequirementItem

**Purpose:** individual line items of a `Requirement` — a separate collection (not embedded) so downstream `QuotationItem`/`PurchaseOrderItem` records can reference a specific line precisely, and so item-level spend can be reported on independently of its parent requirement.

| Field | Type | Required | Default | Validation / Notes |
|---|---|---|---|---|
| `requirement` | ObjectId ref `Requirement` | Yes | — | |
| `itemName` | String | Yes | — | |
| `description` | String | No | — | |
| `category` | String | No | — | free-form now, see [§14](#14-recommendations-before-implementation) |
| `quantity` | Number | Yes | — | min `1` |
| `unit` | String | Yes | — | e.g. `Nos`, `Kg`, `Litres`, `Hours` |
| `estimatedUnitPrice` | Decimal128 | No | — | |
| `specifications` | Mixed (Map) | No | `{}` | flexible key/value attributes, e.g. `{ "ram": "32GB", "warranty": "3 years" }` |

**Immutability rule:** items may be freely added/edited/hard-deleted while the parent `Requirement.status === 'DRAFT'`. Once submitted, items become append-only (no edits/deletes) — enforced at the service layer, not by the schema.

**Relationships:** `requirement → Requirement`. Referenced by `QuotationItem.requirementItem`.

**Indexes:** `{ requirement: 1 }` · `{ requirement: 1, category: 1 }`.

**Example document**

```json
{
  "_id": "65f0a1b2c3d4e5f6a7b8f102",
  "requirement": "65f0a1b2c3d4e5f6a7b8f101",
  "itemName": "Laptop — 16GB RAM / 512GB SSD",
  "category": "IT Hardware",
  "quantity": 20,
  "unit": "Nos",
  "estimatedUnitPrice": "90000.00",
  "specifications": { "ram": "16GB", "storage": "512GB SSD", "warranty": "3 years onsite" },
  "createdAt": "2026-07-15T08:45:00.000Z",
  "updatedAt": "2026-07-15T08:45:00.000Z"
}
```

---

### 5.9 VendorSubmission

**Purpose:** tracks one secure-link invitation end-to-end — this *is* the mechanism by which a login-less vendor participates. Full design discussion in [§7](#7-vendor-secure-link-flow--design-deep-dive).

| Field | Type | Required | Default | Validation / Notes |
|---|---|---|---|---|
| `requirement` | ObjectId ref `Requirement` | Yes | — | |
| `vendor` | ObjectId ref `Vendor` | No | `null` | `null` until the vendor is identified (existing match or new record created on submit) |
| `tokenHash` | String | Yes | — | unique; SHA-256 of the raw token — **the raw token is never stored**, only ever emailed/messaged to the vendor and compared by hash |
| `tokenExpiresAt` | Date | Yes | — | copied from `Requirement.quotationValidityDays` at invite time |
| `status` | String enum `VendorSubmissionStatus` | No | `LINK_SENT` | |
| `invitedBy` | ObjectId ref `User` | Yes | — | |
| `invitedAt` | Date | No | `now` | |
| `contactName` | String | No | — | pre-fill for the vendor form |
| `contactEmail` | String | Yes | — | |
| `contactPhone` | String | No | — | |
| `linkOpenedAt` | Date | No | `null` | |
| `submittedAt` | Date | No | `null` | |
| `submissionIp` | String | No | — | captured at submit time, for abuse/audit |
| `quotation` | ObjectId ref `Quotation` | No | `null` | set once the submission is converted |
| `remarks` | String | No | — | |

**No soft delete** — `REVOKED` status covers "cancelled invitation"; the record itself is audit-relevant and permanent. **No TTL index** despite having an expiry field — see [§7](#7-vendor-secure-link-flow--design-deep-dive) for why.

**Relationships:** `requirement → Requirement`, `vendor → Vendor`, `invitedBy → User`, `quotation → Quotation`. Referenced by `VendorDocument.vendorSubmission`.

**Indexes**

| Index | Type | Purpose |
|---|---|---|
| `{ tokenHash: 1 }` | unique | the only lookup the public vendor-portal endpoint performs |
| `{ requirement: 1, status: 1 }` | compound | "who's responded for this requirement" |
| `{ vendor: 1, createdAt: -1 }` | compound | vendor submission history |
| `{ status: 1, tokenExpiresAt: 1 }` | compound | scheduled job that flips `LINK_SENT`/`IN_PROGRESS` → `EXPIRED` |

**Example document**

```json
{
  "_id": "65f0a1b2c3d4e5f6a7b8f001",
  "requirement": "65f0a1b2c3d4e5f6a7b8f101",
  "vendor": "65f0a1b2c3d4e5f6a7b8e001",
  "tokenHash": "9f86d081884c7d659a2feaa0c55ad015a3bf4f1b2b0b822cd15d6c15b0f00a1",
  "tokenExpiresAt": "2026-07-30T23:59:59.000Z",
  "status": "SUBMITTED",
  "invitedBy": "65f0a1b2c3d4e5f6a7b8c9d0",
  "invitedAt": "2026-07-15T09:10:00.000Z",
  "contactName": "Priya Mehta",
  "contactEmail": "priya@bluewave.example",
  "contactPhone": "9820012345",
  "linkOpenedAt": "2026-07-16T11:00:00.000Z",
  "submittedAt": "2026-07-16T11:20:00.000Z",
  "submissionIp": "203.0.113.42",
  "quotation": "65f0a1b2c3d4e5f6a7b8f201",
  "createdAt": "2026-07-15T09:10:00.000Z",
  "updatedAt": "2026-07-16T11:20:00.000Z"
}
```

---

### 5.10 VendorDocument

**Purpose:** files a vendor uploads through the secure link (GST certificate, cancelled cheque, ISO certs, etc.), kept against the persistent `Vendor` so they don't need re-uploading on every future submission.

| Field | Type | Required | Default | Validation / Notes |
|---|---|---|---|---|
| `vendor` | ObjectId ref `Vendor` | Yes | — | |
| `vendorSubmission` | ObjectId ref `VendorSubmission` | No | `null` | which invitation this was uploaded during, if any |
| `documentType` | String enum `DocumentType` | Yes | — | |
| `fileName` | String | Yes | — | original filename |
| `filePath` | String | Yes | — | storage path/key (local `UPLOAD_PATH` now, object-storage key later — see [§13](#13-future-scalability)) |
| `mimeType` | String | Yes | — | |
| `fileSizeBytes` | Number | Yes | — | |
| `expiryDate` | Date | No | — | for documents that expire (e.g. ISO certification) |
| `verifiedBy` | ObjectId ref `User` | No | `null` | internal staff who checked the document |
| `verifiedAt` | Date | No | `null` | |
| `isDeleted` / `deletedAt` / `deletedBy` | soft delete | No | | e.g. wrong file uploaded |

**Relationships:** `vendor → Vendor`, `vendorSubmission → VendorSubmission`, `verifiedBy → User`.

**Indexes:** `{ vendor: 1, documentType: 1 }` compound · `{ vendorSubmission: 1 }`.

**Example document**

```json
{
  "_id": "65f0a1b2c3d4e5f6a7b8e101",
  "vendor": "65f0a1b2c3d4e5f6a7b8e001",
  "vendorSubmission": "65f0a1b2c3d4e5f6a7b8f001",
  "documentType": "GST_CERTIFICATE",
  "fileName": "gst-certificate.pdf",
  "filePath": "uploads/vendors/65f0a1b2c3d4e5f6a7b8e001/gst-certificate.pdf",
  "mimeType": "application/pdf",
  "fileSizeBytes": 245678,
  "verifiedBy": null,
  "verifiedAt": null,
  "isDeleted": false,
  "createdAt": "2026-07-16T11:15:00.000Z",
  "updatedAt": "2026-07-16T11:15:00.000Z"
}
```

---

### 5.11 Quotation

**Purpose:** a vendor's formal priced response to a `Requirement`, and the document the entire approval workflow revolves around. Full approval-logic walkthrough in [§6](#6-approval-matrix--business-logic-deep-dive).

| Field | Type | Required | Default | Validation / Notes |
|---|---|---|---|---|
| `requirement` | ObjectId ref `Requirement` | Yes | — | |
| `vendor` | ObjectId ref `Vendor` | Yes | — | |
| `vendorSubmission` | ObjectId ref `VendorSubmission` | Yes | — | the invitation this came from |
| `quotationReferenceNumber` | String | No | — | vendor's own reference, free text |
| `totalAmount` | Decimal128 | Yes | — | sum of `QuotationItem.totalPrice` — drives approval routing |
| `currency` | String | No | `'INR'` | |
| `validUntil` | Date | No | — | vendor-stated validity |
| `deliveryTimelineDays` | Number | No | — | |
| `paymentTerms` | String | No | — | |
| `status` | String enum `QuotationStatus` | No | `SUBMITTED` | see [§8.2](#82-quotation-lifecycle) |
| `approvalRoute` | String enum `ApprovalRoute` | No | `null` | set when routed for approval — see [§6](#6-approval-matrix--business-logic-deep-dive) |
| `approvalMatrixSnapshot` | ApprovalMatrixSnapshotSubSchema | No | `null` | see below — captured at routing time, immutable afterwards |
| `approvals` | ApprovalsSubSchema | No | `{}` | see below |
| `pendingApproverIds` | [ObjectId ref `User`] | No | `[]` | **denormalized** — whichever of director1/director2/CEO still owe a decision; powers the "pending my approval" dashboard query without traversing `approvals` |
| `finalApprovalStatus` | String enum `ApprovalActionStatus` | No | `PENDING` | |
| `attachments` | [AttachmentSubSchema] | No | `[]` | |
| `isDeleted` / `deletedAt` / `deletedBy` | soft delete | No | | |

**`ApprovalMatrixSnapshotSubSchema`:** `approvalMatrix` (ObjectId ref `ApprovalMatrix`), `directorApprovalLimit` (Decimal128), `director1` (ObjectId ref `User`), `director2` (ObjectId ref `User`), `capturedAt` (Date). Copied verbatim from the active `ApprovalMatrix` the moment this quotation is routed for approval — later edits to `ApprovalMatrix` must never change this quotation's routing retroactively.

**`ApprovalsSubSchema`:** `director1` (ApprovalActionSubSchema, [§5.7](#57-requirement)), `director2` (ApprovalActionSubSchema), `ceo` (ApprovalActionSubSchema) — only the relevant branch is populated per `approvalRoute`.

**Relationships:** `requirement → Requirement`, `vendor → Vendor`, `vendorSubmission → VendorSubmission`, `approvalMatrixSnapshot.approvalMatrix → ApprovalMatrix`, all approval `user` fields `→ User`. Referenced by `QuotationItem.quotation`, `QuotationComparison.quotations[]`, `PurchaseOrder.quotation`.

**Indexes**

| Index | Type | Purpose |
|---|---|---|
| `{ requirement: 1, status: 1 }` | compound | comparison screen: all quotations for a requirement |
| `{ vendor: 1, createdAt: -1 }` | compound | vendor quotation history |
| `{ pendingApproverIds: 1, status: 1 }` | compound | a director/CEO's "pending my approval" list |
| `{ vendorSubmission: 1 }` | unique | one quotation per submission |

**Example document**

```json
{
  "_id": "65f0a1b2c3d4e5f6a7b8f201",
  "requirement": "65f0a1b2c3d4e5f6a7b8f101",
  "vendor": "65f0a1b2c3d4e5f6a7b8e001",
  "vendorSubmission": "65f0a1b2c3d4e5f6a7b8f001",
  "totalAmount": "1750000.00",
  "currency": "INR",
  "validUntil": "2026-08-15T00:00:00.000Z",
  "deliveryTimelineDays": 14,
  "paymentTerms": "50% advance, 50% on delivery",
  "status": "PENDING_DIRECTOR_APPROVAL",
  "approvalRoute": "DIRECTOR",
  "approvalMatrixSnapshot": {
    "approvalMatrix": "65f0a1b2c3d4e5f6a7b8c201",
    "directorApprovalLimit": "500000.00",
    "director1": "65f0a1b2c3d4e5f6a7b8c301",
    "director2": "65f0a1b2c3d4e5f6a7b8c302",
    "capturedAt": "2026-07-20T10:00:00.000Z"
  },
  "approvals": {
    "director1": { "status": "PENDING", "user": "65f0a1b2c3d4e5f6a7b8c301", "actionedAt": null },
    "director2": { "status": "PENDING", "user": "65f0a1b2c3d4e5f6a7b8c302", "actionedAt": null }
  },
  "pendingApproverIds": ["65f0a1b2c3d4e5f6a7b8c301", "65f0a1b2c3d4e5f6a7b8c302"],
  "finalApprovalStatus": "PENDING",
  "isDeleted": false,
  "createdAt": "2026-07-16T11:20:00.000Z",
  "updatedAt": "2026-07-20T10:00:00.000Z"
}
```

> Note this example's `totalAmount` (₹17,50,000) exceeds the department's `directorApprovalLimit` (₹5,00,000) shown in [§5.5](#55-approvalmatrix) — it should actually route `CEO`, not `DIRECTOR`. Left as-is deliberately: see the routing walkthrough in [§6](#6-approval-matrix--business-logic-deep-dive), which uses this exact pair of numbers to illustrate both branches.

---

### 5.12 QuotationItem

**Purpose:** a vendor's priced response to one specific `RequirementItem`.

| Field | Type | Required | Default | Validation / Notes |
|---|---|---|---|---|
| `quotation` | ObjectId ref `Quotation` | Yes | — | |
| `requirementItem` | ObjectId ref `RequirementItem` | Yes | — | which line this quotes against |
| `itemName` | String | Yes | — | denormalized snapshot (vendor may phrase it differently than the requirement) |
| `quantity` | Number | Yes | — | min `1`; should not exceed `RequirementItem.quantity` (app-layer check) |
| `unit` | String | Yes | — | |
| `unitPrice` | Decimal128 | Yes | — | min `0` |
| `taxRate` | Number | No | `0` | percentage |
| `taxAmount` | Decimal128 | No | `0` | |
| `totalPrice` | Decimal128 | Yes | — | `= quantity × unitPrice + taxAmount` (app-layer computed, validated on save) |
| `deliveryDays` | Number | No | — | item-specific lead time, if different from the quotation-level default |
| `remarks` | String | No | — | |

**Relationships:** `quotation → Quotation`, `requirementItem → RequirementItem`. Referenced by `PurchaseOrderItem.quotationItem`.

**Indexes:** `{ quotation: 1 }` · `{ requirementItem: 1 }` (cross-vendor price comparison for one line item).

**Example document**

```json
{
  "_id": "65f0a1b2c3d4e5f6a7b8f202",
  "quotation": "65f0a1b2c3d4e5f6a7b8f201",
  "requirementItem": "65f0a1b2c3d4e5f6a7b8f102",
  "itemName": "Laptop — 16GB RAM / 512GB SSD",
  "quantity": 20,
  "unit": "Nos",
  "unitPrice": "85000.00",
  "taxRate": 18,
  "taxAmount": "306000.00",
  "totalPrice": "1996000.00",
  "deliveryDays": 14,
  "createdAt": "2026-07-16T11:20:00.000Z",
  "updatedAt": "2026-07-16T11:20:00.000Z"
}
```

---

### 5.13 QuotationComparison

**Purpose:** an explicit, auditable record of *how* a winning quotation was chosen — not derived on-the-fly, so the reasoning behind a procurement decision survives even if the underlying quotations are later modified in status.

| Field | Type | Required | Default | Validation / Notes |
|---|---|---|---|---|
| `requirement` | ObjectId ref `Requirement` | Yes | — | one comparison record per requirement (unique) |
| `quotations` | [ObjectId ref `Quotation`] | Yes | — | every quotation considered |
| `criteria` | [CriterionSubSchema] | No | `[]` | see below — the weighted scoring rubric used |
| `scores` | [ScoreEntrySubSchema] | No | `[]` | one entry per `(quotation, criterion)` pair |
| `recommendedQuotation` | ObjectId ref `Quotation` | No | `null` | the comparer's recommendation |
| `finalDecision` | ObjectId ref `Quotation` | No | `null` | what was actually selected (may differ from the recommendation, with `decisionRemarks` explaining why) |
| `decisionRemarks` | String | No | — | |
| `comparedBy` | ObjectId ref `User` | Yes | — | |
| `comparedAt` | Date | No | `now` | |

**`CriterionSubSchema`:** `name` (String, e.g. `"Price"`, `"Delivery Time"`, `"Vendor Rating"`), `weight` (Number, percentage, all criteria for one comparison should sum to 100 — app-layer validated).

**`ScoreEntrySubSchema`:** `quotation` (ObjectId ref `Quotation`), `criterion` (String, matches a `criteria[].name`), `score` (Number, 0–10), `remarks` (String).

**Relationships:** `requirement → Requirement`, `quotations[] → Quotation`, `recommendedQuotation → Quotation`, `finalDecision → Quotation`, `comparedBy → User`.

**Indexes:** `{ requirement: 1 }` unique.

**Example document**

```json
{
  "_id": "65f0a1b2c3d4e5f6a7b8f301",
  "requirement": "65f0a1b2c3d4e5f6a7b8f101",
  "quotations": ["65f0a1b2c3d4e5f6a7b8f201", "65f0a1b2c3d4e5f6a7b8f205"],
  "criteria": [
    { "name": "Price", "weight": 50 },
    { "name": "Delivery Time", "weight": 30 },
    { "name": "Vendor Rating", "weight": 20 }
  ],
  "scores": [
    { "quotation": "65f0a1b2c3d4e5f6a7b8f201", "criterion": "Price", "score": 8, "remarks": "Competitive" },
    { "quotation": "65f0a1b2c3d4e5f6a7b8f201", "criterion": "Delivery Time", "score": 9, "remarks": "14 days" },
    { "quotation": "65f0a1b2c3d4e5f6a7b8f201", "criterion": "Vendor Rating", "score": 8, "remarks": "4.2/5" }
  ],
  "recommendedQuotation": "65f0a1b2c3d4e5f6a7b8f201",
  "finalDecision": "65f0a1b2c3d4e5f6a7b8f201",
  "comparedBy": "65f0a1b2c3d4e5f6a7b8c9d0",
  "comparedAt": "2026-07-20T09:30:00.000Z",
  "createdAt": "2026-07-20T09:30:00.000Z",
  "updatedAt": "2026-07-20T09:30:00.000Z"
}
```

---

### 5.14 PurchaseOrder

**Purpose:** the formal order sent to the winning vendor once their `Quotation` is approved.

| Field | Type | Required | Default | Validation / Notes |
|---|---|---|---|---|
| `poNumber` | String | Yes | — | unique, system-generated (`PO-2026-000045`) |
| `quotation` | ObjectId ref `Quotation` | Yes | — | unique — one PO per quotation |
| `requirement` | ObjectId ref `Requirement` | Yes | — | denormalized for direct lookup |
| `vendor` | ObjectId ref `Vendor` | Yes | — | |
| `department` | ObjectId ref `Department` | Yes | — | denormalized |
| `totalAmount` | Decimal128 | Yes | — | = `quotation.totalAmount` at issue time |
| `currency` | String | No | `'INR'` | |
| `status` | String enum `PurchaseOrderStatus` | No | `DRAFT` | |
| `deliveryAddress` | String | No | — | |
| `expectedDeliveryDate` | Date | No | — | |
| `termsAndConditions` | String | No | — | |
| `issuedAt` | Date | No | `null` | |
| `acknowledgedAt` | Date | No | `null` | vendor acknowledgement, captured via the same secure-link mechanism |
| `createdBy` | ObjectId ref `User` | Yes | — | |
| `attachments` | [AttachmentSubSchema] | No | `[]` | generated PO PDF |
| `isDeleted` / `deletedAt` / `deletedBy` | soft delete | No | | |

**Relationships:** `quotation → Quotation`, `requirement → Requirement`, `vendor → Vendor`, `department → Department`, `createdBy → User`. Referenced by `PurchaseOrderItem.purchaseOrder`, `Grn.purchaseOrder`, `Invoice.purchaseOrder`.

**Indexes**

| Index | Type | Purpose |
|---|---|---|
| `{ poNumber: 1 }` | unique | |
| `{ quotation: 1 }` | unique | |
| `{ vendor: 1, status: 1 }` | compound | vendor's open POs |
| `{ department: 1, status: 1, createdAt: -1 }` | compound | department PO listing |

**Example document**

```json
{
  "_id": "65f0a1b2c3d4e5f6a7b8f401",
  "poNumber": "PO-2026-000045",
  "quotation": "65f0a1b2c3d4e5f6a7b8f201",
  "requirement": "65f0a1b2c3d4e5f6a7b8f101",
  "vendor": "65f0a1b2c3d4e5f6a7b8e001",
  "department": "65f0a1b2c3d4e5f6a7b8c101",
  "totalAmount": "1996000.00",
  "currency": "INR",
  "status": "ISSUED",
  "expectedDeliveryDate": "2026-08-05T00:00:00.000Z",
  "issuedAt": "2026-07-21T00:00:00.000Z",
  "acknowledgedAt": null,
  "createdBy": "65f0a1b2c3d4e5f6a7b8c001",
  "attachments": [],
  "isDeleted": false,
  "createdAt": "2026-07-21T00:00:00.000Z",
  "updatedAt": "2026-07-21T00:00:00.000Z"
}
```

---

### 5.15 PurchaseOrderItem

**Purpose:** line items of a `PurchaseOrder`, and the record against which receipt (`Grn`) is tracked quantity-by-quantity.

| Field | Type | Required | Default | Validation / Notes |
|---|---|---|---|---|
| `purchaseOrder` | ObjectId ref `PurchaseOrder` | Yes | — | |
| `quotationItem` | ObjectId ref `QuotationItem` | Yes | — | |
| `requirementItem` | ObjectId ref `RequirementItem` | Yes | — | denormalized for direct traceability without a second hop |
| `itemName` | String | Yes | — | |
| `quantity` | Number | Yes | — | ordered quantity |
| `unit` | String | Yes | — | |
| `unitPrice` | Decimal128 | Yes | — | |
| `totalPrice` | Decimal128 | Yes | — | |
| `receivedQuantity` | Number | No | `0` | running total, incremented as `Grn`s are recorded against this item |
| `pendingQuantity` | Number | No | `= quantity` | `= quantity − receivedQuantity`, kept in sync on every `Grn` |

**Relationships:** `purchaseOrder → PurchaseOrder`, `quotationItem → QuotationItem`, `requirementItem → RequirementItem`. Referenced by `Grn.items[].purchaseOrderItem`, `Invoice.items[].purchaseOrderItem`.

**Indexes:** `{ purchaseOrder: 1 }` · `{ quotationItem: 1 }`.

**Example document**

```json
{
  "_id": "65f0a1b2c3d4e5f6a7b8f402",
  "purchaseOrder": "65f0a1b2c3d4e5f6a7b8f401",
  "quotationItem": "65f0a1b2c3d4e5f6a7b8f202",
  "requirementItem": "65f0a1b2c3d4e5f6a7b8f102",
  "itemName": "Laptop — 16GB RAM / 512GB SSD",
  "quantity": 20,
  "unit": "Nos",
  "unitPrice": "85000.00",
  "totalPrice": "1996000.00",
  "receivedQuantity": 0,
  "pendingQuantity": 20,
  "createdAt": "2026-07-21T00:00:00.000Z",
  "updatedAt": "2026-07-21T00:00:00.000Z"
}
```

---

### 5.16 Grn

**Purpose:** Goods Receipt Note — confirms physical delivery against a `PurchaseOrder`, possibly partial. Line items are embedded here (not a separate `GrnItem` collection, since none was requested and nothing downstream needs to reference an individual GRN line directly).

| Field | Type | Required | Default | Validation / Notes |
|---|---|---|---|---|
| `grnNumber` | String | Yes | — | unique, system-generated (`GRN-2026-000091`) |
| `purchaseOrder` | ObjectId ref `PurchaseOrder` | Yes | — | |
| `vendor` | ObjectId ref `Vendor` | Yes | — | denormalized |
| `department` | ObjectId ref `Department` | Yes | — | denormalized |
| `receivedBy` | ObjectId ref `User` | Yes | — | |
| `receivedDate` | Date | Yes | — | |
| `items` | [GrnItemSubSchema] | Yes | — | see below, min length 1 |
| `status` | String enum `GrnStatus` | No | `DRAFT` | |
| `verifiedBy` | ObjectId ref `User` | No | `null` | |
| `verifiedAt` | Date | No | `null` | |
| `attachments` | [AttachmentSubSchema] | No | `[]` | delivery photos, signed challan |
| `remarks` | String | No | — | |
| `isFullyReceived` | Boolean | No | `false` | computed: whether this GRN, combined with prior ones, completes the PO |
| `isDeleted` / `deletedAt` / `deletedBy` | soft delete | No | | |

**`GrnItemSubSchema`:** `purchaseOrderItem` (ObjectId ref `PurchaseOrderItem`, required), `orderedQuantity` (Number, snapshot), `receivedQuantity` (Number, required, min `0`), `acceptedQuantity` (Number, required, min `0`, `≤ receivedQuantity`), `rejectedQuantity` (Number, default `0`, `= receivedQuantity − acceptedQuantity`), `rejectionReason` (String, required *if* `rejectedQuantity > 0`), `unit` (String), `condition` (String enum `ItemCondition`, default `GOOD`), `remarks` (String).

**`AttachmentSubSchema`** (reused across `Requirement`, `PurchaseOrder`, `Grn`, `Invoice`, `Payment`): `fileName` (String), `filePath` (String), `mimeType` (String), `fileSizeBytes` (Number), `uploadedBy` (ObjectId ref `User`), `uploadedAt` (Date, default `now`).

**Relationships:** `purchaseOrder → PurchaseOrder`, `vendor → Vendor`, `department → Department`, `receivedBy → User`, `verifiedBy → User`, `items[].purchaseOrderItem → PurchaseOrderItem`. Referenced by `Invoice.grns[]`.

**Indexes**

| Index | Type | Purpose |
|---|---|---|
| `{ grnNumber: 1 }` | unique | |
| `{ purchaseOrder: 1 }` | single | all GRNs for a PO (partial deliveries) |
| `{ vendor: 1, receivedDate: -1 }` | compound | vendor delivery history |
| `{ status: 1 }` | single | pending-verification queue |

**Example document**

```json
{
  "_id": "65f0a1b2c3d4e5f6a7b8f501",
  "grnNumber": "GRN-2026-000091",
  "purchaseOrder": "65f0a1b2c3d4e5f6a7b8f401",
  "vendor": "65f0a1b2c3d4e5f6a7b8e001",
  "department": "65f0a1b2c3d4e5f6a7b8c101",
  "receivedBy": "65f0a1b2c3d4e5f6a7b8c9d0",
  "receivedDate": "2026-08-04T00:00:00.000Z",
  "items": [
    {
      "purchaseOrderItem": "65f0a1b2c3d4e5f6a7b8f402",
      "orderedQuantity": 20,
      "receivedQuantity": 20,
      "acceptedQuantity": 19,
      "rejectedQuantity": 1,
      "rejectionReason": "One unit had a cracked screen on arrival",
      "unit": "Nos",
      "condition": "PARTIAL_DAMAGE"
    }
  ],
  "status": "VERIFIED",
  "verifiedBy": "65f0a1b2c3d4e5f6a7b8c9d0",
  "verifiedAt": "2026-08-04T15:00:00.000Z",
  "isFullyReceived": true,
  "isDeleted": false,
  "createdAt": "2026-08-04T14:00:00.000Z",
  "updatedAt": "2026-08-04T15:00:00.000Z"
}
```

---

### 5.17 Invoice

**Purpose:** vendor's bill against a `PurchaseOrder`, verified by Accounts via a 3-way match (PO ↔ GRN ↔ Invoice) before payment is authorized.

| Field | Type | Required | Default | Validation / Notes |
|---|---|---|---|---|
| `invoiceNumber` | String | Yes | — | unique, system-generated (`INV-2026-000210`) |
| `vendorInvoiceNumber` | String | Yes | — | the vendor's own invoice number |
| `purchaseOrder` | ObjectId ref `PurchaseOrder` | Yes | — | |
| `grns` | [ObjectId ref `Grn`] | No | `[]` | supporting deliveries this invoice covers |
| `vendor` | ObjectId ref `Vendor` | Yes | — | |
| `department` | ObjectId ref `Department` | Yes | — | denormalized |
| `invoiceDate` | Date | Yes | — | |
| `dueDate` | Date | Yes | — | must be `≥ invoiceDate` |
| `items` | [InvoiceItemSubSchema] | Yes | — | see below |
| `subtotal` | Decimal128 | Yes | — | |
| `totalTax` | Decimal128 | No | `0` | |
| `totalAmount` | Decimal128 | Yes | — | `= subtotal + totalTax` |
| `amountPaid` | Decimal128 | No | `0` | running total, updated as `Payment`s are recorded |
| `amountDue` | Decimal128 | No | `= totalAmount` | `= totalAmount − amountPaid`, kept in sync |
| `currency` | String | No | `'INR'` | |
| `status` | String enum `InvoiceStatus` | No | `SUBMITTED` | |
| `submittedVia` | ObjectId ref `VendorSubmission` | No | `null` | if submitted through a secure link rather than manually entered by Accounts |
| `verifiedBy` | ObjectId ref `User` | No | `null` | |
| `verifiedAt` | Date | No | `null` | |
| `disputeReason` | String | No | — | required *if* `status === 'DISPUTED'` |
| `attachments` | [AttachmentSubSchema] | No | `[]` | invoice PDF |
| `isDeleted` / `deletedAt` / `deletedBy` | soft delete | No | | |

**`InvoiceItemSubSchema`:** `purchaseOrderItem` (ObjectId ref `PurchaseOrderItem`), `itemName` (String), `quantity` (Number), `unitPrice` (Decimal128), `taxRate` (Number), `taxAmount` (Decimal128), `totalPrice` (Decimal128).

**Relationships:** `purchaseOrder → PurchaseOrder`, `grns[] → Grn`, `vendor → Vendor`, `department → Department`, `submittedVia → VendorSubmission`, `verifiedBy → User`, `items[].purchaseOrderItem → PurchaseOrderItem`. Referenced by `Payment.invoice`.

**Indexes**

| Index | Type | Purpose |
|---|---|---|
| `{ invoiceNumber: 1 }` | unique | |
| `{ vendor: 1, vendorInvoiceNumber: 1 }` | unique compound | prevents the same vendor invoice being submitted twice |
| `{ purchaseOrder: 1 }` | single | all invoices against a PO |
| `{ status: 1, dueDate: 1 }` | compound | overdue/upcoming-payment dashboards |

**Example document**

```json
{
  "_id": "65f0a1b2c3d4e5f6a7b8f601",
  "invoiceNumber": "INV-2026-000210",
  "vendorInvoiceNumber": "BW/2026-27/00045",
  "purchaseOrder": "65f0a1b2c3d4e5f6a7b8f401",
  "grns": ["65f0a1b2c3d4e5f6a7b8f501"],
  "vendor": "65f0a1b2c3d4e5f6a7b8e001",
  "department": "65f0a1b2c3d4e5f6a7b8c101",
  "invoiceDate": "2026-08-05T00:00:00.000Z",
  "dueDate": "2026-09-04T00:00:00.000Z",
  "items": [
    {
      "purchaseOrderItem": "65f0a1b2c3d4e5f6a7b8f402",
      "itemName": "Laptop — 16GB RAM / 512GB SSD",
      "quantity": 19,
      "unitPrice": "85000.00",
      "taxRate": 18,
      "taxAmount": "290700.00",
      "totalPrice": "1896200.00"
    }
  ],
  "subtotal": "1615000.00",
  "totalTax": "290700.00",
  "totalAmount": "1896200.00",
  "amountPaid": "0.00",
  "amountDue": "1896200.00",
  "currency": "INR",
  "status": "PENDING_VERIFICATION",
  "isDeleted": false,
  "createdAt": "2026-08-05T10:00:00.000Z",
  "updatedAt": "2026-08-05T10:00:00.000Z"
}
```

---

### 5.18 Payment

**Purpose:** Payment Department's record of money actually sent against an `Invoice`. Supports partial payments (multiple `Payment` documents per `Invoice`).

| Field | Type | Required | Default | Validation / Notes |
|---|---|---|---|---|
| `paymentNumber` | String | Yes | — | unique, system-generated (`PAY-2026-000188`) |
| `invoice` | ObjectId ref `Invoice` | Yes | — | |
| `vendor` | ObjectId ref `Vendor` | Yes | — | denormalized |
| `purchaseOrder` | ObjectId ref `PurchaseOrder` | No | — | denormalized |
| `amount` | Decimal128 | Yes | — | min `0`; `≤ invoice.amountDue` at time of creation (app-layer check) |
| `currency` | String | No | `'INR'` | |
| `paymentMethod` | String enum `PaymentMethod` | Yes | — | |
| `transactionReference` | String | No | — | bank UTR / cheque number |
| `paymentDate` | Date | Yes | — | |
| `status` | String enum `PaymentStatus` | No | `PENDING` | |
| `processedBy` | ObjectId ref `User` | Yes | — | |
| `remarks` | String | No | — | |
| `attachments` | [AttachmentSubSchema] | No | `[]` | payment proof/receipt |
| `isDeleted` / `deletedAt` / `deletedBy` | soft delete | No | | |

**Relationships:** `invoice → Invoice`, `vendor → Vendor`, `purchaseOrder → PurchaseOrder`, `processedBy → User`.

**Indexes**

| Index | Type | Purpose |
|---|---|---|
| `{ paymentNumber: 1 }` | unique | |
| `{ invoice: 1 }` | single | all payments against an invoice |
| `{ vendor: 1, paymentDate: -1 }` | compound | vendor payment history |
| `{ status: 1 }` | single | pending-processing queue |

**Example document**

```json
{
  "_id": "65f0a1b2c3d4e5f6a7b8f701",
  "paymentNumber": "PAY-2026-000188",
  "invoice": "65f0a1b2c3d4e5f6a7b8f601",
  "vendor": "65f0a1b2c3d4e5f6a7b8e001",
  "purchaseOrder": "65f0a1b2c3d4e5f6a7b8f401",
  "amount": "1896200.00",
  "currency": "INR",
  "paymentMethod": "NEFT",
  "transactionReference": "UTR2026090412345",
  "paymentDate": "2026-09-04T00:00:00.000Z",
  "status": "COMPLETED",
  "processedBy": "65f0a1b2c3d4e5f6a7b8c9e0",
  "isDeleted": false,
  "createdAt": "2026-09-04T11:00:00.000Z",
  "updatedAt": "2026-09-04T11:05:00.000Z"
}
```

---

### 5.19 Notification

**Purpose:** in-app + multi-channel notification feed for internal users.

| Field | Type | Required | Default | Validation / Notes |
|---|---|---|---|---|
| `recipient` | ObjectId ref `User` | Yes | — | |
| `type` | String enum `NotificationType` | Yes | — | |
| `title` | String | Yes | — | |
| `message` | String | Yes | — | |
| `relatedEntityType` | String enum `EntityType` | No | — | see [§2.6](#26-polymorphic-references) |
| `relatedEntityId` | ObjectId (`refPath: 'relatedEntityType'`) | No | — | |
| `channels` | [String enum `NotificationChannel`] | No | `['IN_APP']` | |
| `deliveryStatus` | Mixed | No | `{}` | per-channel status, e.g. `{ email: { status: 'SENT', sentAt } }` — free-form since channel set grows over time |
| `priority` | String enum `NotificationPriority` | No | `NORMAL` | |
| `isRead` | Boolean | No | `false` | |
| `readAt` | Date | No | `null` | |
| `isArchived` | Boolean | No | `false` | user-dismissed — distinct from the audit-relevant soft-delete pattern used elsewhere |

**Relationships:** `recipient → User`, `relatedEntityId → (polymorphic)`.

**Indexes:** `{ recipient: 1, isRead: 1, createdAt: -1 }` compound (the primary "my notifications" query) · `{ relatedEntityType: 1, relatedEntityId: 1 }` compound.

**Example document**

```json
{
  "_id": "65f0a1b2c3d4e5f6a7b8f801",
  "recipient": "65f0a1b2c3d4e5f6a7b8c301",
  "type": "QUOTATION_APPROVAL_PENDING",
  "title": "Approval needed",
  "message": "Quotation for REQ-2026-000045 (₹19,96,000) is awaiting your approval.",
  "relatedEntityType": "Quotation",
  "relatedEntityId": "65f0a1b2c3d4e5f6a7b8f201",
  "channels": ["IN_APP", "EMAIL"],
  "deliveryStatus": { "email": { "status": "SENT", "sentAt": "2026-07-20T10:00:05.000Z" } },
  "priority": "HIGH",
  "isRead": false,
  "isArchived": false,
  "createdAt": "2026-07-20T10:00:00.000Z",
  "updatedAt": "2026-07-20T10:00:05.000Z"
}
```

---

### 5.20 ActivityLog

**Purpose:** human-readable timeline/feed entries for an entity's detail screen — "what happened, in plain language." Append-only. See [§10](#10-audit--timeline-strategy) for how this differs from `AuditLog`.

| Field | Type | Required | Default | Validation / Notes |
|---|---|---|---|---|
| `entityType` | String enum `EntityType` | Yes | — | |
| `entityId` | ObjectId (`refPath: 'entityType'`) | Yes | — | |
| `action` | String enum `ActivityAction` | Yes | — | |
| `description` | String | Yes | — | pre-rendered human-readable text, e.g. `"Rahul Sharma approved Quotation for REQ-2026-000045"` — rendered at write time so historical entries never break if a name changes later |
| `performedBy` | ObjectId ref `User` | No | `null` | `null` for system-triggered events |
| `metadata` | Mixed | No | `{}` | structured extra context, e.g. `{ oldStatus, newStatus }` |

`{ timestamps: { createdAt: true, updatedAt: false } }` — see [§2.2](#22-timestamps). No soft delete: immutable by design.

**Relationships:** `entityId → (polymorphic)`, `performedBy → User`.

**Indexes:** `{ entityType: 1, entityId: 1, createdAt: -1 }` compound — the only query this collection needs to serve well (an entity's timeline, newest first).

**Example document**

```json
{
  "_id": "65f0a1b2c3d4e5f6a7b8f901",
  "entityType": "Quotation",
  "entityId": "65f0a1b2c3d4e5f6a7b8f201",
  "action": "APPROVED",
  "description": "Anjali Rao (Director 1) approved the quotation from Bluewave Office Supplies Pvt Ltd",
  "performedBy": "65f0a1b2c3d4e5f6a7b8c301",
  "metadata": { "oldStatus": "PENDING_DIRECTOR_APPROVAL", "newStatus": "PENDING_DIRECTOR_APPROVAL" },
  "createdAt": "2026-07-20T14:30:00.000Z"
}
```

---

### 5.21 AuditLog

**Purpose:** compliance/forensic trail — field-level before/after diffs, security events, and failed attempts. Append-only, tamper-evident by design. See [§10](#10-audit--timeline-strategy).

| Field | Type | Required | Default | Validation / Notes |
|---|---|---|---|---|
| `entityType` | String enum `EntityType` | No | — | absent for non-entity events (`LOGIN`, `LOGIN_FAILED`) |
| `entityId` | ObjectId (`refPath: 'entityType'`) | No | — | |
| `action` | String enum `AuditAction` | Yes | — | |
| `changes` | [FieldChangeSubSchema] | No | `[]` | empty for `CREATE`/`DELETE`/`LOGIN`-type actions |
| `performedBy` | ObjectId ref `User` | No | `null` | `null` for genuinely unauthenticated events (e.g. failed login with an unknown email) |
| `performedByRoleCode` | String | No | — | denormalized `RoleCode` at the time of the action — a user's role can change later; the audit record must reflect what it was *then* |
| `ipAddress` | String | No | — | |
| `userAgent` | String | No | — | |
| `status` | String enum (`SUCCESS`,`FAILURE`) | No | `SUCCESS` | failed attempts are logged, not just successes |
| `errorMessage` | String | No | — | required *if* `status === 'FAILURE'` |

**`FieldChangeSubSchema`:** `field` (String), `oldValue` (Mixed), `newValue` (Mixed).

`{ timestamps: { createdAt: true, updatedAt: false } }`. No soft delete.

**Relationships:** `entityId → (polymorphic)`, `performedBy → User`.

**Indexes:** `{ entityType: 1, entityId: 1, createdAt: -1 }` compound · `{ performedBy: 1, createdAt: -1 }` compound · `{ action: 1, createdAt: -1 }` compound.

**Example document**

```json
{
  "_id": "65f0a1b2c3d4e5f6a7b8fa01",
  "entityType": "Quotation",
  "entityId": "65f0a1b2c3d4e5f6a7b8f201",
  "action": "STATUS_CHANGE",
  "changes": [
    { "field": "approvals.director1.status", "oldValue": "PENDING", "newValue": "APPROVED" },
    { "field": "pendingApproverIds", "oldValue": ["65f0a1b2c3d4e5f6a7b8c301", "65f0a1b2c3d4e5f6a7b8c302"], "newValue": ["65f0a1b2c3d4e5f6a7b8c302"] }
  ],
  "performedBy": "65f0a1b2c3d4e5f6a7b8c301",
  "performedByRoleCode": "DIRECTOR_1",
  "ipAddress": "10.20.30.40",
  "userAgent": "Mozilla/5.0",
  "status": "SUCCESS",
  "createdAt": "2026-07-20T14:30:00.000Z"
}
```

---

### 5.22 Setting

**Purpose:** system-wide configuration as key/value pairs — deliberately not a single monolithic document, so individual settings can be added, audited (`updatedBy`), and permission-gated independently.

| Field | Type | Required | Default | Validation / Notes |
|---|---|---|---|---|
| `key` | String | Yes | — | unique, dot-namespaced, e.g. `numbering.requirement.prefix`, `notifications.email.enabled` |
| `value` | Mixed | Yes | — | shape depends on `dataType` |
| `dataType` | String enum `SettingDataType` | Yes | — | tells the application how to parse/validate `value` |
| `category` | String | No | — | e.g. `general`, `numbering`, `notifications`, `security` |
| `description` | String | No | — | |
| `isEditable` | Boolean | No | `true` | some settings may be system-locked |
| `updatedBy` | ObjectId ref `User` | No | `null` | |

**Relationships:** `updatedBy → User`.

**Indexes:** `{ key: 1 }` unique · `{ category: 1 }`.

**Example document**

```json
{
  "_id": "65f0a1b2c3d4e5f6a7b8fb01",
  "key": "approval.quotationValidityDays.default",
  "value": 15,
  "dataType": "NUMBER",
  "category": "approval",
  "description": "Default number of days a vendor has to respond to a quotation invitation",
  "isEditable": true,
  "updatedBy": "65f0a1b2c3d4e5f6a7b8c001",
  "createdAt": "2025-01-01T00:00:00.000Z",
  "updatedAt": "2025-01-01T00:00:00.000Z"
}
```

---

## 6. Approval Matrix — Business Logic Deep Dive

This section describes the state machine the schema in [§5.5](#55-approvalmatrix) and [§5.11](#511-quotation) is built to support. **No code here — this is the logic the service layer will implement against the schema above.**

### 6.1 Routing a quotation for approval

Triggered when a `Quotation` is marked `SELECTED` (chosen as the winner in a `QuotationComparison`):

1. Look up the **active** `ApprovalMatrix` for `Requirement.department` (`{ department, isActive: true }` — the partial unique index guarantees exactly one result).
2. Copy `directorApprovalLimit`, `director1`, `director2`, and the matrix's own `_id` onto `Quotation.approvalMatrixSnapshot`. **From this point on, the snapshot — not the live `ApprovalMatrix` — governs this quotation's approval, even if an admin edits the matrix five minutes later.**
3. Compare `Quotation.totalAmount` to the snapshotted `directorApprovalLimit`:
   - **`totalAmount ≤ directorApprovalLimit`** → `approvalRoute = 'DIRECTOR'`. Populate `approvals.director1` and `approvals.director2` with `{ status: 'PENDING', user: <snapshotted director> }`. Set `pendingApproverIds = [director1, director2]`.
   - **`totalAmount > directorApprovalLimit`** → `approvalRoute = 'CEO'`. Look up the single active `User` whose `role.code === 'CEO'` (see the uniqueness note below). Populate `approvals.ceo = { status: 'PENDING', user: <that CEO> }`. Set `pendingApproverIds = [ceo]`.
4. Set `Quotation.status` to `PENDING_DIRECTOR_APPROVAL` or `PENDING_CEO_APPROVAL` accordingly.
5. Emit a `Notification` (type `QUOTATION_APPROVAL_PENDING`) to every user in `pendingApproverIds`, and an `ActivityLog` entry.

### 6.2 Director route — dual approval, either can reject

- Each director acts independently on `approvals.director{1,2}`.
- On **approve**: set that branch's `status = 'APPROVED'`, `actionedAt = now`; remove that user from `pendingApproverIds`.
  - If the *other* director has also already approved → `finalApprovalStatus = 'APPROVED'`, `Quotation.status = 'APPROVED'`.
  - Otherwise, still `PENDING` — wait for the second director.
- On **reject**: set that branch's `status = 'REJECTED'`; **immediately** (short-circuit, regardless of the other director's state) set `finalApprovalStatus = 'REJECTED'`, `Quotation.status = 'REJECTED'`, and clear `pendingApproverIds` — the other director's pending action is moot once one rejects, per the stated rule ("If either rejects, the quotation is rejected").

### 6.3 CEO route — single, final decision

- CEO acts on `approvals.ceo`. Whatever they decide (`APPROVED`/`REJECTED`) is immediately `finalApprovalStatus` and `Quotation.status` — no further steps, per "CEO approval is final."

### 6.4 Why this is "completely configurable, no hardcoded limits"

The only place a number or a user ID enters this logic is the `ApprovalMatrix` document, read fresh at routing time. Changing a department's limit, or swapping Director 1 for a new hire, is a **document update by a Super Admin**, not a deploy. The one deliberately-hardcoded piece of knowledge is the **shape** of the rule itself (two directors below a threshold, CEO above it) — that's a structural business rule, not a limit, and the brief doesn't ask for the *rule shape* to be configurable, only the numbers and the assigned people.

### 6.5 Constraint the schema can't enforce, but the service layer must

- **Exactly one active CEO must exist** for the CEO route to have somewhere to send the request. Recommended: a partial unique index on `User` isn't quite right (a role, not a single-user, constraint) — enforce this as an application-layer invariant checked whenever a user's role is set to `CEO` (reject the change if an active CEO already exists), and surface it as a startup health check.
- **`director1 !== director2`** on `ApprovalMatrix` — a `pre('save')` hook, not expressible as a plain schema constraint.

---

## 7. Vendor Secure Link Flow — Design Deep Dive

Vendors never authenticate. Every vendor-facing interaction is a `VendorSubmission` token, resolved by a public (unauthenticated) API route that does exactly one thing: look up `{ tokenHash: sha256(providedToken) }`.

**Flow:**

1. An internal user invites a vendor to quote (or later, to submit an invoice) — creates a `VendorSubmission` with a cryptographically random raw token (e.g. 32 bytes, base64url), stores only `tokenHash = sha256(rawToken)`, and emails/WhatsApps a link containing the raw token (`{CLIENT_URL}/vendor-portal/{rawToken}`). **The raw token is never persisted anywhere** — only ever in the outbound message and, briefly, in the vendor's browser.
2. Vendor opens the link → `status: LINK_SENT → LINK_OPENED`, `linkOpenedAt` set. The portal pre-fills known company details if `vendor` already resolves to an existing `Vendor` record (matched on invite by GSTIN/email if the inviter specified an existing vendor), or presents a blank onboarding form if new.
3. Vendor fills in company details + line-item pricing + uploads documents → `status: IN_PROGRESS`.
4. Vendor submits → in one transaction (see [§12](#12-transactions)):
   - Create-or-update the `Vendor` record (matched by GSTIN if provided, else by contact email, to avoid duplicate vendor records for the same company).
   - Create the `Quotation` + `QuotationItem`s from the submitted pricing.
   - Create `VendorDocument` records for each uploaded file.
   - Set `VendorSubmission.status = SUBMITTED`, `submittedAt`, `submissionIp`, and link `VendorSubmission.quotation`.
5. Token is now single-use: the public endpoint checks `status === SUBMITTED` (or `EXPIRED`/`REVOKED`) and refuses to re-render the form, regardless of whether `tokenExpiresAt` has passed.

**Security notes baked into the schema:**

- `tokenHash`, not the raw token, is what's stored and unique-indexed — a database read (backup, log leak) never exposes a usable link.
- **No TTL index on `tokenExpiresAt`.** MongoDB TTL indexes *delete* documents — wrong here, since a `VendorSubmission` is itself an audit record (who was invited, when, from what IP) that must outlive the token's validity window. Expiry is a `status` transition (via a scheduled job or read-time check), never a deletion.
- `submissionIp` on both `VendorSubmission` and `AuditLog` gives a second, independent trail for any dispute about who submitted what.
- The same token mechanism is reused for **invoice submission** later (`Invoice.submittedVia → VendorSubmission`) and PO acknowledgement (`PurchaseOrder.acknowledgedAt`), rather than inventing a separate vendor-facing auth pattern per use case.

---

## 8. Lifecycle Diagrams

### 8.1 Requirement Lifecycle

```mermaid
stateDiagram-v2
    [*] --> Draft
    Draft --> PendingHODApproval : submit
    PendingHODApproval --> HODRejected : HOD rejects
    HODRejected --> Draft : revise & resubmit
    PendingHODApproval --> Approved : HOD approves
    Approved --> QuotationCollection : invite vendors
    QuotationCollection --> QuotationComparison : quotations received
    QuotationComparison --> QuotationSelected : winner chosen
    QuotationSelected --> POIssued : quotation approved, PO created
    POIssued --> Completed : GRN + Invoice + Payment cycle done
    Draft --> Cancelled : cancel
    Approved --> Cancelled : cancel
    QuotationCollection --> Cancelled : cancel / no vendor responded
    QuotationComparison --> Cancelled : cancel
    QuotationCollection --> Closed : closed without fulfillment
    Cancelled --> [*]
    Closed --> [*]
    Completed --> [*]
```

### 8.2 Quotation Lifecycle

```mermaid
stateDiagram-v2
    [*] --> Submitted : vendor submits via secure link
    Submitted --> UnderReview
    Submitted --> Expired : validity lapsed before review
    UnderReview --> Shortlisted
    UnderReview --> NotSelected
    Shortlisted --> Selected : chosen as winner in QuotationComparison
    Shortlisted --> NotSelected
    Selected --> PendingDirectorApproval : amount <= directorApprovalLimit
    Selected --> PendingCEOApproval : amount > directorApprovalLimit
    PendingDirectorApproval --> Approved : both directors approve
    PendingDirectorApproval --> Rejected : either director rejects
    PendingCEOApproval --> Approved : CEO approves
    PendingCEOApproval --> Rejected : CEO rejects
    Approved --> ConvertedToPO : PurchaseOrder created
    NotSelected --> [*]
    Rejected --> [*]
    Expired --> [*]
    ConvertedToPO --> [*]
```

---

## 9. Soft Delete Strategy

| Collection group | Strategy |
|---|---|
| Master/reference data (`User`, `Role`, `Department`, `ApprovalMatrix`, `Vendor`, `Setting`) | Soft delete (`isDeleted`/`deletedAt`/`deletedBy`, [§2.3](#23-soft-delete-pattern)). Deleting a `Department` must never orphan historical `Requirement`s that reference it. |
| Transactional documents (`Requirement`, `Quotation`, `PurchaseOrder`, `Grn`, `Invoice`, `Payment`) | Soft delete *as a safety net*, but the primary "this didn't go through" mechanism is a terminal **status** (`CANCELLED`, `REJECTED`) — a cancelled requirement is still fully visible in reporting, just flagged. `isDeleted` on these is for genuine mistakes (e.g. a test record), not normal business cancellation. |
| Child line items (`RequirementItem`, `QuotationItem`, `PurchaseOrderItem`) | No soft delete field. Hard-deletable only while the parent is still `DRAFT`; immutable (no delete, no edit) once the parent is submitted — enforced at the service layer, not the schema. |
| `Notification` | Not soft-deleted; uses `isArchived` (user-dismissed) instead — a different concept, kept as a differently-named field so it's never confused with the audit-relevant pattern. |
| `ActivityLog`, `AuditLog` | **Never deletable, soft or hard.** No delete field exists on either schema at all — see [§10](#10-audit--timeline-strategy). |

**Global rule:** every read query issued by the service layer defaults to `{ isDeleted: false }` on collections that have the field (a Mongoose query middleware/plugin, applied once, rather than repeated per-query — an implementation-phase concern, noted here so the schema design anticipates it).

## 10. Audit & Timeline Strategy

Two collections, two distinct purposes — conflating them is the most common mistake in systems like this one:

| | `ActivityLog` | `AuditLog` |
|---|---|---|
| **Answers** | "What happened, in plain language?" | "Exactly what changed, field by field, and can we prove it?" |
| **Audience** | End users, on an entity's timeline/feed UI | Compliance, security, forensics |
| **Content** | One pre-rendered sentence + light metadata | Structured `{field, oldValue, newValue}` diffs |
| **Covers failures?** | No — only things that successfully happened | Yes — failed logins, unauthorized attempts, rejected actions all get a `status: 'FAILURE'` record |
| **Granularity** | Coarse (one entry per meaningful business event) | Fine (one entry per state-changing write, including every individual field touched) |

**Both are immutable by construction:** `{ timestamps: { createdAt: true, updatedAt: false } }`, no `isDeleted` field, and — as a production hardening step for the implementation phase — the application's database user/role should be granted `insert` + `find` only on these two collections at the MongoDB role level, with `update`/`delete` withheld entirely, so immutability isn't just a convention the code happens to follow but something the database itself refuses to violate.

**Where entries come from:** both are written by a shared service-layer utility invoked from the same transaction as the business write it's describing (see [§12](#12-transactions)) — never reconstructed after the fact from diffing documents, since that loses who/when/why.

## 11. Indexing Strategy Summary

Consolidated for a DBA/implementer's quick reference — see each collection's own section for the *why* behind each entry.

| Collection | Key indexes |
|---|---|
| `users` | `email` (unique) · `employeeId` (unique, sparse) · `department+role` · `sessions.refreshTokenHash` (sparse) |
| `roles` | `code` (unique) · `name` (unique) |
| `permissions` | `code` (unique) · `module+action` |
| `departments` | `code` (unique) · `name` (unique) |
| `approval_matrix` | `department+isActive` (unique, partial) · `director1` · `director2` |
| `vendors` | `vendorCode` (unique) · `gstin` (unique, sparse) · `companyName` (text) · `status+isDeleted` |
| `requirements` | `requirementNumber` (unique) · `department+status+createdAt` · `requestedBy+createdAt` · `status+hodApproval.user` |
| `requirement_items` | `requirement` · `requirement+category` |
| `vendor_submissions` | `tokenHash` (unique) · `requirement+status` · `vendor+createdAt` · `status+tokenExpiresAt` |
| `vendor_documents` | `vendor+documentType` · `vendorSubmission` |
| `quotations` | `requirement+status` · `vendor+createdAt` · `pendingApproverIds+status` · `vendorSubmission` (unique) |
| `quotation_items` | `quotation` · `requirementItem` |
| `quotation_comparisons` | `requirement` (unique) |
| `purchase_orders` | `poNumber` (unique) · `quotation` (unique) · `vendor+status` · `department+status+createdAt` |
| `purchase_order_items` | `purchaseOrder` · `quotationItem` |
| `grns` | `grnNumber` (unique) · `purchaseOrder` · `vendor+receivedDate` · `status` |
| `invoices` | `invoiceNumber` (unique) · `vendor+vendorInvoiceNumber` (unique) · `purchaseOrder` · `status+dueDate` |
| `payments` | `paymentNumber` (unique) · `invoice` · `vendor+paymentDate` · `status` |
| `notifications` | `recipient+isRead+createdAt` · `relatedEntityType+relatedEntityId` |
| `activity_logs` | `entityType+entityId+createdAt` |
| `audit_logs` | `entityType+entityId+createdAt` · `performedBy+createdAt` · `action+createdAt` |
| `settings` | `key` (unique) · `category` |
| `counters` (recommended, [§14](#14-recommendations-before-implementation)) | `_id` only (already the shard/lookup key) |

## 12. Transactions

Per the original stack requirement ("Support ... transactions where required"), these are the operations that must be wrapped in a MongoDB multi-document transaction (requires the replica-set topology Atlas already provides) — each spans multiple collections and must not partially apply:

1. **Vendor submission finalization** ([§7](#7-vendor-secure-link-flow--design-deep-dive)) — create/update `Vendor`, create `Quotation` + `QuotationItem`s, create `VendorDocument`s, update `VendorSubmission`.
2. **Quotation approval action** ([§6](#6-approval-matrix--business-logic-deep-dive)) — update `Quotation.approvals`/`status`/`pendingApproverIds`, insert `ActivityLog` + `AuditLog`, insert `Notification`(s).
3. **PO creation from an approved quotation** — create `PurchaseOrder` + `PurchaseOrderItem`s, update `Requirement.status`, update `Quotation.status`.
4. **GRN recording** — create `Grn`, update every referenced `PurchaseOrderItem.receivedQuantity`/`pendingQuantity`, update `PurchaseOrder.status` if now fully received.
5. **Payment processing** — create `Payment`, update `Invoice.amountPaid`/`amountDue`/`status`.

Everywhere else, single-document atomicity (MongoDB's native per-document guarantee) is sufficient.

## 13. Future Scalability

- **Time-series collections for `activity_logs` / `audit_logs`.** Both are append-only, time-ordered, high-volume by nature — exactly what MongoDB's time-series collection type (`timeseries: { timeField: 'createdAt', metaField: 'entityId' }`) is built for. Recommended once write volume justifies it; the schema above is fully compatible with migrating into one later without a field-shape change.
- **Multi-tenancy readiness.** If this system ever serves more than one legal entity/business unit as isolated tenants, every collection would need an `organizationId` — cheapest to add now as an optional, unindexed field (defaulting to a single implicit org) than to retrofit later across 22 collections.
- **Sharding.** If/when a single replica set isn't enough: `department` is a reasonable shard key candidate for the requirement→PO chain (keeps a department's whole procurement history co-located); `vendor` for the vendor-facing collections. Not needed at current scale — Atlas vertical scaling covers this system comfortably for years — but the reference-heavy design here doesn't preclude it.
- **Archiving.** `Requirement`/`Quotation`/`PurchaseOrder` chains older than N years (configurable via `Setting`) are candidates for a scheduled move to cold/archive collections or object storage, keeping hot indexes small. `ActivityLog`/`AuditLog` should be retained per whatever statutory retention period applies (compliance decision, not a technical one) rather than archived on the same schedule.
- **Caching.** `ApprovalMatrix`, `Role`, `Permission`, and `Setting` change rarely and are read on nearly every request (auth, RBAC checks, approval routing) — strong candidates for an application-level cache (Redis) with invalidation on write, once request volume makes the extra round-trip worth avoiding.
- **Search.** `Vendor.companyName` (already a text index) and `Requirement.title`/`description` are candidates for Atlas Search if free-text vendor/requirement search becomes a product requirement — additive, no schema change needed.
- **File storage.** `filePath` fields (`VendorDocument`, and every `AttachmentSubSchema`) are designed as opaque storage keys specifically so the local-disk `UPLOAD_PATH` used today can be swapped for S3/Azure Blob/GCS later without a schema migration — only the value's *meaning* changes, not its type.

## 14. Recommendations Before Implementation

1. **Add `Vendor` as a real 22nd collection** ([§5.6](#56-vendor-recommended-addition)). Without it, `PurchaseOrder`/`Grn`/`Invoice`/`Payment` have nothing stable to reference for a company across repeat business, GSTIN uniqueness can't be enforced, and blacklisting isn't possible. This is the one place this document goes beyond the literal 21-collection list, and it does so because the alternative — everything referencing `VendorSubmission` directly — breaks the moment a vendor quotes twice.
2. **Add a lightweight `Counter` collection** ([§2.5](#25-human-readable-numbering)) purely for atomic sequence generation (`REQ-2026-000123` style numbers). Don't fold this into `Setting` — `Setting` is slowly-changing config; a counter is hit with a `$inc` on nearly every requirement/PO/invoice/payment creation, and mixing a hot, high-write document into a config collection invites lock contention for no benefit.
3. **Decide the monetary type before writing a single model.** This document assumes `Decimal128` everywhere money appears ([§2.4](#24-monetary-values)). Retrofitting this after real data exists in `Number` fields is a painful migration — worth confirming now, not after `Requirement`/`Quotation` schemas are coded.
4. **Field-level encryption (or at minimum, `select: false` + application-layer encryption) for `Vendor.bankDetails`.** Bank account numbers sitting in plaintext in a general-purpose collection is the kind of thing that's cheap to fix now and expensive to fix after the first vendor's bank details are already stored.
5. **Confirm exactly one active `CEO` user is an enforced invariant**, not just an assumption — the entire CEO-approval route in [§6](#6-approval-matrix--business-logic-deep-dive) depends on that lookup returning exactly one result. Recommend a startup health check plus an application-layer guard on role assignment.
6. **`RequirementItem.category` and `Vendor.category` are free-text now.** Fine at launch; if spend-by-category reporting becomes a real feature, promote to a small `Category` master collection before the free-text values fragment into inconsistent variants (`"IT Hardware"` vs `"IT"` vs `"Hardware - IT"`).
7. **Write the Mongoose query middleware for the soft-delete filter once, centrally**, rather than remembering `{ isDeleted: false }` in every service method — easy to design in now, easy to forget later and leak a "deleted" record into a listing.
8. **This document, and the field-level validation it specifies, is the contract for `backend/src/modules/*/*.model.ts`, `*.dto.ts`, and `*.validation.ts`** in the next phase — implement schemas module-by-module against the relevant section here rather than re-deriving the design during coding.

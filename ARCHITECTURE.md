# Architecture

## 1. Guiding Principles

- **Feature-based modular architecture.** Code is organized by business capability (`auth`, `vendors`, `purchase-orders`, …), not by technical layer. Nothing lives in a single global `controllers/` or `models/` folder.
- **Isolation.** Each module owns its controller, service, model, routes, validation, DTOs, constants, and types. Cross-module access happens only through a module's public exports (its `index.ts`), never by reaching into another module's internals.
- **SOLID + separation of concerns.** Routes parse/dispatch HTTP, controllers orchestrate, services hold business logic, models own persistence. This layering is enforced even while modules are empty skeletons, so business logic has an obvious, consistent home when it's added.
- **Shared code lives in `shared/`, not in a module.** Cross-cutting infrastructure (email, PDF, uploads, AI, WhatsApp, logging, standardized API responses) is generic and reusable — it must never depend on a feature module.
- **No hardcoded values.** Configuration flows through environment variables (`config/env.ts`) and typed constants, never inline literals.
- **Fail predictably.** A single error-handling pipeline (`middlewares/error.middleware.ts` + `shared/responses`) is the only place HTTP errors are shaped into responses.

## 2. Backend Architecture

### 2.1 Layers

```
Request → routes → middlewares (auth/validate) → controller → service → model → MongoDB
                                                        ↓
                                                  shared/responses
```

- **routes** — declare HTTP method + path + which middlewares/controller handle it. No logic.
- **controller** — translates HTTP request/response into service calls. No persistence or business rules.
- **service** — business logic and orchestration. Framework-agnostic (no `req`/`res`).
- **model** — Mongoose schema, indexes, statics/methods. Owns its own shape; other modules never import another module's schema directly — they reference by `ObjectId` and, if needed, populate through the owning module's service.
- **validation** — Zod schemas describing request shape; enforced by `middlewares/validate.middleware.ts` before the controller runs.
- **dto** — TypeScript types for request/response payloads, decoupled from the Mongoose document shape.
- **constants** — module-scoped enums/literals (statuses, error codes).
- **types** — module-scoped TypeScript types/interfaces not tied to persistence or transport.

### 2.2 Cross-Cutting Infrastructure (`shared/`)

| Folder | Responsibility |
|---|---|
| `shared/responses` | `ApiResponse` / `ApiError` — the only shape HTTP responses/errors take |
| `shared/logger` | Structured logger (Winston), used everywhere instead of `console.*` |
| `shared/email` | Outbound email provider abstraction (future) |
| `shared/whatsapp` | WhatsApp Business API abstraction (future) |
| `shared/upload` | Multer configuration + storage adapter abstraction |
| `shared/pdf` | PDF generation abstraction (quotations, POs, invoices) (future) |
| `shared/ai` | AI/OCR provider abstraction (future) |
| `shared/helpers` | Small, pure, stateless helper functions |
| `shared/validators` | Reusable Zod primitives (pagination, ObjectId, date ranges) |
| `shared/constants` | App-wide constants, including the role enum |

### 2.3 Request Lifecycle & Error Handling

Every request passes through: `helmet` → `cors` → `morgan` (HTTP logging) → body parsers → route-level middleware (`auth`, `role`, `validate`, `upload`) → controller → service. Errors thrown anywhere (including inside async handlers, via `utils/asyncHandler`) are forwarded to `middlewares/error.middleware.ts`, which maps them to a consistent `ApiError` JSON shape and the correct HTTP status. 404s for unmatched routes are handled by `middlewares/notFound.middleware.ts`.

### 2.4 Authentication & Authorization (architecture only, not implemented)

- **JWT access token** (short-lived) + **refresh token** (long-lived, rotated) — see `modules/auth`.
- `middlewares/auth.middleware.ts` will verify the access token and attach the authenticated user to `req.user` (typed via `types/express.d.ts`).
- `middlewares/role.middleware.ts` will enforce role-based access control against the fixed role set in `shared/constants/roles.constants.ts`.
- Refresh tokens are designed to be rotated and stored server-side (module: `auth`) to support revocation.

### 2.5 Database

- MongoDB via Mongoose, connection bootstrapped in `config/db.ts`, pointed at MongoDB Atlas via `MONGODB_URI`.
- All schemas will enable `timestamps: true`.
- Relationships use `ObjectId` references (no embedding of large/independent aggregates).
- Soft delete, indexing, pagination, and multi-document transactions are architectural requirements each module's `model` will implement when business logic is built — not implemented in this scaffold.

### 2.6 API Documentation

Swagger/OpenAPI is wired via `config/swagger.ts`, sourced from a base spec in `docs/openapi.ts`. Each module will annotate its routes once endpoints exist.

## 3. Mobile Architecture

### 3.1 Layers

```
screens → hooks → services (RTK Query endpoints) → api (axios instance) → backend
              ↓
         store (Redux Toolkit slices, persisted)
```

- **modules/\*/screens** — presentational + container screens for a feature.
- **modules/\*/components** — feature-scoped components not shared elsewhere.
- **modules/\*/services** — RTK Query endpoint injections for that feature's API surface.
- **modules/\*/hooks** — feature-scoped hooks (composition over RTK Query hooks, form logic, etc).
- **components/** (root) — cross-feature, reusable UI primitives (Button, Input, Card, Modal, Header, Loader, Badge, EmptyState, ErrorState).

### 3.2 State Management

- **Redux Toolkit** is the single source of truth for client state; **RTK Query** owns all server state (caching, invalidation, refetching) via a single `api/baseApi.ts` built on a custom `axiosBaseQuery`.
- **redux-persist** persists auth/session state to secure storage across app restarts.
- Slices are colocated per concern in `store/slices/` (e.g. `auth.slice.ts` holds session/user/token state shape only).

### 3.3 Networking

- `api/axiosInstance.ts` is the single Axios instance: base URL from `EXPO_PUBLIC_API_URL`, request interceptor attaches the access token, response interceptor handles 401 → refresh-token flow → retry (architecture stubbed, not implemented).
- RTK Query endpoints never call Axios directly from screens — screens only use generated hooks.

### 3.4 Navigation

- `navigation/AuthStack.tsx` — unauthenticated flow.
- `navigation/MainStack.tsx` + `navigation/BottomTabs.tsx` — authenticated app shell.
- `navigation/RootNavigator.tsx` — switches between Auth/Main based on persisted auth state.
- `navigation/ProtectedRoute.tsx` — role-aware route guard, driven by the same role set as the backend.
- `navigation/linking.ts` — deep linking configuration (prefixes + path map), ready for universal links.

### 3.5 Styling

NativeWind (Tailwind for React Native) is configured against a typed design system in `src/theme/` (`colors`, `typography`, `spacing`, `radius`, `shadows`), so Tailwind's `theme.extend` and native components share one source of truth.

## 4. Why This Structure Scales

- New domain module → copy the module skeleton, no changes to shared code or other modules.
- New shared capability (e.g. SMS provider) → new folder under `shared/`, consumed via dependency import, never duplicated per module.
- Backend and mobile mirror the same module names, so a feature maps 1:1 across the stack, keeping API and client development in lockstep.
- Role-based access control is defined once (`shared/constants/roles.constants.ts` on the backend, `src/constants/roles.ts` on mobile) and referenced everywhere else, so adding/removing a role never requires hunting through business logic.

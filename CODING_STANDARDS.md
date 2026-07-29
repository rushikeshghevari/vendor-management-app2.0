# Coding Standards

## General

- TypeScript **strict mode** is non-negotiable in both projects (`backend/`, `mobile/`). Never widen types with `any` — use `unknown` and narrow, or model the type properly.
- No hardcoded values: strings/numbers that represent configuration, limits, roles, or statuses belong in `constants` (module-scoped) or `shared/constants` / `src/constants` (global).
- No duplicated logic: if the same helper is needed in two modules, it belongs in `shared/helpers` (backend) or `src/utils` (mobile), not copy-pasted.
- Prefer small, single-responsibility functions and files over large multi-purpose ones.
- Every module stays self-contained: import from another module's public surface (`index.ts`) only, never reach into `modules/other-module/xyz.service.ts` directly.

## Naming Conventions

| Item | Convention | Example |
|---|---|---|
| Folders | `kebab-case` | `purchase-orders/` |
| Files | `kebab-case` with a type suffix | `purchase-orders.controller.ts` |
| Classes | `PascalCase` | `PurchaseOrdersService` |
| Interfaces/Types | `PascalCase`, prefixed `I` for Mongoose documents | `IPurchaseOrder`, `PurchaseOrderDto` |
| Variables/functions | `camelCase` | `getVendorById` |
| Constants (fixed values) | `UPPER_SNAKE_CASE` | `MAX_FILE_SIZE_MB` |
| Enums | `PascalCase` name, `PascalCase` members | `enum Role { SuperAdmin }` |
| React components (mobile) | `PascalCase` file + export | `Button.tsx → export function Button` |
| Redux slices | `camelCase` + `.slice.ts` | `auth.slice.ts` |
| Env variables | `UPPER_SNAKE_CASE` | `MONGODB_URI` |

## Backend

- **Routes** only wire `path + middleware + controller`. No logic, no direct model access.
- **Controllers** only translate `req`/`res`. They call exactly one service method per action and forward the result through `shared/responses`.
- **Services** contain business logic and are framework-agnostic — no `req`/`res`/`next` parameters.
- **Models** own their schema, indexes, and instance/static methods. Enable `{ timestamps: true }` on every schema.
- Wrap every async controller/middleware in `utils/asyncHandler` instead of manual `try/catch` boilerplate.
- Throw a typed `ApiError` (from `shared/responses`) for all expected failure cases; let the global error middleware format the response.
- Validate every request body/query/params with a Zod schema in the module's `validation` file before it reaches the controller.
- Use `shared/logger`, never `console.log`, for anything beyond local debugging.

## Mobile

- Screens stay declarative: data fetching goes through RTK Query hooks, not ad-hoc `useEffect` + `fetch`/`axios`.
- Business/validation logic for forms lives in the module's Zod schema + React Hook Form resolver, not scattered `if` checks in JSX.
- Shared, cross-feature UI goes in `src/components/*`; anything feature-specific stays inside that module's own `components/`.
- Never inline colors, spacing, or font sizes — pull from `src/theme/*` (and the matching Tailwind config) so NativeWind classes and the JS theme stay in sync.
- All navigation param types are declared centrally in `navigation/types.ts` — screens must not use untyped `navigation.navigate('...')` calls.

## Git

- Conventional Commits (`feat:`, `fix:`, `chore:`, `refactor:`, `docs:`, `test:`) — enforced informally via review, see [CONTRIBUTING.md](CONTRIBUTING.md).
- No commented-out code, no debug logs, no TODOs without a linked ticket in merged code.

## Tooling Enforcement

ESLint + Prettier + `tsc --noEmit` run in CI and as a pre-commit hook (Husky + lint-staged). A PR cannot merge with lint errors, type errors, or formatting drift.

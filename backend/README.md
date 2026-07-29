# Backend — Enterprise Vendor Management System API

Node.js + Express + TypeScript (strict) + MongoDB/Mongoose API for the Vendor Management System.

Full documentation (setup, architecture, coding standards, contribution workflow) lives at the repository root — this file only covers backend-specific quick reference:

- [../SETUP.md](../SETUP.md) — install & run
- [../ARCHITECTURE.md](../ARCHITECTURE.md) — layering, module boundaries, request lifecycle
- [../DATABASE_ARCHITECTURE.md](../DATABASE_ARCHITECTURE.md) — MongoDB collection design
- [../PROJECT_STRUCTURE.md](../PROJECT_STRUCTURE.md) — full folder reference
- [../CODING_STANDARDS.md](../CODING_STANDARDS.md)
- [SEEDING.md](SEEDING.md) — master data & database seeding (`npm run seed`)

## Scripts

| Script | Purpose |
|---|---|
| `npm run dev` | Start with hot reload (`tsx watch`) |
| `npm run build` | Type-check and compile to `dist/` |
| `npm start` | Run the compiled build |
| `npm run lint` / `lint:fix` | ESLint |
| `npm run format` | Prettier |
| `npm run typecheck` | `tsc --noEmit` |
| `npm test` | Jest + Supertest |
| `npm run seed` | Seed master data (see [SEEDING.md](SEEDING.md)) |
| `npm run seed:reset` | Wipe and re-seed master data |
| `npm run seed:masters` / `seed:roles` / `seed:permissions` | Seed a subset |

## Layout

```
src/
├── server.ts        Process entrypoint: connects DB, starts HTTP server, graceful shutdown
├── app.ts            Express application: middleware pipeline + route mounting
├── config/           Environment, MongoDB connection, Swagger wiring
├── modules/           One folder per domain feature (see PROJECT_STRUCTURE.md)
├── shared/           Cross-cutting infrastructure (logger, responses, upload, email, pdf, whatsapp, ai, ...)
├── middlewares/       Auth, RBAC, validation, error handling, uploads
├── types/             Global/ambient TypeScript types (Express augmentation, common types)
├── utils/             Small generic helpers (e.g. asyncHandler)
├── docs/              OpenAPI base definition consumed by config/swagger.ts
├── database/seed/     Master data & seeding (see SEEDING.md)
└── tests/             Jest setup + specs
```

No business logic, database schemas, or endpoints are implemented yet — see the root [README.md](../README.md) for project status.

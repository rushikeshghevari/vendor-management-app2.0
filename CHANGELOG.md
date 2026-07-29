# Changelog

All notable changes to this project are documented in this file. Format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/); this project follows [Semantic Versioning](https://semver.org/).

## [Unreleased]

### Added

- Initial monorepo scaffold: `backend/` (Node.js, Express, TypeScript, MongoDB) and `mobile/` (React Native, Expo, TypeScript).
- Feature-based modular architecture with empty skeletons for all 16 domain modules: `auth`, `departments`, `users`, `requirements`, `quotations`, `director`, `vendors`, `purchase-orders`, `grn`, `invoices`, `accounts`, `payments`, `dashboard`, `reports`, `notifications`, `settings`.
- Backend foundation: Express app bootstrap, MongoDB connection setup, structured logging, global error handling, Swagger/OpenAPI wiring, environment-based configuration.
- Mobile foundation: Redux Toolkit + RTK Query store, Axios instance with auth-refresh interceptor scaffold, React Navigation v7 stack/tab structure, NativeWind design system (colors, typography, spacing, radius, shadows), reusable UI primitives.
- Tooling: TypeScript strict mode, ESLint, Prettier, EditorConfig, Husky + lint-staged, path aliases, `.env.example` files for both projects.
- Documentation: README, SETUP, ARCHITECTURE, PROJECT_STRUCTURE, CONTRIBUTING, CODING_STANDARDS.
- Database architecture design (`DATABASE_ARCHITECTURE.md`) and 28 production Mongoose schemas across all backend modules.
- Master data seeding system (`backend/src/database/seed/`) with idempotent seeders, npm scripts, and `SEEDING.md`.

### Changed

- Removed npm workspaces. `backend/` and `mobile/` are now fully independent npm projects, each with its own `package.json`, `package-lock.json`, and `node_modules` — no shared or hoisted dependencies. The repo-root `package.json` now hosts only Husky + lint-staged (repository-wide git hooks); it has no dependency on either project and neither project depends on it.

### Notes

- Database schemas (Mongoose models) and master-data seeding exist; API endpoints (controllers/services/routes) and mobile screens are not yet implemented.

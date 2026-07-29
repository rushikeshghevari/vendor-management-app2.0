# Enterprise Vendor Management System

A production-grade internal Vendor Management System built for enterprise procurement workflows: department requirements, vendor quotations, director approvals, purchase orders, goods receipt notes (GRN), invoices, accounts, and payments.

> **Status:** Project foundation / architecture scaffold. No business logic, APIs, or screens are implemented yet — see [PROJECT_STRUCTURE.md](PROJECT_STRUCTURE.md) and [ARCHITECTURE.md](ARCHITECTURE.md).

## Repository Layout

```
.
├── backend/   Node.js + Express + TypeScript + MongoDB API
└── mobile/    React Native (Expo) + TypeScript client app
```

`backend/` and `mobile/` are fully independent npm projects — each has its own `package.json`, `package-lock.json`, and `node_modules`, with no shared or hoisted dependencies (this is not an npm workspaces setup). See the project-specific docs:

- [backend/README.md](backend/README.md) *(inline notes — full docs live at root)*
- [SETUP.md](SETUP.md) — how to install and run both apps
- [ARCHITECTURE.md](ARCHITECTURE.md) — architectural decisions and patterns
- [PROJECT_STRUCTURE.md](PROJECT_STRUCTURE.md) — full folder-by-folder reference
- [CODING_STANDARDS.md](CODING_STANDARDS.md) — naming, style, and quality rules
- [CONTRIBUTING.md](CONTRIBUTING.md) — branching, commits, and PR workflow
- [CHANGELOG.md](CHANGELOG.md) — release history

## Tech Stack

**Backend:** Node.js, Express.js, TypeScript (strict), MongoDB, Mongoose, JWT + Refresh Tokens, Helmet, CORS, Morgan, Multer, Swagger/OpenAPI, bcrypt.

**Mobile:** React Native (Expo, latest stable), TypeScript (strict), NativeWind (Tailwind CSS), React Navigation v7, Redux Toolkit + RTK Query, React Hook Form + Zod, Axios, Reanimated, Gesture Handler.

## Domain Modules

`auth`, `departments`, `users`, `requirements`, `quotations`, `director`, `vendors`, `purchase-orders`, `grn`, `invoices`, `accounts`, `payments`, `dashboard`, `reports`, `notifications`, `settings`.

## Roles

Super Admin, CEO, HOD, Department User, Director 1, Director 2, Accounts Department, Payment Department.

> Vendors are **not** system users. They have no login and interact only through secure, time-bound links delivered after quotation approval (future implementation).

## Quick Start

```bash
# Backend
cd backend
cp .env.example .env
npm install
npm run dev

# Mobile
cd mobile
cp .env.example .env
npm install
npm run start
```

See [SETUP.md](SETUP.md) for full environment and tooling setup.

## License

Proprietary — internal enterprise use only.

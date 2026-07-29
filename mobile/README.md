# Mobile — Enterprise Vendor Management System App

React Native (Expo, SDK 57) + TypeScript (strict) + NativeWind client for the Vendor Management System.

Full documentation lives at the repository root — this file only covers mobile-specific quick reference:

- [../SETUP.md](../SETUP.md) — install & run
- [../ARCHITECTURE.md](../ARCHITECTURE.md) — state management, navigation, styling conventions
- [../PROJECT_STRUCTURE.md](../PROJECT_STRUCTURE.md) — full folder reference
- [../CODING_STANDARDS.md](../CODING_STANDARDS.md)

## Scripts

| Script | Purpose |
|---|---|
| `npm run start` | Start the Expo dev server |
| `npm run android` / `ios` / `web` | Start and open on a target platform |
| `npm run lint` / `lint:fix` | ESLint (`eslint-config-expo`) |
| `npm run format` | Prettier |
| `npm run typecheck` | `tsc --noEmit` |

## Layout

```
App.tsx               Composition root: providers → navigation
app.config.ts          Dynamic Expo config
src/
├── modules/           One folder per domain feature: screens/ components/ services/ hooks/ types/
├── components/        Cross-feature reusable UI primitives (Button, Input, Card, Modal, ...)
├── navigation/        Auth/Main stacks, bottom tabs, root switch, deep linking, route guard
├── store/             Redux Toolkit store, persistence config, slices
├── api/                Axios instance (+ refresh interceptor), RTK Query base API, endpoint paths
├── services/           Cross-cutting client services (e.g. secure storage)
├── hooks/              Generic reusable hooks
├── constants/          Roles, storage keys
├── theme/               Design tokens (colors, typography, spacing, radius, shadows)
├── utils/               Generic helpers (formatting, etc.)
├── types/               Global TypeScript types
└── assets/               Images, icons, fonts
```

No business logic, screens, or API calls are implemented yet — see the root [README.md](../README.md) for project status.

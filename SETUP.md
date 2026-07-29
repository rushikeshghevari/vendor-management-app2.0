# Setup Guide

## Prerequisites

| Tool | Version |
|---|---|
| Node.js | **20.19.4+** (or 22.13+ / 24.3+) — required by React Native 0.86 / Metro; older 20.x patches install but `expo start` may misbehave |
| npm | 10+ |
| MongoDB | Atlas cluster (or local MongoDB 7+ for development) |
| Expo CLI | via `npx expo` (no global install required) |
| Git | 2.4+ |
| Xcode / Android Studio | required only for native iOS/Android builds |

## 1. Clone & Install

`backend/` and `mobile/` are **fully independent npm projects** — each has its own `package.json`, `package-lock.json`, and `node_modules`. There is no npm workspaces setup and no dependency hoisting: nothing installed for one project is available to the other. Install each one separately.

The repo root itself is *not* a project either app depends on — it exists only to host Husky + lint-staged (git hooks shared across one `.git`; see [§4](#4-git-hooks)). Installing at root is optional and only needed if you want pre-commit linting.

```bash
git clone <repo-url>
cd "Vendor Management 2.0"

# Optional — only needed for the Husky pre-commit hook:
npm install
```

### Backend

```bash
cd backend
npm install                # installs backend's own dependencies into backend/node_modules
cp .env.example .env      # fill in real values, see table below
npm run dev                # starts the API with hot reload
```

### Mobile

```bash
cd mobile
npm install                 # installs mobile's own dependencies into mobile/node_modules
cp .env.example .env      # fill in real values, see table below
npm run start               # starts the Expo dev server
```

Then press `a` (Android), `i` (iOS), or `w` (web) in the Expo CLI, or scan the QR code with Expo Go.

> Each project's `npm install` is required and independent — running it in `backend/` does nothing for `mobile/` and vice versa. If you add a package to one project, run `npm install <pkg>` from inside that project's own folder; there's no `--workspace` flag to worry about.

## 2. Environment Variables

### Backend (`backend/.env`)

| Variable | Description |
|---|---|
| `PORT` | Port the Express server listens on |
| `NODE_ENV` | `development` \| `production` \| `test` |
| `MONGODB_URI` | MongoDB Atlas (or local) connection string |
| `JWT_SECRET` | Signing secret for access tokens |
| `JWT_EXPIRES_IN` | Access token lifetime (e.g. `15m`) |
| `JWT_REFRESH_SECRET` | Signing secret for refresh tokens |
| `JWT_REFRESH_EXPIRES_IN` | Refresh token lifetime (e.g. `30d`) |
| `APP_URL` | Public base URL of the API (used in emails, links, Swagger) |
| `CLIENT_URL` | Base URL of the mobile/client app (CORS origin) |
| `UPLOAD_PATH` | Local filesystem path for uploaded files |
| `MAX_FILE_SIZE_MB` | Upload size limit enforced by Multer |
| `BCRYPT_SALT_ROUNDS` | Cost factor for password hashing |
| `LOG_LEVEL` | Winston log level (`debug`, `info`, `warn`, `error`) |

See [backend/.env.example](backend/.env.example) for the authoritative list.

### Mobile (`mobile/.env`)

| Variable | Description |
|---|---|
| `EXPO_PUBLIC_API_URL` | Base URL of the backend API the app talks to |

See [mobile/.env.example](mobile/.env.example) for the authoritative list.

> Expo only exposes variables prefixed with `EXPO_PUBLIC_` to client code — never put secrets in the mobile `.env`.

## 3. Available Scripts

### Backend (`backend/package.json`)

| Script | Purpose |
|---|---|
| `npm run dev` | Run the API in watch mode (`tsx watch`) |
| `npm run build` | Type-check and compile TypeScript to `dist/` |
| `npm start` | Run the compiled build (`node dist/server.js`) |
| `npm run lint` | Lint the codebase |
| `npm run lint:fix` | Lint and auto-fix |
| `npm run format` | Format with Prettier |
| `npm test` | Run the test suite (Jest + Supertest) |

### Mobile (`mobile/package.json`)

| Script | Purpose |
|---|---|
| `npm run start` | Start the Expo dev server |
| `npm run android` | Start and open on an Android device/emulator |
| `npm run ios` | Start and open on an iOS simulator |
| `npm run web` | Start the Expo web build |
| `npm run lint` | Lint the codebase |
| `npm run format` | Format with Prettier |

## 4. Git Hooks

Both projects are linted/formatted through one **Husky** + **lint-staged** setup at the repo root — the one thing that legitimately lives at root, since git hooks operate on the whole repo's staged files regardless of which project they belong to. A `pre-commit` hook runs lint-staged, which runs each project's own ESLint/Prettier (via `npm run ... --prefix backend` / `--prefix mobile`) scoped to whichever project's files are staged (see `.lintstagedrc.mjs`). This requires each project's own `node_modules` to already be installed. Hooks install automatically via the root `prepare` script when you `npm install` from the repo root. If hooks don't fire, run `npx husky` from the repo root once.

## 5. Database

Point `MONGODB_URI` at a MongoDB Atlas cluster for shared/staging environments, or a local `mongodb://127.0.0.1:27017/vendor-management` instance for solo development. No schemas exist yet in this scaffold — models will be added per module as business logic is implemented.

## 6. API Documentation

Once the server is running, Swagger UI will be served (per `backend/src/config/swagger.ts`) at:

```
{APP_URL}/api-docs
```

No endpoints are documented yet — this is wired for when modules gain routes.

## 7. Troubleshooting

- **Metro/NativeWind cache issues:** `npx expo start -c` clears the Metro bundler cache.
- **Type errors after pulling changes:** re-run `npm install` in the affected project (`backend/` or `mobile/`) — path aliases and types are declared in each `tsconfig.json`.
- **CORS errors from the mobile app:** confirm `CLIENT_URL` on the backend matches the Expo dev server origin, and that `EXPO_PUBLIC_API_URL` on mobile matches the backend's `APP_URL`.

## 8. Known Issues

- `npm install` currently reports a handful of moderate/high `npm audit` findings, all in transitive dependencies of the React Native/Expo toolchain (not first-party code). Run `npm audit` to review before a production release; avoid `npm audit fix --force` without testing — it can silently jump major versions in the RN/Expo dependency tree and break compatibility.
- Everything in this scaffold has been verified end-to-end (`npm run lint`, `typecheck`, `test`, and `build` all pass in both projects as of this writing) — but re-run them after your first `npm install`, since dependency resolution can shift as the ecosystem moves.

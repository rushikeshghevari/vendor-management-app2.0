# Project Structure

Full folder-by-folder reference for the monorepo. For *why* it's organized this way, see [ARCHITECTURE.md](ARCHITECTURE.md).

## Repository Root

```
.
├── .editorconfig
├── .gitignore
├── .lintstagedrc.mjs        # repo-wide lint-staged config (path-scoped to each project via --prefix)
├── .husky/                  # git hooks (pre-commit → lint-staged)
├── package.json             # repo-tooling-only root: hosts Husky/lint-staged only — NOT an npm workspaces root; backend/ and mobile/ are fully independent npm projects
├── README.md
├── SETUP.md
├── ARCHITECTURE.md
├── PROJECT_STRUCTURE.md     # this file
├── CONTRIBUTING.md
├── CHANGELOG.md
├── CODING_STANDARDS.md
├── backend/
└── mobile/
```

## Backend (`backend/`)

```
backend/
├── .env.example             # documented env var template
├── .env.test                 # dummy values so `npm test` runs with no setup
├── eslint.config.mjs          # flat config: typescript-eslint + prettier
├── .prettierrc.json / .prettierignore
├── jest.config.js
├── package.json
├── tsconfig.json              # strict mode, path aliases, editor/ts-jest config
├── tsconfig.build.json        # extends tsconfig.json, excludes tests from dist/
├── uploads/                   # local file upload destination (UPLOAD_PATH)
└── src/
    ├── server.ts               # process entrypoint: connects DB, starts HTTP server, graceful shutdown
    ├── app.ts                   # Express app: middleware pipeline + route mounting
    │
    ├── config/                  # environment, MongoDB connection, Swagger wiring
    │   ├── env.ts                 # Zod-validated environment variables
    │   ├── db.ts                  # Mongoose connection lifecycle (Atlas-ready)
    │   ├── swagger.ts             # swagger-jsdoc wiring, served at /api-docs
    │   └── index.ts
    │
    ├── modules/                  # one folder per domain feature — see below
    │   └── index.ts                # aggregates every module's router under its base path
    │
    ├── shared/                    # cross-cutting infrastructure, never feature-specific
    │   ├── responses/               # ApiResponse / ApiError — the only response/error shape used
    │   ├── logger/                  # Winston logger + Morgan stream adapter
    │   ├── constants/                # Role enum, HTTP status codes
    │   ├── validators/               # reusable Zod primitives (pagination, ObjectId, date range)
    │   ├── helpers/                   # pure helpers (pagination math, ...)
    │   ├── upload/                     # Multer configuration
    │   ├── email/                       # provider interface — not implemented (future)
    │   ├── whatsapp/                     # provider interface — not implemented (future)
    │   ├── pdf/                           # generator interface — not implemented (future)
    │   └── ai/                             # OCR/AI provider interface — not implemented (future)
    │
    ├── middlewares/                # auth (JWT verify), role (RBAC), validate (Zod), upload, error, notFound
    ├── types/                       # Express Request augmentation, common shared types
    ├── utils/                        # asyncHandler, etc.
    ├── docs/                          # docs/openapi.ts — base OpenAPI definition
    └── tests/                          # Jest setup + the one smoke test (GET /health)
```

### Every module in `src/modules/` follows this exact skeleton

```
modules/<module-name>/
├── <module-name>.routes.ts        # Router — endpoints not yet declared
├── <module-name>.controller.ts    # <PascalName>Controller — empty class
├── <module-name>.service.ts       # <PascalName>Service — empty class
├── <module-name>.model.ts         # no schema defined yet
├── <module-name>.validation.ts    # Zod request schemas — none yet
├── <module-name>.dto.ts           # request/response payload types — none yet
├── <module-name>.constants.ts     # module-scoped constants — none yet
├── <module-name>.types.ts         # module-scoped domain types — none yet
└── index.ts                        # public surface: router + controller + service exports
```

The 16 modules: `auth`, `departments`, `users`, `requirements`, `quotations`, `director`, `vendors`, `purchase-orders`, `grn`, `invoices`, `accounts`, `payments`, `dashboard`, `reports`, `notifications`, `settings`.

## Mobile (`mobile/`)

```
mobile/
├── .env.example
├── App.tsx                    # composition root: providers → navigation
├── app.config.ts               # dynamic Expo config (TypeScript)
├── babel.config.js              # babel-preset-expo + nativewind/babel + reanimated plugin (last)
├── metro.config.js               # withNativeWind(getDefaultConfig(...))
├── tailwind.config.js             # NativeWind preset + design tokens (twin of src/theme/*)
├── global.css                      # @tailwind base/components/utilities
├── nativewind-env.d.ts               # NativeWind className typing
├── eslint.config.mjs                  # flat config: eslint-config-expo + prettier
├── .prettierrc.json / .prettierignore
├── tsconfig.json                       # extends expo/tsconfig.base, strict, path aliases
├── package.json
└── src/
    ├── modules/                  # one folder per domain feature — see below
    │
    ├── components/                # cross-feature reusable UI primitives
    │   ├── Button/  Input/  Card/  Modal/  Header/  Loader/  Badge/  EmptyState/  ErrorState/
    │   └── index.ts
    │
    ├── navigation/
    │   ├── AuthStack.tsx            # unauthenticated flow — no screens registered yet
    │   ├── MainStack.tsx             # wraps BottomTabs, room for pushed detail screens
    │   ├── BottomTabs.tsx             # authenticated tab bar — no screens registered yet
    │   ├── RootNavigator.tsx           # switches Auth/Main based on persisted auth state
    │   ├── ProtectedRoute.tsx           # role-aware guard component
    │   ├── linking.ts                    # deep linking config (expo-linking prefixes)
    │   └── types.ts                       # every navigator's param list
    │
    ├── store/
    │   ├── index.ts                # configureStore + redux-persist + RTK Query listeners
    │   ├── hooks.ts                  # typed useAppDispatch / useAppSelector
    │   ├── rootReducer.ts             # combineReducers(auth, baseApi)
    │   ├── persistConfig.ts            # AsyncStorage-backed, whitelists only `auth`
    │   └── slices/auth.slice.ts         # session state shape (user, accessToken, isAuthenticated)
    │
    ├── api/
    │   ├── axiosInstance.ts          # shared Axios instance + auth/refresh interceptors
    │   ├── axiosBaseQuery.ts           # adapts axiosInstance to RTK Query's BaseQueryFn
    │   ├── baseApi.ts                   # the single createApi(...) every module injects into
    │   └── endpoints.ts                  # API path segments, mirroring backend module mounts
    │
    ├── services/                  # cross-cutting client services (secure storage, ...)
    ├── hooks/                       # generic reusable hooks (useDebounce, ...)
    ├── constants/                     # Role enum (mirrors backend), storage keys
    ├── theme/                          # colors, typography, spacing, radius, shadows
    ├── utils/                           # generic helpers (formatDate, formatCurrency)
    ├── types/                            # global types, env.d.ts, API envelope types
    └── assets/                            # images/ icons/ fonts/ (empty, .gitkeep only)
```

### Every module in `src/modules/` follows this exact skeleton

```
modules/<module-name>/
├── screens/                        # empty — no screens implemented yet
├── components/                     # empty — feature-scoped components, none yet
├── services/<module-name>.api.ts   # baseApi.injectEndpoints({ endpoints: () => ({}) }) — none yet
├── hooks/                           # empty — feature-scoped hooks, none yet
├── types/<module-name>.types.ts     # empty — domain types, none yet
└── index.ts                          # public surface
```

Same 16 modules as the backend, so a feature maps 1:1 across the stack.

## What's Intentionally Empty

Every `.ts`/`.tsx` file described as "none yet" / "not yet declared" above compiles and lints cleanly as-is (verified: `npm run typecheck`, `npm run lint`, and `npm test` all pass in both projects) but contains no business logic, schemas, endpoints, or screens — exactly per the current project stage. See [CHANGELOG.md](CHANGELOG.md) for what's implemented vs. deferred.

# Contributing

## Branching

- `main` — always deployable.
- `develop` — integration branch for the next release (if/when release trains are needed).
- Feature branches: `feature/<module>-<short-description>` (e.g. `feature/vendors-crud`).
- Fix branches: `fix/<module>-<short-description>`.
- Chore/infra branches: `chore/<short-description>`.

## Commit Messages

Follow [Conventional Commits](https://www.conventionalcommits.org/):

```
<type>(<scope>): <short summary>

[optional body]
[optional footer]
```

- `type`: `feat`, `fix`, `chore`, `refactor`, `docs`, `test`, `style`, `perf`, `build`, `ci`
- `scope`: module or project name, e.g. `auth`, `vendors`, `mobile`, `backend`

Example: `feat(purchase-orders): add PO model and creation service`

## Pull Requests

1. Branch from the latest `main` (or `develop`, if in use).
2. Keep PRs scoped to a single module or concern where possible — cross-module PRs slow review and increase merge risk.
3. Ensure the following pass locally before opening a PR:
   - `npm run lint` (backend and/or mobile, whichever changed)
   - `npm run build` (backend) / a successful Expo bundle (mobile)
   - `npm test` (backend)
4. Fill out the PR description: what changed, why, and how it was tested.
5. At least one review approval is required before merge.
6. Squash-merge to keep history linear; the squash commit message must itself follow Conventional Commits.

## Code Review Checklist

- [ ] Follows [CODING_STANDARDS.md](CODING_STANDARDS.md) naming and layering rules
- [ ] No business logic outside `service` layers (backend) or hooks/services (mobile)
- [ ] No hardcoded config, roles, or magic strings
- [ ] New environment variables added to the relevant `.env.example`
- [ ] New shared logic placed in `shared/` (backend) or `src/utils`/`src/components` (mobile), not duplicated
- [ ] Tests added/updated for new backend logic
- [ ] No secrets, credentials, or `.env` files committed

## Reporting Issues

Include: environment (backend/mobile), reproduction steps, expected vs. actual behavior, and relevant logs/screenshots. Security-sensitive issues should be reported privately rather than as a public issue.

// Repo-wide lint-staged config. Runs each project's own ESLint + Prettier
// against staged files, scoped by path. backend/ and mobile/ are
// independent npm projects (not workspaces) — `--prefix` runs each
// script against that project's own package.json and node_modules,
// which is the non-workspace equivalent of `--workspace`.
export default {
  'backend/**/*.{ts,js}': (files) => {
    const rel = files.map((f) => f.split('backend/')[1]).join(' ');
    return [`npm run lint:fix --prefix backend -- ${rel}`, `npm run format --prefix backend -- ${rel}`];
  },
  'mobile/**/*.{ts,tsx,js,jsx}': (files) => {
    const rel = files.map((f) => f.split('mobile/')[1]).join(' ');
    return [`npm run lint --prefix mobile -- --fix ${rel}`, `npm run format --prefix mobile -- ${rel}`];
  },
  '*.md': ['prettier --write'],
};

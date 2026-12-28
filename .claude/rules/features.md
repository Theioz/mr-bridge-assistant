# Feature Development Protocol

When planning new features or making non-trivial changes:

1. **Create a feature branch** first:
   ```bash
   git checkout -b feature/<short-description>
   ```
2. Implement changes on the branch
3. Open a pull request — do not push directly to `main`
4. PR title format: `feat: <description>` / `fix: <description>` / `chore: <description>`
5. Run the browser tests a change touches before pushing: `npm run smoke:up`, then
   `npm run smoke -- <spec name>` (see `docs/smoke-testing.md`). A change to `smoke/seed.sql` or a
   migration needs at least `smoke:up`. CI is the second look, not the first.
6. Related issues go in one PR, not a stack of PRs on each other: every PR in a stack repeats the
   full CI run, and one mistake fails all of them.

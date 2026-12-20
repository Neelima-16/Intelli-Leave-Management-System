---
name: repo-git-hygiene
description: Repository hygiene, forbidden paths, Conventional Commits, and pre-commit verification rules for Intelli Leave Management System. Apply on every git add, commit, push, and PR.
---

# Repository Git Hygiene Rules

Apply these rules before **every** commit and push.

## 1. Forbidden Paths — Never Stage or Commit

- `graphify-out/` (local agent/graph cache — **must stay in `.gitignore`, never commit**)
- `.env`, `.env.*` (keep only `.env.example`)
- `*.local`
- `node_modules/`
- `dist/`, `dist-ssr/`, `.vite/`
- `backend/uploads/` (runtime uploaded attachments)
- `*.log`, `*.swp`, `.DS_Store`, `Thumbs.db`
- Any secrets, API keys, JWT secrets, database URLs, or plaintext OTP codes

## 2. Explicit Staging Only

Never run blind `git add -A` or `git add .`. Always stage explicit paths:

```bash
git add path/to/file1 path/to/file2
git diff --cached --stat
```

Double-check that none of the forbidden paths above appear in `git status` or `git diff --cached`.

## 3. Conventional Commits Format

```text
<type>(<scope>): <imperative lowercase summary>
```

Allowed types:
- `feat`: New feature or route
- `fix`: Bug fix or contract drift fix (linked to a GitHub Issue)
- `docs`: Documentation / OpenAPI / README updates
- `test`: Unit, integration, or regression tests
- `refactor`: Code restructure with no behavior change
- `chore`: Tooling, skills, templates, dependencies, config
- `ci`: GitHub Actions / automation workflows

Keep each commit atomic, focused, and passing build/tests.

## 4. Merge & History Policy

- Target branch: `main`
- Never force-push (`git push --force`) to `main`
- Never commit directly to `main`
- Merge strategy: **Squash and merge** (`gh pr merge --squash --delete-branch`)
- Always delete merged feature/fix branches locally and remotely

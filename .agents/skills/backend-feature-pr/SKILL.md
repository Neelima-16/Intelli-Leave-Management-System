---
name: backend-feature-pr
description: Mandatory workflow for implementing any new feature in Intelli Leave Management System. Enforces 1 feature = 1 dedicated branch = 1 Pull Request merged via Squash and Merge.
---

# Backend Feature PR Workflow

Every new feature in this repository **must** follow this exact lifecycle. Never push directly to `main`.

## 1. Sync `main` and Create Feature Branch

```bash
git checkout main
git pull --ff-only origin main
git checkout -b feat/stage-<N>-<short-slug>
```

Branch naming rules:
- Use lowercase kebab-case only.
- Match the roadmap stage: `feat/stage-1-scaffold-db`, `feat/stage-2-auth-core`, `feat/stage-5-leave-balances`.
- One logical feature per branch — never bundle unrelated stages or fixes.

## 2. Implement & Test

- Follow `docs/api/openapi.yaml` and `docs/BACKEND_API_CONTRACT.md` strictly.
- Add unit/integration tests covering happy paths, RBAC, validation, and edge cases.
- Run verification before committing:
  ```bash
  # Backend (once Stage 1 is merged)
  cd backend && npm run build && npm test
  # Frontend (whenever contract/env/proxy files change)
  npm run build
  ```

## 3. Atomic Conventional Commits

Follow `.agents/skills/repo-git-hygiene/SKILL.md`:
- Stage explicit file paths (`git add <file1> <file2>`).
- Never stage `graphify-out/`, `.env*` (except `.env.example`), `node_modules/`, `dist/`, or `backend/uploads/`.
- Format: `feat(<scope>): <imperative summary>` and `test(<scope>): <imperative summary>`.

## 4. Push & Open Pull Request

```bash
git push -u origin feat/stage-<N>-<short-slug>
gh pr create \
  --base main \
  --head feat/stage-<N>-<short-slug> \
  --title "feat(stage-<N>): <concise feature title>" \
  --label "stage:<N>,type:feature" \
  --body-file .github/pull_request_template.md
```

Populate the PR body with:
- Stage & summary of changes
- Routes implemented (method + path)
- Exact test & build commands run with pass/fail output
- Checklist confirming no ignored files or secrets are included

## 5. Squash Merge & Clean Up

After checks/review pass:
```bash
gh pr merge --squash --delete-branch
git checkout main && git pull --ff-only origin main
```

Verify the branch is deleted locally and remotely.

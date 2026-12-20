---
name: github-issue-fix
description: Mandatory workflow for every bug fix, contract/OpenAPI drift fix, security fix, or regression. Enforces 1 fix = 1 independent GitHub Issue = 1 fix branch = 1 PR that auto-closes the issue on Squash Merge.
---

# GitHub Issue & Fix Workflow

Every fix in this repository **must** start with an independent GitHub Issue and end with a Pull Request that automatically closes it upon Squash Merge. Never bundle a fix into an unrelated feature branch.

## 1. Open an Independent GitHub Issue First

```bash
gh issue create \
  --title "fix(<scope>): <concise problem description>" \
  --label "type:fix" \
  --body "## Summary
<what is broken or drifted>

## Steps to Reproduce
1. ...

## Expected vs Actual
- Expected: ...
- Actual: ...

## Acceptance Criteria
- [ ] Root cause fixed with minimal diff
- [ ] Regression test or spec check added
- [ ] Build & tests pass"
```

Note the returned issue number (`#<ISSUE>`).

## 2. Create Fix Branch Linked to Issue

```bash
git checkout main
git pull --ff-only origin main
git checkout -b fix/#<ISSUE>-<short-slug>
```

Example: `fix/#2-openapi-cover-routes`

## 3. Apply Minimal Fix & Add Regression Test

- Fix only the root cause scoped to `#<ISSUE>`.
- Add a regression test (or schema validation check for spec fixes).
- Run builds and relevant tests before committing.

## 4. Commit & Push

Follow `.agents/skills/repo-git-hygiene/SKILL.md`:
```bash
git add <explicit files>
git commit -m "fix(<scope>): <imperative summary> (refs #<ISSUE>)"
git push -u origin fix/#<ISSUE>-<short-slug>
```

## 5. Open PR with Auto-Close Keyword

The PR body **must** contain `Closes #<ISSUE>` on its own line:
```bash
gh pr create \
  --base main \
  --head fix/#<ISSUE>-<short-slug> \
  --title "fix(<scope>): <concise fix title>" \
  --label "type:fix" \
  --body "Closes #<ISSUE>

## Root Cause
...

## Fix Summary
...

## Verification
- [x] Build & tests passed
- [x] No ignored files staged (\`graphify-out/\`, \`.env*\`, \`uploads/\`)"
```

## 6. Squash Merge & Confirm Issue Closure

```bash
gh pr merge --squash --delete-branch
gh issue view <ISSUE> --json state,closedAt
git checkout main && git pull --ff-only origin main
```

Confirm `state` is `CLOSED`.

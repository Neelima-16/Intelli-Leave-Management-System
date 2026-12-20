# Repository Agent & Git Workflow Guidelines

All contributors and AI agents working in this repository **must** follow these mandatory workflows:

1. **Git Hygiene (Every Commit):** Read and follow [`.agents/skills/repo-git-hygiene/SKILL.md`](.agents/skills/repo-git-hygiene/SKILL.md).
   - **Never commit `graphify-out/`** (it is in `.gitignore` as a local cache).
   - **Never commit `.env*`** (except `.env.example`), `*.local`, `node_modules/`, `dist/`, or `backend/uploads/`.
   - Use explicit `git add <file>` and Conventional Commits.
2. **New Features:** Read and follow [`.agents/skills/backend-feature-pr/SKILL.md`](.agents/skills/backend-feature-pr/SKILL.md).
   - **1 feature = 1 dedicated branch (`feat/stage-<N>-<slug>`) = 1 Pull Request.**
   - Merge into `main` via **Squash and merge** (`gh pr merge --squash --delete-branch`).
3. **Bug & Contract Fixes:** Read and follow [`.agents/skills/github-issue-fix/SKILL.md`](.agents/skills/github-issue-fix/SKILL.md).
   - **1 fix = 1 independent GitHub Issue = 1 fix branch (`fix/#<ISSUE>-<slug>`) = 1 PR (`Closes #<ISSUE>`).**
   - Verify the issue auto-closes after Squash Merge.
4. **Never push directly to `main`.**

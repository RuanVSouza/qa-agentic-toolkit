# Layer 2 — Test → Release

How a set of tested tickets becomes a closed, traceable release: opening, progress tracking,
closing, tagging, and cleanup.

Cross-cutting rules live in [`../AGENTS.md`](../AGENTS.md). The per-ticket flow that feeds this
one is [`card-workflow.md`](card-workflow.md).

---

## Concept

- A **release** is a set of QA-tested tickets closed together and marked with a **git tag**.
- **Specs are permanent.** They accumulate across releases, organized by module; the git tag marks
  the state of each release. To see the specs as of an old release:
  `git checkout qa-2026-08-17 -- tests/`.
- **`coverage/index.json` is the persistent coverage map** — never deleted. Each entry's `tag`
  field is filled in when the release closes.
- **`coverage/released.json`** lists the releases already confirmed on `main` — it grows by one
  entry per closed release.
- **`tasks/*.md` are session context** — deleted when the release closes.
- Never mix specs from different releases without tagging the cut point.

### Tag scheme

Tags are ISO-dated: **`qa-YYYY-MM-DD`**, where the date is the day the release closed.

```
git tag                 qa-2026-08-17
coverage/index.json     "release": "2026-08-03_2026-08-16", "tag": "qa-2026-08-17"
coverage/released.json  { "tag": "qa-2026-08-17", "release": "2026-08-03_2026-08-16", ... }
docs/releases/          2026-08-03_2026-08-16.md
```

The tag says *when the release closed*; the `release` field says *which window of work it covers*.
Both are needed: they answer different questions, and neither is derivable from the other.

---

## 🚦 Trigger: starting any new ticket

Before creating `tasks/<n>.md`, sync with the remote and check the release state:

```bash
git checkout main && git pull --rebase origin main
git tag --sort=-version:refname | head -5
git log --oneline -5
```

> ⚠️ **The pull comes before anything else.** Another QA engineer may have committed a spec and a
> `coverage/index.json` entry since your last session. Starting a ticket on a stale branch
> guarantees a conflict in `coverage/index.json` — the one file everybody writes to — right when
> you go to push.

If **no tag exists at all**, ask:

> "Are you starting a new release or continuing the previous one? If it's a new one, was the
> previous release tagged?"

Only continue once the answer is clear.

---

## ✅ Trigger: every test case green on `main`

When the last ticket of the session has all its cases green in the confirmation run and the
`[QA Passed] 🤖` comment is posted, **always** ask:

> "Everything passed the confirmation run. Was this the last delivery of the release? If so, we
> can close and tag it now."

If the user confirms, run the closing flow below.

---

## 🔁 Release closing flow

### Step 1 — Confirm the prerequisites

Before closing, confirm **every** ticket in the release has:

- [ ] A confirmation run on `main` with results recorded in `tasks/*.md`
- [ ] The `[QA Passed] 🤖` comment on the issue
- [ ] The QA field filled in on the issue body
- [ ] An entry in `coverage/index.json` (added in Step 6 of the ticket flow)

If anything is missing, list it and ask whether to close anyway. Closing with a gap is a valid
decision — closing without knowing about the gap is not.

### Step 2 — Determine the tag

```bash
git tag --sort=-version:refname | head -5
```

Show the existing tags and propose today's date as the new tag (`qa-YYYY-MM-DD`). Confirm with the
user before using it — a release that closes the day after the work window ends is normal, and the
date should be the real close date, not backdated to make the numbers look tidy.

### Step 3 — Update the coverage index and commit

List what changed since the last tag:

```bash
git diff $(git describe --tags --abbrev=0)..HEAD --name-only
```

With the tag decided in Step 2, update `coverage/index.json`: set `"tag": "qa-YYYY-MM-DD"` on
every entry still holding `null`. Then append the release to `coverage/released.json`:

```json
{
  "tag": "qa-2026-08-17",
  "release": "2026-08-03_2026-08-16",
  "closed": "2026-08-17",
  "tickets": [42, 57, 61]
}
```

> ℹ️ `released.json` carries the window and the ticket list, not just the tag name, so the summary
> generator ([`release-summary.md`](release-summary.md)) can build a release page without
> re-deriving the period from the index.

Stage and show the status:

```bash
git add tests/ coverage/
git status
```

Show it to the user. If approved:

```bash
git commit -m "release(qa): qa-2026-08-17 — #42, #57, #61"
```

Use the real issue numbers from the release.

### Step 4 — Create and push the tag

```bash
git tag qa-2026-08-17
git push origin main --tags
```

Confirm it landed:

```bash
git tag --sort=-version:refname | head -3
```

### Step 5 — Clear the session contexts

```bash
rm tasks/*.md
```

> ⚠️ Do not delete `tasks/` if any ticket still has work not yet posted to its issue.
> ⚠️ Never delete `tests/` or `coverage/` — specs and the index are permanent.

### Step 6 — Confirm a clean state

```bash
git status
git log --oneline -5
```

Show the result. The release is closed when:

- `tasks/` is empty (or holds only tickets belonging to the next release)
- The tag is visible in the log
- Every ticket of the release has its `tag` filled in `coverage/index.json`
- `coverage/released.json` includes the new release
- `git status` is clean

---

## 🔍 Reference commands

| Goal | Command |
|---|---|
| List every tag | `git tag --sort=-version:refname` |
| What changed since the last tag | `git diff $(git describe --tags --abbrev=0)..HEAD --name-only` |
| Run the whole suite | `npx playwright test tests/` |
| Run one release's tests | filter `coverage/index.json` by `tag` → `npx playwright test --grep "@QA-42\|@QA-57"` |
| See the specs as of an old release | `git checkout qa-2026-08-17 -- tests/` |
| What changed between two releases | `git log qa-2026-08-03..qa-2026-08-17 --oneline` |
| Everything automated and released | `coverage/released.json` → filter `coverage/index.json` by `tag` |

---

## ⚠️ General rules

- **Never close a release without tagging it** — without a tag there is no way to know where the
  next one starts
- **Never delete `tasks/*.md` before committing** — you lose the record of what was done
- **Never delete `tests/` or `coverage/`** — specs and the index are permanent across releases
- **If the user asks to "clean up the project"**, run the closing flow — don't just delete files
- **If no tag exists yet**, use today's date as the first one and create it before continuing

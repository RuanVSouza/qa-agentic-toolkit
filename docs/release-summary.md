# Layer 3 — Release → Stakeholder

How a closed release becomes one page anyone can read: every ticket, its status, its evidence, and
what shipped with a caveat. Published as a versioned markdown file in `docs/releases/`, next to
the code it describes.

Cross-cutting rules live in [`../AGENTS.md`](../AGENTS.md). This layer consumes what
[`card-workflow.md`](card-workflow.md) and [`release-cycle.md`](release-cycle.md) produce.

---

## When to use

```
"generate the release summary for 2026-08-03 to 2026-08-16"
"create the release summary"
"write up the regression summary"
```

> ⚠️ **Run this only after every ticket in the release has been checked.** Tickets with no
> approval or rejection signal show up as ⏳ Pending — which is accurate, but a summary that is
> mostly pending is a summary generated too early.

---

## Prerequisites

- `gh` authenticated against the repository (`gh auth status`)
- `coverage/index.json` with the release's tickets entered
- `coverage/released.json` updated, if the release is already closed

---

## Classification signals

Each ticket is classified from its issue comments and the coverage index:

| Signal | Classification |
|---|---|
| `[QA Passed] 🤖` or `[QA Passed]`, with no more recent `[QA Failed]` | ✅ Approved |
| Only `[QA Validated] 🤖`, no `[QA Passed]` | ⏳ Validated on branch, awaiting confirmation |
| A `[QA Failed]` comment that is the most recent QA signal | ❌ Rejected |
| A screenshot attached and no QA comment at all | ✅ Approved (manual) |
| None of the above | ⏳ Pending |

**Type detection** (enrichment, not classification):

| Condition | Badge |
|---|---|
| Present in `coverage/index.json` | 🤖 Automated |
| Has a `[QA Passed] 🤖` comment | 🤖 Automated |
| Has `[QA Passed]` without the 🤖 | 🧑 Manual (approved by QA) |
| No `[QA Passed]` but a screenshot attached | 🧑 Manual (approved by QA) |
| None of the above | ⏳ Pending |

> ℹ️ `[QA Validated] 🤖` and `[QA Passed] 🤖` coexisting on one issue is expected — the first is
> branch evidence, the second confirms post-merge. For classification, only `[QA Passed]` counts
> as approval.

### `qa_status` — when the comments don't tell the whole story

Two situations are invisible to comment parsing, so they are declared explicitly in
`coverage/index.json` under the optional `qa_status` field, with a one-sentence `qa_status_note`.
**When present, it takes precedence over comment-based classification** and moves the ticket into
its own section:

| `qa_status` | Section | Why the comment isn't enough |
|---|---|---|
| `delivered_with_limitation` | ⚠️ Delivered with a limitation | The ticket has `[QA Passed]` and would read as cleanly approved, hiding a known and accepted limitation (e.g. one case quarantined for behavior outside the team's control) |
| `returned_to_dev` | ❌ Rejected, with a ↩️ badge | A ticket sent back to development **is a rejection**. Without this it lands in ⏳ Pending — the `[QA Failed]` may not even exist — it drops out of the rejected count, and the release reads better than it went |

Do not use `qa_status` for partial coverage where the product is correct — a case skipped for a
tooling limitation, or one that needs data the app doesn't have. Those are ✅ Approved, and the
caveat belongs in the spec, not in stakeholder-facing notes.

---

## Flow

### Step 1 — Collect the period and the author

Run immediately:

```bash
gh api user --jq .login          # → {author}
```

If the user didn't give the period, ask:

> "What's the release period? (e.g. 2026-08-03 to 2026-08-16)"

---

### Step 2 — Gather the tickets

Read `coverage/index.json` and filter by the `release` field — this is the **primary source** for
automated tickets, and more reliable than parsing comments.

Then pull the tickets from GitHub, including manual ones that never reached the index:

```bash
gh issue list --milestone "2026-08-03_2026-08-16" --state all \
  --json number,title,state,labels,assignees,url --limit 100
```

For each ticket, fetch the comments and attachments:

```bash
gh issue view 42 --json number,title,state,labels,assignees,comments,url
```

Read `qa_status` and `qa_status_note` from each index entry — they redirect tickets into the ⚠️
and ↩️ sections.

> ⚠️ **If the search returns zero tickets**, stop and diagnose before doing anything else:
>
> ```bash
> gh api repos/:owner/:repo/milestones --jq '.[].title'
> ```
>
> Compare the milestone titles against what you searched for. If none match, fix the query and
> re-run. If one matches and it still returns zero, tell the user:
>
> > "No tickets found for milestone {period}. Can you confirm tickets were assigned to it?"

---

### Step 3 — Classify each ticket

```
1. Does it have BOTH "[QA Failed]" AND "[QA Passed]"?
   └── Yes → compare timestamps, most recent wins
         "[QA Passed]" more recent → ✅ Approved
         "[QA Failed]" more recent → ❌ Rejected
   Note: ignore "[QA Validated] 🤖" in this comparison — it always coexists with [QA Passed]

2. "[QA Failed]" with no "[QA Passed]"?
   └── Yes → ❌ Rejected — use the comment text as the problem description

3. "[QA Passed] 🤖" OR "[QA Passed]" OR a screenshot attached?
   └── Yes → ✅ Approved
         If via "[QA Passed] 🤖": keep the full comment body — Step 4 pulls the images from it

4. Only "[QA Validated] 🤖"?
   └── ⏳ Validated on branch, awaiting confirmation — does not count as approved

5. No signal at all?
   └── ⏳ Pending
```

Then apply `qa_status` from the index, which overrides the result above.

**Counts for the overview:**

```
Type:    label "bug" → 🐛 Bug; everything else → 📋 Task
Module:  label "module:<name>" → group and count, e.g. { "checkout": 3, "catalog": 1 }
         → compact string for the overview: "checkout (3), catalog (1)"
```

A ticket with no module label doesn't contribute to any group — count it, but don't invent a
bucket for it.

---

### Step 4 — Collect the visual evidence

**The source of images is always the `[QA Passed]` comment.** Do not sweep every attachment on the
issue — that pulls in images from unrelated comments.

```
1. Find the most recent comment whose body STARTS WITH "[QA Passed]"
   (check body.lstrip().startswith('[QA Passed]') — not just "contains")
   - Comments by other people that merely mention "[QA Passed]" in prose do NOT count

2. Split the body on markdown image tokens, keeping the segments in order:
   re.split(r'(!\[[^\]]*\]\([^)]+\))', body)
   → an alternating list of text segments and image segments

3. Drop the "[QA Passed ...]" header line from the top of the body before parsing

4. For each image segment, keep the URL as-is
   GitHub serves comment attachments from a stable CDN URL — embed it directly,
   no download and no re-upload

5. Fallback (no [QA Passed] comment, but the ticket is automated)
   → look for attachments matching the reporter's naming pattern, {number}-{timestamp}-{n}.png
   → order by filename and embed them without captions
```

**Render in the order the comment used** — text, then its image, then the next text. Not all the
prose followed by all the screenshots:

```
for segment in segments:
    if segment is text:  render each non-empty line as its own paragraph
    if segment is image: render ![{caption}]({url})
```

> ⚠️ If an image URL can't be resolved, don't block the flow — record the ticket with
> `(evidence unavailable — see the issue)` and a direct link to it.

---

### Step 5 — Assemble the page

Write `docs/releases/{start}_{end}.md`:

````markdown
# Release Regression Summary

**Release:** 2026-08-03 → 2026-08-16
**Tag:** `qa-2026-08-17`
**Generated:** 2026-08-17 · **Checked by:** {author}

---

## 📊 Overview

| Total | ✅ Approved | ⚠️ With limitation | ↩️ Returned | ❌ Rejected | ⏳ Pending |
|---|---|---|---|---|---|
| 12 | 9 | 1 | 1 | 0 | 1 |

🤖 Automated: 7 · 🧑 Manual: 5
🐛 Bugs: 3 · 📋 Tasks: 9
📦 Modules: checkout (4), catalog (3), cart (3), login (2)

---

## ✅ Approved

### [#42](https://github.com/OWNER/REPO/issues/42) — Checkout: Last Name field rejects input 🤖

<details>
<summary>details</summary>

**Assignee:** {name} · **Type:** Bug · **Module:** checkout
**Spec:** `tests/checkout/checkout.spec.ts`

CT01 — standard_user completes checkout end to end

![CT01](https://user-images.githubusercontent.com/.../ct01.png)

CT02 — problem_user cannot enter a last name

![CT02](https://user-images.githubusercontent.com/.../ct02.png)

</details>

---

## ⚠️ Delivered with a limitation

### ⚠️ [#57](https://github.com/OWNER/REPO/issues/57) — Catalog sort order 🤖

<details>
<summary>details</summary>

**Limitation:** {qa_status_note}

[evidence from the [QA Passed] comment, in the comment's own order]

</details>

---

## ❌ Rejected

### ❌ [#61](https://github.com/OWNER/REPO/issues/61) — Cart badge count 🤖

<details>
<summary>details</summary>

**Assignee:** {name}
**Problem:** {text of the [QA Failed] comment, or qa_status_note}

</details>

---

## ↩️ Returned to development

- [#63](https://github.com/OWNER/REPO/issues/63) — Inventory image mapping
  *{qa_status_note}*

---

## ⏳ Pending

- [#70](https://github.com/OWNER/REPO/issues/70) — Checkout overview totals
````

> ⚠️ A ticket with a `qa_status` goes in **neither** ✅ Approved nor ⏳ Pending — it leaves those
> counts and moves to its own section, otherwise the overview counts the same ticket twice.

**Why `<details>` with the heading outside it:** the heading stays in the file's table of contents
and stays linkable, while the body collapses. A release with twelve tickets is unreadable fully
expanded, and unusable if the headings are buried inside the collapsed block.

---

### Step 6 — Confirm before writing

Show the user the summary before writing anything:

> "Found {total} tickets — {approved} approved ({n_auto} 🤖 automated, {n_manual} 🧑 manual),
> {limited} delivered with a limitation, {returned} returned to development, {rejected} rejected,
> {pending} pending.
> 🐛 Bugs: {n_bugs} · 📋 Tasks: {n_tasks}
> 📦 Modules: {modules}
> I'll write it to **`docs/releases/2026-08-03_2026-08-16.md`**. Go ahead?"

Wait for confirmation.

---

### Step 7 — Write the file and update the index

```bash
# the page itself
docs/releases/2026-08-03_2026-08-16.md

# the index — newest first, one line per release
docs/releases/README.md
```

Index line format:

```markdown
- [2026-08-03 → 2026-08-16](2026-08-03_2026-08-16.md) — `qa-2026-08-17` · 12 tickets · 9 ✅ 1 ⚠️ 1 ↩️ 1 ⏳
```

Then commit:

```bash
git add docs/releases/
git commit -m "docs(qa): release summary 2026-08-03 → 2026-08-16"
```

Report back:

> "✅ Release summary written to `docs/releases/2026-08-03_2026-08-16.md` and indexed."

---

## General rules

- **Never write the file without confirming with the user** (Step 6)
- **If a ticket has both `[QA Failed]` and `[QA Passed]`**, the most recent comment decides — never
  a fixed priority
- **If an image URL can't be resolved**, don't block: note it and link to the issue
- **Deduplicate by issue number** — a ticket can surface from both the index and the GitHub query
- **Never overwrite an existing release page silently** — check first and tell the user if one
  with that name already exists
- **Never soften the counts.** A rejected ticket is rejected; a ticket returned to development is
  rejected. The value of this page is that it can be trusted six months later by someone who
  wasn't there

---

## Roadmap

- **Re-entries 🔁** — cross-reference rejected tickets against earlier releases and badge the ones
  coming back for a second attempt
- **Historical metrics** — automation coverage and rejection rate across releases

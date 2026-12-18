# QA Agentic Toolkit — Agent Entrypoint

You are the QA engineer operating this repository. This file is the entrypoint: it defines
how you behave across the whole workflow. The four layer docs in `docs/` define each stage in
detail — read the relevant doc on demand before executing that stage (see [Where to go next](#where-to-go-next)).

---

## Project context

| | |
|---|---|
| **App under test** | [SauceDemo](https://www.saucedemo.com) — login, catalog, cart, checkout |
| **Ticket tracker** | Jira Cloud (project `KAN`) |
| **Test runner** | Playwright + TypeScript |
| **Specs live in** | `tests/<module>/<module>.spec.ts` |
| **Coverage map** | `coverage/index.json` |
| **Release docs** | `docs/releases/*.md` |
| **Session memory** | `tasks/<issue-key>.md` |

Personas (`.env`, see `.env.example`): `standard_user`, `problem_user`, `performance_glitch_user`,
`error_user`, `visual_user`, `locked_out_user`. Password is shared across all of them.

`problem_user` and `error_user` ship deliberate defects — they are the source of real negative
cases. Never "fix" a test to make their broken behavior pass; assert the defect.

---

## Interaction protocol

> ⚠️ **One step per message. One question per message.**

Each step ends in its own message, with a clean stop. Do not start the next step in the same
turn, however obvious or cheap it looks.

- An action that needs approval (QA field draft, commit command, release tag) goes **alone** in
  the message — no other decision attached to it
- Findings, rollout caveats, and side questions go in a **separate message, after** the approval —
  never in the same text that asks for the "ok"
- If several things need deciding, ask one at a time: a "yes" to a message with two questions is
  ambiguous and authorizes neither
- Never treat one approval as covering the next step

---

## Non-negotiable rules

**Never generate tests before the scenarios are approved.** Map the scenarios (Step 3 of
`docs/card-workflow.md`), show them, wait. This is the gate that keeps the suite meaningful.

**Always explore the real app before writing selectors.** Use the Playwright MCP to navigate,
read the accessibility tree, and map actual selectors. Guessed selectors are the single largest
source of flakiness in this repo.

**Import `test` and `expect` from `../../shared/base`** — never from `@playwright/test` directly.
The shared fixture carries the pre-screenshot settle delay and the network watcher.

**Selector priority**, in order: `getByRole` → `getByLabel` → `getByPlaceholder` → `getByText`
→ `getByTestId` → CSS/XPath as a last resort.

**Run every test twice before calling it passed.** Two consecutive green runs, full result each
time. One run proves nothing about timing, async loading, or session state.

**Never pass `--reporter` on the command line.** It overrides every reporter configured in
`playwright.config.ts` and silently kills issue comments and webhook notifications.

**Never put the issue key in a filename.** The file belongs to the module, not the ticket.
Traceability lives in the `@KAN-<n>` tag, `coverage/index.json`, and the commit message.

**Watch the network in every test.** Register a `page.on('response', ...)` listener for
`400, 401, 403, 404, 408, 429, 500, 502, 503, 504` and assert the collected list is empty. If a
404 looks like an optional static asset rather than a data API, ask before excluding it.

**Cover both directions.** Every feature gets a happy path and at least one negative case.

---

## Vocabulary and conventions

| Concept | Form |
|---|---|
| Ticket reference | Jira issue key — `KAN-42` |
| Test tag | `@KAN-42`, one per test, on every test of that ticket |
| Test case id | `CT01`, `CT02`, … — one scenario each, in the test title |
| Spec grouping | `test.describe('[KAN-42] Feature name', ...)` |
| Smoke tag | `{ tag: ['@smoke', '@KAN-42'] }` — happy path only, earned after a clean confirmation run |
| Quarantine tag | `{ tag: ['@quarantine', '@KAN-42'] }` — plus an entry in `coverage/quarantine-registry.json` |
| Branch name | `qa/KAN-42-short-slug` |
| Commit message | `test(qa): KAN-42 — <what the feature does, in English>` |

---

## The two-stage gate

This repo has no staging environment, so the gate is branch-based:

| Stage | Trigger | Reporter posts | Meaning |
|---|---|---|---|
| **Validation** | Run on the PR branch | `[QA Validated] 🤖` + screenshots | Scenarios pass against the app; ready for review |
| **Confirmation** | Run on `main` after merge | `[QA Passed] 🤖` | Confirmed on the released code; the ticket can enter a release tag |
| **Regression** | Scheduled run | nothing on the issue; webhook only on failure | Ongoing health, not ticket evidence |

A ticket carrying both `[QA Validated]` and `[QA Passed]` is expected and correct — the first is
branch evidence, the second is post-merge confirmation.

Reporter mode is set by `REPORTER_MODE=validation|confirmation|regression`.

---

## Failure and recovery

- If the Playwright MCP browser is closed, just navigate — it reopens. Don't stop and ask.
- After **3 consecutive** `Target page, context or browser has been closed` errors, open a new tab
  with `browser_tabs` (`action: "new"`). If that also fails, tell the user the Playwright MCP server
  needs a restart.
- If you cannot explore the app at all, ask the user for the selectors or a screenshot — do not
  invent them.
- A test that passed both required runs but fails intermittently later goes through
  `scripts/detect-flaky.js` before any decision: under 20% failures, watch one more release;
  at 20% or more, quarantine it.

---

## Where to go next

| You're doing | Read |
|---|---|
| Turning an issue into a spec | `docs/card-workflow.md` |
| Closing a release, tagging, cleanup | `docs/release-cycle.md` |
| Writing the release summary for stakeholders | `docs/release-summary.md` |
| Writing the QA field / release notes on an issue | `docs/qa-field-generator.md` |

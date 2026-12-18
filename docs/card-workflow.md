# Layer 1 — Ticket → Test

How a GitHub issue becomes a versioned Playwright spec, evidence on the issue, and an entry in
the coverage map. This is the innermost loop of the system; the other three layers consume what
it produces.

Cross-cutting rules (interaction protocol, selector priority, the two-stage gate) live in
[`../AGENTS.md`](../AGENTS.md) and are not repeated here.

**Worked example used throughout:** issue `#42 — [Bug] Checkout: Last Name field rejects input`.

---

## 🔁 The flow

> ⚠️ **One step per message. One question per message.**
> Each step ends in its own message, with a clean stop. Do not start the next step in the same
> turn, however obvious it looks.
> - An action needing approval (QA field draft, commit command) goes **alone** in the message
> - Findings and side questions come in a **separate message, after** the approval
> - Several things to decide? Ask one at a time — a "yes" to two questions authorizes neither
> - Never treat one approval as covering the next step

---

### Step 1 — Read the ticket

When the user gives you an issue (`#42`, or a GitHub URL):

1. Fetch it via the GitHub MCP or `gh issue view 42 --json title,body,labels,state,comments`
2. Extract and organize internally:
   - **Context** — which module, which personas are affected
   - **Bugs listed** — steps to reproduce, actual vs expected behavior
   - **Product changes** — specs and business rules
   - **Acceptance criteria** — the validation checklist
3. **Check the PR link.** The issue body should carry the PR that implemented the fix or feature,
   under `**PR:**`. That link is the traceability between ticket and code.
   - Missing? Say so and ask the assignee to fill it in — it belongs in the body, not a comment
   - More than one PR referenced? Confirm which ones actually belong to this ticket; unrelated
     work gets grouped by accident more often than you'd think
4. **Read the module spec** in `docs/specs/<module>.md`, if one exists (e.g. `docs/specs/checkout.md`
   for a checkout ticket). The spec is the source of truth for expected behavior — **above the
   ticket description**.
   - When the spec and the ticket disagree, **do not pick one**: record the divergence and take it
     to whoever decides. Ticket descriptions routinely summarize or over-generalize the spec
   - If there is no spec for the module, ask the user for it before judging scope — without one
     you can only verify what the ticket claims, not what the product requires

   > 📌 *Origin note:* in the system this repo is adapted from, `specs/` was a local, unversioned
   > cache synced from the product wiki, where the PM owned the pages and QA was read-only. Here
   > the specs are committed alongside the tests. The rule that survives is the ordering: **spec
   > outranks ticket**, and a divergence is a finding to escalate, never a spec to "correct".

5. **Before continuing**, check whether a context file already exists at `tasks/42.md`:
   - It exists → read it and resume from the step named in `Status`; do not restart from zero
   - It doesn't → create it now (format below)

#### Context file format (`tasks/<issue-number>.md`)

```markdown
# #42 — [Bug] Checkout: Last Name field rejects input

**Status:** Step 2 — Exploration
**Spec file:** `tests/checkout/checkout.spec.ts`
**Personas:** `standard_user` (control), `problem_user` (defect)
**Ticket type:** Bug

## Ticket summary
Checkout step one silently drops input in the Last Name field for some users. The form then
fails required-field validation even though the user typed a value.

## Scenarios (fill in after Step 3)
- CT01 — standard_user completes checkout end to end  _(happy path — @smoke candidate after a clean confirmation run)_
- CT02 — problem_user: Last Name field rejects typed input  _(defect assertion — never @smoke)_
- CT03 — empty required field shows the validation error  _(edge case — never @smoke)_

## Test results
- **Branch (validation):** CT01 ✅ CT02 ✅ CT03 ✅
- **Main (confirmation):** CT01 ✅ CT02 ✅ CT03 ✅  _(fill in after merge)_

## Open items
- [ ] Run the suite on the branch, twice
- [ ] Fill in the QA field on the issue
- [ ] Open the PR with spec + coverage/index.json
- [ ] Confirmation run on main  ← only after merge
- [ ] Consider promoting CT01 to @smoke  ← after a clean confirmation run
```

**Update this file after every completed step** — change `Status`, tick items to `[x]`, add
results. This is what lets a fresh session resume without re-explaining anything.

---

### Step 2 — Explore the live app

With the ticket read, open the Playwright MCP and navigate the real application.

> ⚠️ **Mandatory before any navigation:**
> 1. **Log out first** — regardless of who is logged in or whether the browser is already open
> 2. Log in with the persona the ticket is about
> 3. Confirm you are on the right screen before continuing

Session state leaking between personas is the most common cause of a scenario that "works" during
exploration and fails in CI. SauceDemo keeps the session in a cookie that survives navigation.

Base URL: `https://www.saucedemo.com` (set as `BASE_URL` in `.env`).

| Persona | Use it for |
|---|---|
| `standard_user` | Control — the behavior everything else is compared against |
| `problem_user` | Deliberate UI defects: broken images, sorting, and the `#42` last-name field |
| `performance_glitch_user` | Latency — surfaces missing waits and racy assertions |
| `error_user` | Deliberate failures partway through flows |
| `visual_user` | Layout defects |
| `locked_out_user` | Rejected at login with an error banner |

1. Log out, then log in as the persona named in the ticket
2. Navigate to the feature described. If the ticket gives no path, find it in the UI
3. Walk the relevant elements: inputs, buttons, list items, error containers
4. Map the **real selectors** — read the accessibility tree first (`browser_snapshot`), fall back
   to `data-test` attributes, which SauceDemo uses throughout
5. Record the initial state of the page: defaults, what data is loaded, what the layout looks like
6. Ask the user if anything is still unclear:
   - Which persona should the negative case use?
   - Is there behavior the ticket doesn't describe?

For `#42`, exploration answers a question the ticket doesn't: *how* does the field reject input —
does it stay empty, drop characters, or clear on blur? The assertion in CT02 depends on that
answer, and guessing it is how you write a test that passes for the wrong reason.

---

### Step 3 — Map the scenarios

With the ticket and the exploration in hand, list the scenarios **before writing any code**:

```
✅ CT01: standard_user completes checkout end to end
   - Precondition: logged in as standard_user, one item in the cart
   - Action: fill first name, last name, postal code → Continue → Finish
   - Expected: order confirmation is shown, cart badge is cleared

✅ CT02: problem_user cannot enter a last name
   - Precondition: logged in as problem_user, one item in the cart, on checkout step one
   - Action: type a value into the Last Name field
   - Expected: the field does not hold the typed value (defect asserted, not worked around)

✅ CT03: submitting with an empty required field shows the error
   - Precondition: logged in as standard_user, on checkout step one
   - Action: leave Last Name empty → Continue
   - Expected: the error container reads "Error: Last Name is required"
```

Present the scenarios to the user and **wait for confirmation or adjustments** before generating
any tests. This is the gate that keeps the suite meaningful — a spec written from an unapproved
scenario list tests what you assumed, not what the team needs covered.

---

### Step 4 — Write the spec and run it

After the scenarios are approved:

1. **Check whether a spec already exists** for the module in `tests/<module>/`:
   - It exists → add a new `describe('[QA-42] ...')` block inside the existing file
   - It doesn't → create a file named after the **module** (`checkout.spec.ts`, `catalog.spec.ts`)
   - ⚠️ **Never put the issue number in the filename.** The file belongs to the module, not the
     ticket. Traceability lives in the tag, `coverage/index.json`, and the commit message.
2. Follow the conventions:
   - **Import `test` and `expect` from `../shared/base`**, never from `@playwright/test` directly —
     the shared fixture carries the settle delay before automatic screenshots and the network watcher
   - Selector priority: `getByRole` → `getByLabel` → `getByPlaceholder` → `getByText` →
     `getByTestId` → CSS/XPath as a last resort
   - Group the ticket's tests in `describe('[QA-42] Feature name', () => { ... })`
   - Every test carries the ticket tag: `{ tag: '@QA-42' }`
   - Every test covers exactly one scenario from Step 3, and names its `CT` id in the title
   - Use `expect` with descriptive messages
   - **`@smoke`:** add `{ tag: ['@smoke', '@QA-42'] }` to the happy path only, and only after it
     passed the confirmation run on `main` with no retries. Promotion criteria: (1) passed on
     first try, no retry, (2) it's a happy path proving the feature loads, (3) the module is not
     under active development. Edge cases never get `@smoke`.
3. Add setup/teardown where it's needed (`beforeEach`, `afterEach`)
4. If behavior varies by persona, parameterize or duplicate the block with explicit context
5. Once the tests pass on the branch, the reporter posts `[QA Validated] 🤖` with screenshots
6. Add the ticket to `coverage/index.json`:

```json
"42": {
  "module": "checkout",
  "spec": "tests/checkout/checkout.spec.ts",
  "release": "<YYYY-MM-DD_YYYY-MM-DD>",
  "tag": null,
  "description": "Checkout form input handling across personas"
}
```

The `tag` field is filled in automatically when the release closes — leave it `null`.

#### Expected shape

```typescript
import { test, expect } from '../shared/base';
import { login } from '../shared/auth';

// checkout.spec.ts — specs for the Checkout module

test.describe('[QA-42] Checkout form input handling', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/');
  });

  // Happy path — @smoke candidate after a clean confirmation run
  test('CT01 — standard_user completes checkout end to end', { tag: '@QA-42' }, async ({ page }) => {
    await login(page, 'standard_user');
    await page.getByRole('button', { name: 'Add to cart' }).first().click();
    await page.getByRole('link', { name: /1 item/i }).click();
    await page.getByRole('button', { name: 'Checkout' }).click();

    await page.getByPlaceholder('First Name').fill('Ada');
    await page.getByPlaceholder('Last Name').fill('Lovelace');
    await page.getByPlaceholder('Zip/Postal Code').fill('12345');
    await page.getByRole('button', { name: 'Continue' }).click();
    await page.getByRole('button', { name: 'Finish' }).click();

    await expect(page.getByText('Thank you for your order!')).toBeVisible();
  });

  // Defect assertion — asserts the bug, never works around it. Never @smoke.
  test('CT02 — problem_user cannot enter a last name', { tag: '@QA-42' }, async ({ page }) => {
    await login(page, 'problem_user');
    // ... reach checkout step one
    const lastName = page.getByPlaceholder('Last Name');
    await lastName.fill('Lovelace');
    await expect(lastName, 'known defect: the field drops input for problem_user').not.toHaveValue('Lovelace');
  });
});

// A later ticket in the same module — new describe, same file
test.describe('[QA-57] Checkout order summary totals', () => {
  test('CT01 — tax and total are computed from the listed items', { tag: ['@smoke', '@QA-57'] }, async ({ page }) => {
    // @smoke because this one was already stable through a previous release
  });
});
```

#### Running the tests

```bash
# Everything for a module
npx playwright test tests/checkout/

# Only one ticket's cases
npx playwright test --grep @QA-42

# Smoke — health check gate + every @smoke case
npm run test:smoke

# The current release on a branch — only tickets not yet tagged
CARDS=$(node -e "
  const idx = require('./coverage/index.json');
  console.log(Object.keys(idx).filter(k => idx[k].tag === null).map(k => '@QA-' + k).join('|'));
")
npx playwright test --grep "$CARDS"
```

> ⚠️ **Never pass `--reporter` (or `--reporter=list`) on the command line.** It overrides every
> reporter configured in `playwright.config.ts` and silently kills both the issue comments and the
> webhook notification. Always run without reporter flags.

> ⚠️ **Run the same tests twice before calling anything passed.** Run the command, wait for the
> full result, then run it again. A case counts as passing only if it passes on two consecutive
> runs — this is what filters out false positives from timing, async loading, and session state.

#### Flaky test quarantine

If a case passes both required runs but fails intermittently afterwards, measure before acting:

```bash
node scripts/detect-flaky.js "@QA-42" 10
```

- **Under 20% failures** — watch it for one more release before deciding
- **20% or more** — quarantine it: add `@quarantine` to the tag and register it

Registry entry in `coverage/quarantine-registry.json`:

```json
{
  "42:CT02": {
    "spec": "tests/checkout/checkout.spec.ts",
    "tag": "@QA-42",
    "ct": "CT02",
    "root_cause": "timing | state_leakage | external_dep | race_condition | unknown",
    "status": "quarantined",
    "detected": "YYYY-MM-DD",
    "flakiness_rate": 0.3,
    "notes": ""
  }
}
```

Tag on the quarantined case:

```typescript
test('CT02 — ...', { tag: ['@quarantine', '@QA-42'] }, async ({ page }) => { ... });
```

`@quarantine` tests **do not block the main pipeline** — they run in a separate weekly CI job
(`npm run test:quarantine`). To release one from quarantine, run `detect-flaky.js` again and
confirm 0% failures.

---

### Step 5 — The QA field on the issue

With the tests passing, fill in the **QA** section of the issue body. It sits in the body, not in
a comment, because it is documentation — the comments carry evidence.

Pick the format from the ticket type:

- **Bug** → **How to Test**: the user already knows the feature; the point is verifying the fix landed
- **Feature / Task** → **User Guide**: it's new; the user needs to learn what shipped and how to use it
- **API / backend ticket** → **Internal Test Guide**: internal audience; document how to call the
  endpoint and what to expect

Templates, tone rules, and link rules live in [`qa-field-generator.md`](qa-field-generator.md).

**Always show the draft to the user for approval before posting.** Post with:

```bash
gh issue edit 42 --body-file /tmp/qa-field-42.md
```

**Verify the field against the run afterwards:**

```bash
npm run qa:verify -- 42
```

The QA field is prose written by hand; the evidence is captured from the run. Without a check,
nothing stops the field from claiming a status or an error message the app never produced. The
script compares the claims in the QA field against the evidence file the reporter attached, and
fails on any claim it can't back.

An unbacked claim is one of two things, and both need action: an **invented statement** (fix the
field), or **real behavior no test covers** (add the case — or remove the statement if it belongs
to a different ticket). Never cite in one ticket's QA field something only another ticket's run
proves; the reader shouldn't have to know the other ticket exists.

---

### Step 6 — Commit and open the PR

Once the QA field is filled in — **on the branch, don't wait for main** — commit the spec and open
the PR:

```bash
git checkout -b qa/42-checkout-last-name
git add tests/ coverage/index.json
git commit -m "test(qa): #42 — checkout form input handling across personas"
git push -u origin qa/42-checkout-last-name
gh pr create --fill --body "Closes #42"
```

**Rules:**
- **Always rebase on `main` before committing** — `coverage/index.json` is written by every ticket
  from every QA engineer, and a stale branch guarantees a conflict in exactly the file nobody wants
  to resolve by hand. If the rebase does conflict there, keep **both** entries: each belongs to a
  different ticket
- Always use the real issue number in the prefix
- The summary describes the feature under test, not what the test does
  (`checkout form input handling`, not `add CT01 and CT02`)
- Never commit `tasks/*.md` — it's session context, not a permanent artifact
- Show the command to the user and wait for confirmation before running it
- Leave `tag` in `coverage/index.json` as `null` until the release closes

---

### Step 7 — Confirmation run and closing the ticket

The confirmation run happens **after the PR is merged into `main`** — not during the branch flow.

When the user asks for it, run **every ticket in the current release at once**, not one at a time:

```bash
git checkout main && git pull
CARDS=$(node -e "
  const idx = require('./coverage/index.json');
  console.log(Object.keys(idx).filter(k => idx[k].tag === null).map(k => '@QA-' + k).join('|'));
")
npx playwright test --grep "$CARDS"
```

The stage is controlled by `REPORTER_MODE` in the environment, not by the command. Confirm which
mode is active with the user before running.

On success the reporter posts `[QA Passed] 🤖` on each issue automatically. Update `tasks/*.md`
with the confirmation results.

#### Re-running partial or failed tickets

If a ticket came back `partial` or `failed` in `results/main-YYYY-MM-DD.json`, re-run just that one:

```bash
npx playwright test --grep @QA-42
```

If it passes, **update its entry in `results/main-YYYY-MM-DD.json` by hand**: `status` →
`"passed"`, `failed_cts` → `[]`, and remove the `errors` field. Update `tasks/42.md` too — tick
the cases as ✅ under confirmation and move `Status` forward.

> ℹ️ `tag` in `coverage/index.json` is only filled in when the release closes
> (see [`release-cycle.md`](release-cycle.md)). While it's `null`, the ticket is automatically
> picked up by the scheduled regression run for the current release.

---

### Step 8 — Clear the context

Once the confirmation run passes and the ticket is closed, ask the user whether they need anything
else. If not:

> "Run `/clear` to reset the context before the next ticket."

---

## 🤖 Reporter rules

Reporter behavior is set by `REPORTER_MODE`:

- **`validation`** — runs on the PR branch; posts `[QA Validated] 🤖`
- **`confirmation`** — runs on `main` after merge; posts `[QA Passed] 🤖`
- **`regression`** — scheduled runs; posts nothing on the issue, only a webhook notification on failure

| Situation | Comment posted |
|---|---|
| Branch, all passed | `[QA Validated] 🤖` with screenshots |
| Branch, something failed | `[QA Failed] 🤖` with the error |
| Main, all passed | `[QA Passed] 🤖` with screenshots — `[QA Validated]` stays intact |
| Main, something failed | `[QA Failed] 🤖` with the error |
| Scheduled regression | nothing on the issue — webhook only, and only on failure |

- **An issue can carry both `[QA Validated] 🤖` and `[QA Passed] 🤖`** — that's expected. The first
  is branch evidence; the second confirms post-merge.
- **The reporter deletes `[QA Failed]` before posting `[QA Passed]`.** If an issue ends up with
  both, delete the stale one by hand:

```bash
gh api repos/:owner/:repo/issues/42/comments --jq '.[] | "\(.id) \(.body[0:60])"'
gh api -X DELETE repos/:owner/:repo/issues/comments/{id}
```

- **Screenshots:** the shared fixture waits before capturing so late-rendering content is in frame.
  For a page whose main content loads asynchronously, add an explicit visibility wait at the end of
  the test so the screenshot has something in it.

---

## 🧠 General rules

- **Never generate tests without mapping the scenarios and confirming them with the user first**
- If a ticket carries both bugs and product changes, use separate `describe` blocks for each
- If the MCP browser is closed, just navigate — it reopens. Don't stop and ask
- After **3 consecutive** `Target page, context or browser has been closed` errors, open a new tab
  via `browser_tabs` (`action: "new"`) with the target URL. If that fails too, tell the user the
  Playwright MCP needs a full restart
- If you can't explore the app at all, ask the user for the selectors or a screenshot — never
  invent them
- Always cover the **happy path** and at least one **negative case** per feature
- The acceptance criteria are the minimum, not the target — add cases where you find gaps
- **Network monitoring:** always register a `page.on('response', ...)` listener collecting
  `400, 401, 403, 404, 408, 429, 500, 502, 503, 504`, and assert `expect(failedRequests).toHaveLength(0)`
  at the end of every test. If a 404 looks like an optional static asset rather than a data API,
  **ask the user before excluding it** — they should confirm it's expected rather than a real gap
- **Deliberate defects stay asserted.** `problem_user` and `error_user` are broken on purpose.
  Never adjust a test to make their behavior pass — assert the defect, and let the test fail
  loudly the day it changes

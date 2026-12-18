# Layer 4 — Release → Customer

How a tested ticket becomes documentation someone outside the team can act on. One field, three
templates, and one rule that picks between them: **who is reading this?**

Cross-cutting rules live in [`../AGENTS.md`](../AGENTS.md). This layer is invoked from Step 5 of
[`card-workflow.md`](card-workflow.md).

---

## The core idea: route by audience, not by ticket type

Most teams write one kind of release note and hope it lands. It doesn't: a customer who already
uses the feature doesn't need to be taught it, and a backend engineer doesn't need to be told
where the sidebar is.

| Audience | Situation | Template |
|---|---|---|
| Customer who **knows** the feature | A bug was fixed — they need to verify it | 📋 **How to Test** |
| Customer who **doesn't know** the feature | Something new shipped — they need to learn it | 📖 **User Guide** |
| **Internal** — developers, QA | A technical change with no UI surface | 🔧 **Internal Test Guide** |

Ticket type is a good proxy for the first two — `bug` label → How to Test, anything else → User
Guide — but the audience is what actually decides. When the user says "internal", it's the third
one regardless of type.

---

## Where the field lives

A `## QA` section in the **issue body**, not a comment:

```markdown
## QA

📋 **How to Test — Checkout form validation**
...
```

The body is documentation, and it's what release notes are assembled from. Comments carry
evidence — screenshots, run output, the `[QA Passed] 🤖` trail. Mixing the two means the
documentation scrolls away under discussion.

Post it with:

```bash
gh issue edit 42 --body-file /tmp/qa-field-42.md
```

**Always show the draft to the user for approval before posting.** This text goes to people
outside the team; it's the one artifact in the system with an external audience.

---

## Workflow

1. Detect the audience from the request — "internal" anywhere in it → Internal Test Guide
2. Fetch the ticket: `gh issue view 42 --json title,body,labels,comments`
3. Pick the template (table above)
4. Draft it in English
5. **Show the draft and wait for approval**
6. Post it into the `## QA` section of the body, preserving everything else already there
7. Tell the user which format was used
8. Verify the claims against the run: `npm run qa:verify -- 42`

**Where to read from:** the description gives context and requirements; the comments often carry
the most precise reproduction steps — prioritize them; a linked parent or epic gives the broader
purpose when the ticket alone reads like a fragment.

---

## 📋 How to Test — for bugs

The reader already knows the feature. Keep it short: what was broken, and the shortest path to
confirming it isn't anymore.

```markdown
📋 **How to Test — [Feature Name]**

**Fix:** [1–2 sentences: what was fixed and what changes for the user]

**How to Test:**

**1. [Section title]**
* [Action]
* [Action]

**2. [Section title]**
* [Action]
* [Verification]

🔗 **Test it:** https://www.saucedemo.com
```

Three to four steps, focused on what changed. Not a tour of the feature.

---

## 📖 User Guide — for features and tasks

The reader has never seen this. Teach it.

```markdown
📖 **User Guide — [Feature Name]**

**Overview:** [1–2 sentences: what shipped and what it's for]

**1. [Section title]**
* [Explanation or action]
* [Explanation or action]

**2. [Section title]**
* [Explanation or action]
* [Explanation or action]

**3. [Section title]** (as many sections as the feature needs)
* [Explanation or action]

🔗 **Test it:** https://www.saucedemo.com
```

Be complete. Someone should be able to use the feature from this text alone.

---

## 🔧 Internal Test Guide — for technical tickets

> ℹ️ **Illustrative in this repository.** The demo app has no API, so no ticket here uses this
> template in practice. It's kept because audience routing is the architectural point — this is
> the shape a backend ticket's documentation takes, and dropping it would leave the routing with
> two options that differ by ticket type rather than by reader.

```markdown
🔧 **Internal Test Guide — [Feature/Fix Name]**

**Endpoint:** `POST /api/v1/orders`

**What Changed:** [Brief technical description]

**Test Request:**

```bash
curl --location 'https://api.example.com/v1/orders' \
--header 'Authorization: Bearer ' \
--header 'Content-Type: application/json' \
--data '{
  "item_id": "string",
  "quantity": 0
}'
```

**Expected Response:**

```json
{
  "order_id": "string",
  "status": "string",
  "total": 0
}
```

**Edge Cases:**
* [Edge case]
* [Edge case]

**Notes:** [Implementation details worth knowing]
```

**Rules specific to this template:**

- **Technical vocabulary is fine** — the "keep it generic for customers" tone rule doesn't apply
  to an internal reader. You can name contracts, fields, and status codes.
- **Data values stay generic anyway.** The QA field feeds release notes that may reach several
  customers, so never pin real records, names, or identifiers into it. What the run actually
  returned belongs in the `[QA Passed]` comment, as evidence — not here.
- **Credentials stay empty.** `Authorization: Bearer ` with nothing after it. Whoever tests fills
  in their own; a real token in a ticket is a leaked token.
- **`Expected Response` is always a shape**, never a capture — `"string"`, `0`, and enum names,
  not values from one run.
- No links section. The internal reader doesn't need a tour.

---

## Rules for all three templates

- **Always written in English**, objective and direct — concrete actions, not descriptions of them
- **Always generic.** This field feeds release notes for every customer, so it must work for all
  of them: never a customer name, an account-specific record, or data only one tenant has.
  ✅ "select any product from the catalog", "choose the desired period".
  ❌ "select the Sauce Labs Backpack", "use account 1042".
- **No screenshots.** Don't include, mention, or ask for them — evidence lives in the comments.
- **Sections are numbered in the text itself** (`**1. Title**`), using plain bold. Don't rely on
  the renderer's automatic numbering: a list that restarts at 1 in each section produces
  "1. 1. Title", "1. 2. Title".
- **Bullets are single actions or verifications.** One step, one line.
- **Links point at environments the reader can actually reach.** Never a staging or internal URL —
  the customer has no access, and a dead link in release notes destroys trust in the rest of it.
- **No query parameters in links.** They carry state from your session and frequently break access
  for whoever clicks them.

---

## Verify the field against the run

```bash
npm run qa:verify -- 42
```

The QA field is prose written by hand; the evidence is captured from the run. Nothing structural
stops the field from claiming a behavior, a status, or an error message the app never produced.
The script compares the claims against the evidence file the reporter attached and fails on any it
can't back.

An unbacked claim is one of two things, and both need action:

- **An invented statement** → fix the field
- **Real behavior no test covers** → add the test case, or remove the statement if it belongs to a
  different ticket

**Never cite in one ticket's QA field something only another ticket's run proves.** Whoever reads
the ticket shouldn't have to know the other one exists.

---

## Examples

| Request | Routing | Result |
|---|---|---|
| "how to test for #42" | Client-facing, label `bug` | 📋 How to Test |
| "write the user guide for #57" | Client-facing, no `bug` label | 📖 User Guide |
| "internal test guide for #61" | "internal" detected | 🔧 Internal Test Guide |
| "qa field for #70" | Client-facing, routed by label | 📋 or 📖 depending on the label |

In every case: draft → approval → post → confirm which format was used.

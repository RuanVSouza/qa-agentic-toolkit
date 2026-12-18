# QA Agentic Toolkit

[Português](README.pt-BR.md) · **English**

> **An agentic system that turns a bug ticket into an automated test, a traceable release, and customer-facing release notes — with a human approval gate at every step.**

<!-- Badges go live once the GitHub Actions workflows land:
[![Smoke](https://github.com/RuanVSouza/qa-agentic-toolkit/actions/workflows/smoke.yml/badge.svg)](https://github.com/RuanVSouza/qa-agentic-toolkit/actions/workflows/smoke.yml)
[![Quarantine](https://github.com/RuanVSouza/qa-agentic-toolkit/actions/workflows/quarantine.yml/badge.svg)](https://github.com/RuanVSouza/qa-agentic-toolkit/actions/workflows/quarantine.yml)
-->
[![Playwright](https://img.shields.io/badge/Playwright-TypeScript-2EAD33)](https://playwright.dev)

This is **not a test suite**. It's the workflow around one.

The suite is the easy part — anyone can write `expect(page).toHaveURL(...)`. What breaks a QA team is everything else: the ticket that became a test but nobody knows which one; the flaky test everyone has been ignoring for three releases; the release that shipped with no one able to say what was covered; the customer who reads "we fixed checkout" with no idea how to verify it.

This repository is the architecture that handles that everything-else, driven by an AI agent (via `AGENTS.md` + MCP) that **proposes** and a human who **approves** — at the exact points where being wrong is expensive.

Runnable demo against [SauceDemo](https://www.saucedemo.com), using **Jira Cloud** (`KAN`) as the ticket tracker.

---

## The flow, end to end

```mermaid
flowchart TD
    subgraph S1["1. Validation (PR branch)"]
        direction LR
        A["🎫 Jira KAN-42"] --> B["🤖 Agent reads + explores<br/>MCP Playwright"]
        B --> C["📋 Scenarios CT01..CTn"]
        C -->|🙋 gate| D["🧪 Spec + branch<br/>qa/KAN-42-checkout-badge"]
        D --> E["▶️ Run twice on branch"]
        E --> F["💬 QA Validated 🤖<br/>+ screenshots on Jira"]
    end

    subgraph S2["2. Review & Confirmation (main)"]
        direction LR
        G["📝 QA field on Jira<br/>How to Test / User Guide"] -->|🙋 gate| H["📦 PR: spec + coverage/index.json"]
        H -->|🙋 merge| I["▶️ Confirmation run<br/>on main"]
        I --> J["💬 QA Passed 🤖"]
    end

    subgraph S3["3. Release"]
        direction LR
        K["🏷️ git tag + released.json"] --> L["📄 docs/releases/*.md"]
    end

    F -->|🙋 gate| G
    J --> K

    style C fill:#fff4ce,color:#1f2328,stroke:#d4a72c
    style G fill:#fff4ce,color:#1f2328,stroke:#d4a72c
    style H fill:#fff4ce,color:#1f2328,stroke:#d4a72c
```

The yellow nodes and the `🙋 gate` arrows are **mandatory stops**: the agent does not move past them on its own.

---

## The four layers

| # | Layer | Doc | What it does |
|---|---|---|---|
| 1 | **Ticket → Test** | [`docs/card-workflow.md`](docs/card-workflow.md) | An 8-step flow that turns an issue into a versioned Playwright spec, with `tasks/*.md` as resumable session memory, accessibility-first selector priority, network monitoring, and flaky quarantine. |
| 2 | **Test → Release** | [`docs/release-cycle.md`](docs/release-cycle.md) | Git tags as cut markers and `coverage/index.json` as the persistent ticket → spec → release map, so "what is automated, and since when?" is a lookup rather than an investigation. |
| 3 | **Release → Stakeholder** | [`docs/release-summary.md`](docs/release-summary.md) | Aggregates every ticket in the release into one versioned summary page, with status classification and embedded visual evidence. |
| 4 | **Release → Customer** | [`docs/qa-field-generator.md`](docs/qa-field-generator.md) | Three templates — *How to Test*, *User Guide*, *Internal Test Guide* — that turn a ticket into release notes written for the right audience, drafted by the agent and reviewed by a human. |

---

## Why it matters

**🔗 Traceability from ticket to code to release**
Every ticket points at a spec. Every spec points back at its ticket (tag `@KAN-42`). Every release points at a git tag. Six months later, "was this behavior ever tested?" is a query against `coverage/index.json`, not an archaeology dig through chat history.

**📉 A regression suite that shrinks instead of bloating**
The suite grows by organized accumulation — one file per module, one `describe` per ticket. `@smoke` is earned, not assigned: only a happy path that already passed post-merge with no retries gets promoted. Anything flaky goes to quarantine with a measured failure rate, not to a `skip` nobody revisits.

**📖 Documentation produced by the same pipeline that runs the tests**
Release notes and the regression summary are generated from the same place the evidence comes from. "The doc is out of date" stops being possible when the doc is derived from the run.

**🙋 Human-in-the-loop at the gates that matter**
The agent writes, runs, and proposes. The human approves scenarios, customer-facing copy, and commits. One decision at a time — a single "yes" never covers two gates.

---

## Where the human decides

| Gate | What the agent brings | What the human decides |
|---|---|---|
| **Scenarios** | A list of test cases derived from the ticket plus real exploration of the app | Whether the coverage is right — what's missing, what's noise |
| **QA field** | A generic English draft in the template matching the ticket type | Whether the copy works for a customer without ambiguity |
| **Commit / PR** | The command, ready to run, with a summary of the feature under test | Whether it ships now |
| **Release close** | Prerequisites checked, next tag number proposed | Whether the release closes, and under which tag |
| **404 on a static asset** | The finding, isolated from everything else | Whether it's expected or a real bug (confirm with backend) |

---

## Stack

- **[Playwright](https://playwright.dev)** + TypeScript — runner and assertions
- **AI coding agent** (`AGENTS.md`-compatible, e.g. Gemini/Antigravity, Claude Code, Codex) — the agent that executes the workflow
- **MCP servers** — Playwright (live exploration of the app)
- **Jira Cloud** — ticket tracker (`KAN`), updated automatically via REST API v3 reporter (`[QA Validated]` / `[QA Passed]` / `[QA Failed]` + screenshots)
- **GitHub Actions** — smoke on PR, quarantine weekly
- **Configurable webhook** — Slack, Discord, or Teams for failure notifications

---

## Repository map

```
qa-agentic-toolkit/
├── AGENTS.md                       # agentic entrypoint — references the 4 docs
├── docs/
│   ├── card-workflow.md            # layer 1
│   ├── release-cycle.md            # layer 2
│   ├── release-summary.md          # layer 3
│   ├── qa-field-generator.md       # layer 4
│   ├── specs/                      # module behavior specs — outrank the ticket
│   └── releases/                   # published summaries, versioned
├── tests/
│   ├── shared/                     # base fixture, network watcher, personas
│   ├── login/  catalog/            # one file per SauceDemo module
│   └── cart/   checkout/
├── coverage/
│   ├── index.json                  # ticket → spec → release → tag
│   ├── released.json               # tags already confirmed on main
│   └── quarantine-registry.json    # quarantined flaky tests, with measured rates
├── tasks/                          # agent session memory (ephemeral)
├── results/                        # run output, per environment
├── reporters/                      # jira-reporter, chat-webhook
├── scripts/                        # detect-flaky, qa-verify, release-summary
└── .github/
    └── workflows/                  # smoke (PR) · quarantine (weekly)
```

---

## Quickstart

```bash
git clone https://github.com/RuanVSouza/qa-agentic-toolkit.git
cd qa-agentic-toolkit
npm install
npx playwright install --with-deps chromium

cp .env.example .env      # optional: only needed for the issue reporter
npx playwright test       # runs the whole suite against saucedemo.com
```

Without `JIRA_URL`, `JIRA_EMAIL`, and `JIRA_TOKEN` in `.env` the reporter goes quiet and the suite runs exactly the same — cloning and seeing green requires no credentials.

```bash
npx playwright test --grep @KAN-42    # only one ticket's test cases
npm run test:smoke                    # health check gate + @smoke cases
npm run test:quarantine               # only the flaky tests under observation
node scripts/detect-flaky.js "@KAN-42" 10
```

---

## From internal system to portfolio

This repo is the public adaptation of a system I ran in production. The architecture is unchanged; what moved were the proprietary dependencies:

| Original system | Here | Why |
|---|---|---|
| Internal Jira (`PROJ-1234`) | Public Jira Cloud board (`KAN-42`) | Same ticket workflow and REST API v3 automation |
| Custom QA field | A `## QA` section in the issue body | No custom fields needed, same release-notes role |
| Internal wiki | `docs/releases/*.md` | Versioned alongside the code it describes |
| GitLab MR | GitHub PR | Ticket → code traceability |
| beta / prod environments | PR branch / `main` | A public app has no staging; the two-stage gate stays real |
| Corporate chat notifications | Configurable webhook | Plug in Slack, Discord, or Teams |
| Internal platforms, real customers | SauceDemo and its 6 personas | Public, stable, and `problem_user`'s deliberate bugs give you real negative cases |

Customer names, internal URLs, custom field IDs, and project prefixes are gone. What remains is the design.

---

## License

MIT

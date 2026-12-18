# QA Agentic Toolkit

**Português** · [English](README.md)

> **Um sistema agentic que transforma um card de bug em teste automatizado, release rastreável e release notes para o cliente — com aprovação humana em cada portão.**

<!-- Badges ativam quando os workflows do GitHub Actions subirem:
[![Smoke](https://github.com/RuanVSouza/qa-agentic-toolkit/actions/workflows/smoke.yml/badge.svg)](https://github.com/RuanVSouza/qa-agentic-toolkit/actions/workflows/smoke.yml)
[![Quarantine](https://github.com/RuanVSouza/qa-agentic-toolkit/actions/workflows/quarantine.yml/badge.svg)](https://github.com/RuanVSouza/qa-agentic-toolkit/actions/workflows/quarantine.yml)
-->
[![Playwright](https://img.shields.io/badge/Playwright-TypeScript-2EAD33)](https://playwright.dev)

Isto **não é uma suíte de testes**. É o workflow em volta dela.

A suíte é a parte fácil: qualquer um escreve `expect(page).toHaveURL(...)`. O que quebra em time de QA é o resto — o card que virou teste mas ninguém sabe qual; o teste flaky que todo mundo ignora há três releases; a release que subiu sem ninguém conseguir dizer o que foi coberto; o cliente que recebe "corrigimos o checkout" sem saber como validar.

Este repositório é a arquitetura que resolve esse resto, operada por um agente de IA (via `AGENTS.md` + MCP) que **propõe** e por um humano que **aprova** — nos pontos exatos onde errar custa caro.

Demo executável contra [SauceDemo](https://www.saucedemo.com), usando **Jira Cloud** (`KAN`) como card tracker.

---

## O fluxo, ponta a ponta

```mermaid
flowchart TD
    subgraph S1["1. Validação (branch do PR)"]
        direction LR
        A["🎫 Jira KAN-42"] --> B["🤖 Agente lê + navega<br/>MCP Playwright"]
        B --> C["📋 Cenários CT01..CTn"]
        C -->|🙋 gate| D["🧪 Spec + branch<br/>qa/KAN-42-checkout-badge"]
        D --> E["▶️ Run 2x na branch"]
        E --> F["💬 QA Validated 🤖<br/>+ screenshots no Jira"]
    end

    subgraph S2["2. Revisão e Confirmação (main)"]
        direction LR
        G["📝 Campo QA no Jira<br/>How to Test / User Guide"] -->|🙋 gate| H["📦 PR: spec + coverage/index.json"]
        H -->|🙋 merge| I["▶️ Run de confirmação<br/>em main"]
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

Os blocos amarelos e as setas `🙋 gate` são **paradas obrigatórias**: o agente não avança sozinho.

---

## As quatro camadas

| # | Camada | Doc | O que faz |
|---|---|---|---|
| 1 | **Card → Teste** | [`docs/card-workflow.md`](docs/card-workflow.md) | Fluxo de 8 passos que leva um issue a um spec Playwright versionado, com `tasks/*.md` como memória de sessão retomável, prioridade de seletores por acessibilidade, monitoramento de rede e quarentena de flaky. |
| 2 | **Teste → Release** | [`docs/release-cycle.md`](docs/release-cycle.md) | Git tag como marcador de corte e `coverage/index.json` como mapa persistente card → spec → release, para responder a qualquer momento o que está automatizado e desde quando. |
| 3 | **Release → Stakeholder** | [`docs/release-summary.md`](docs/release-summary.md) | Agregação dos resultados de todos os cards da release em uma página versionada, com classificação de status e evidência visual embutida. |
| 4 | **Release → Cliente** | [`docs/qa-field-generator.md`](docs/qa-field-generator.md) | Três templates — *How to Test*, *User Guide*, *Internal Test Guide* — que viram release notes escritas na língua do público certo, geradas do card e revisadas por humano. |

---

## Por que isso importa

**🔗 Rastreabilidade card → código → release**
Todo card aponta pro spec. Todo spec aponta pro card (tag `@KAN-42`). Toda release aponta pra uma git tag. Seis meses depois, "esse comportamento foi testado?" é uma consulta ao `coverage/index.json`, não uma arqueologia no Slack.

**📉 Regressão que encolhe em vez de inchar**
A suíte cresce por acúmulo organizado — um arquivo por módulo, um `describe` por card. `@smoke` é promoção meritocrática: só entra o happy path que já passou em produção sem retry. O que fica flaky vai pra quarentena com taxa medida, não pra um `skip` que ninguém revisita.

**📖 Documentação que sai do mesmo pipeline que roda o teste**
Release notes e resumo de regressão são gerados do mesmo lugar de onde vem a evidência. Não existe "o doc está desatualizado" quando o doc é derivado da run.

**🙋 Human-in-the-loop nos portões certos**
O agente escreve, roda e propõe. O humano aprova cenários, texto voltado ao cliente e commit. Uma decisão por vez — um "sim" nunca cobre dois portões.

---

## Onde o humano decide

| Portão | O agente traz | O humano decide |
|---|---|---|
| **Cenários** | Lista de CTs derivada do card + navegação real no app | Se a cobertura está certa, o que falta, o que sobra |
| **Campo QA** | Rascunho em inglês, genérico, no template do tipo de card | Se o texto serve pro cliente sem ambiguidade |
| **Commit / PR** | Comando pronto, com o resumo da feature testada | Se sobe agora |
| **Fechamento de release** | Pré-requisitos conferidos, número da tag sugerido | Se a release fecha e com qual tag |
| **404 em asset estático** | O achado, isolado do resto | Se é esperado ou bug real (checar com backend) |

---

## Stack

- **[Playwright](https://playwright.dev)** + TypeScript — runner e asserções
- **Agente de IA** (compatível com `AGENTS.md`, ex.: Gemini/Antigravity, Claude Code, Codex) — agente que executa o workflow
- **MCP servers** — Playwright (navegação no app real)
- **Jira Cloud** — card tracker (`KAN`), atualizado automaticamente via reporter REST API v3 (`[QA Validated]` / `[QA Passed]` / `[QA Failed]` + screenshots)
- **GitHub Actions** — smoke em PR, quarentena semanal
- **Webhook configurável** — Slack, Discord ou Teams para notificação de falha

---

## Mapa do repositório

```
qa-agentic-toolkit/
├── AGENTS.md                       # entrypoint agentic — referencia os 4 docs
├── docs/
│   ├── card-workflow.md            # camada 1
│   ├── release-cycle.md            # camada 2
│   ├── release-summary.md          # camada 3
│   ├── qa-field-generator.md       # camada 4
│   ├── specs/                      # specs de comportamento — acima do card
│   └── releases/                   # summaries publicados, versionados
├── tests/
│   ├── shared/                     # base fixture, network watcher, personas
│   ├── login/  catalog/            # um arquivo por módulo do SauceDemo
│   └── cart/   checkout/
├── coverage/
│   ├── index.json                  # card → spec → release → tag
│   ├── released.json               # tags já confirmadas em main
│   └── quarantine-registry.json    # flaky em quarentena, com taxa medida
├── tasks/                          # memória de sessão do agente (efêmera)
├── results/                        # saída das runs, por ambiente
├── reporters/                      # jira-reporter, chat-webhook
├── scripts/                        # detect-flaky, qa-verify, release-summary
└── .github/
    └── workflows/                  # smoke (PR) · quarantine (semanal)
```

---

## Quickstart

```bash
git clone https://github.com/RuanVSouza/qa-agentic-toolkit.git
cd qa-agentic-toolkit
npm install
npx playwright install --with-deps chromium

cp .env.example .env      # opcional: só é preciso para o reporter de issues
npx playwright test       # roda a suíte inteira contra saucedemo.com
```

Sem `JIRA_URL`, `JIRA_EMAIL` e `JIRA_TOKEN` no `.env`, o reporter entra em modo silencioso e a suíte roda igual — clonar e ver verde não depende de nenhuma credencial.

```bash
npx playwright test --grep @KAN-42    # só os CTs de um card
npm run test:smoke                    # health check + CTs @smoke
npm run test:quarantine               # só os flaky em observação
node scripts/detect-flaky.js "@KAN-42" 10
```

---

## De sistema interno a portfólio

Este repo é a adaptação pública de um sistema que operei em produção. A arquitetura é a mesma; o que mudou foram as dependências proprietárias:

| Sistema original | Aqui | Por quê |
|---|---|---|
| Jira interno (`PROJ-1234`) | Painel Jira Cloud (`KAN-42`) | Mesmo fluxo de cards e automação real via REST API v3 |
| Campo customizado de QA | Seção `## QA` no corpo do issue | Sem custom field, mesma função de release notes |
| Wiki interna | `docs/releases/*.md` | Versionado junto do código que ele descreve |
| GitLab MR | GitHub PR | Rastreabilidade card → código |
| Ambientes beta / prod | Branch do PR / `main` | App público não tem staging; o gate de dois estágios continua real |
| Notificação em chat corporativo | Webhook configurável | Plugue Slack, Discord ou Teams |
| Plataformas internas, clientes reais | SauceDemo + suas 6 personas | Público, estável, e os bugs propositais do `problem_user` dão casos negativos de verdade |

Nomes de clientes, URLs internas, IDs de campo e prefixos de projeto foram removidos. O que ficou é o desenho.

---

## Licença

MIT

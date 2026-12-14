# FinanceAI — Agent Workspace

The `agents/` directory contains independent AI-agent services that support the wider FinanceAI application. Each agent owns its implementation, dependencies, configuration, tests, API and documentation.

## Available agents

- **[`agents/news-ai/`](agents/news-ai/README.md)** — Technology news collection, curation, Gemini enrichment, provenance and authenticated news API.
- **[`agents/market-intelligence/`](agents/market-intelligence/README.md)** — Global multi-asset market data ingestion, normalisation, historical prices and deterministic market indicators.

The top-level `backend/` and `frontend/` directories are separate application components. Agents expose documented HTTP APIs; the main backend should integrate with those APIs. The frontend should communicate with the main backend rather than calling agent services directly.

## Instructions for developers and AI coding assistants

- Read the README inside the specific agent before working on it.
- Treat each agent directory as an independent service boundary.
- Do not import one agent's internal modules into another agent.
- Do not assume planned agents exist; inspect the repository first.
- Keep credentials in local environment files and never commit secrets.
- Preserve the existing backend/frontend architecture unless a task explicitly requires changes there.

Each agent README is the source of truth for that agent's purpose, architecture, setup, configuration, API contract, tests, integration instructions and limitations.

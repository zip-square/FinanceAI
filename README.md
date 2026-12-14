# FinanceAI — Agent Workspace

The `agents/` directory contains independent AI-agent services that support the FinanceAI project. Each agent has its own source code, dependencies, configuration, tests, and documentation.

## Agent directory

- **`agents/news-ai/`** — NewsAI, the technology-news intelligence agent. This is the agent currently maintained in this workspace.

Other top-level project components (such as `backend/` and `frontend/`) are separate parts of the wider FinanceAI application. They are not part of the NewsAI agent implementation.

## For developers and AI coding assistants

If your task involves the NewsAI agent, start with:

**[`agents/news-ai/README.md`](agents/news-ai/README.md)**

That document is the source of truth for the agent's purpose, architecture, setup, environment variables, execution, API endpoints, authentication, response format, and integration contract.

Before modifying code, inspect the NewsAI README and the relevant implementation. Keep agent-specific changes inside `agents/news-ai/` unless a task explicitly requires a change elsewhere.

Do not assume that every planned agent exists. Check the actual contents of `agents/` before implementing or documenting another agent.

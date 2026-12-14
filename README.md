# FinanceAI

FinanceAI is a shared repository for independent financial-intelligence agents.

## Agent workspace

```text
agents/
├── news-ai/                 # News collection and intelligence agent
├── stock-monitoring/        # Planned stock monitoring agent
└── daily-turnover-analysis/ # Planned daily turnover analysis agent
```

Each agent owns its application code, tests, dependencies, configuration template, and documentation. Shared infrastructure and integration contracts can be introduced at the repository root when the team agrees on them.

## Current status

- **News AI:** initial RSS collection, article extraction, baseline classification/scoring, SQLite persistence, and JSON reporting.
- **Stock Monitoring:** planned; not implemented.
- **Daily Turnover Analysis:** planned; not implemented.

## Security

Do not commit `.env` files, credentials, or API keys. The shared Gemini API key is managed by the team's backend and must not be copied into individual agents.

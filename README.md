# FinanceAI (Garment Connect)

FinanceAI is a shared repository for the **Garment Connect** AI-powered financial and operational decision-support backend and independent financial-intelligence agents.

## Repository layout

```text
backend/                     # Garment Connect FastAPI + Gemini + Supabase backend
agents/
├── news-ai/                 # News collection and intelligence agent
├── stock-monitoring/        # Planned stock monitoring agent
└── daily-turnover-analysis/ # Planned daily turnover analysis agent
```

Each agent owns its application code, tests, dependencies, configuration template, and documentation. The core backend under `backend/` provides REST APIs, Supabase PostgreSQL integration, JWT/RBAC security, CSV/XLSX data ingestion, deterministic financial & operations analytics, and Gemini AI decision support. See [backend/README.md](backend/README.md) and [backend/FRONTEND_API_GUIDE.md](backend/FRONTEND_API_GUIDE.md).

## Current status

- **News AI:** initial RSS collection, article extraction, baseline classification/scoring, SQLite persistence, and JSON reporting.
- **Stock Monitoring:** planned; not implemented.
- **Daily Turnover Analysis:** planned; not implemented.

## Security

Do not commit `.env` files, credentials, or API keys. The shared Gemini API key is managed by the team's backend and must not be copied into individual agents.

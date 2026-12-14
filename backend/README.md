# Garment Connect – Backend API

Modular, AI-powered financial and operational decision-support backend for the garment and textile industry, built with **FastAPI**, **Pydantic v2**, **Google Gemini (`google-genai`)**, **Pandas/OpenPyXL**, and **Supabase PostgreSQL**.

## Architecture

```text
backend/
├── main.py                      # FastAPI entrypoint, CORS, rate limiting, /health, Swagger
├── requirements.txt             # Python dependencies
├── .env.example                 # Environment variable template (never commit .env)
├── pytest.ini                   # Pytest configuration
├── FRONTEND_API_GUIDE.md        # Complete REST integration contract for the frontend team
├── migrations/
│   └── schema.sql               # 17-table Supabase PostgreSQL schema + RLS policies
├── sample_data/                 # Explicitly synthetic garment-industry CSV datasets
├── app/
│   ├── config.py                # Pydantic Settings validation
│   ├── dependencies.py          # FastAPI DI providers & RBAC dependencies
│   ├── api/                     # REST endpoints (/api/v1/...)
│   ├── services/                # Gemini AI, Context Engineering, Finance, Operations, DSS, Grants, Research
│   ├── schemas/                 # Pydantic v2 request/response schemas
│   ├── database/                # Supabase client wrapper & repository layer
│   ├── security/                # Supabase JWT verification (JWKS + HS256), RBAC, org isolation
│   ├── prompts/                 # Domain system prompts & grounded prompt builders
│   └── utils/                   # File validation, deterministic calculations, error handlers
└── tests/                       # Pytest + HTTPX test suite (mocked Gemini, no live credits used)
```

## Local Development Setup

```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
Copy-Item .env.example .env
# Populate GEMINI_API_KEY, SUPABASE_URL, SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE_KEY in .env
uvicorn main:app --reload --host 0.0.0.0 --port 8000
```

- **Swagger UI:** `http://localhost:8000/docs`
- **ReDoc:** `http://localhost:8000/redoc`
- **OpenAPI JSON:** `http://localhost:8000/openapi.json`
- **Health Check:** `http://localhost:8000/health`

## Running Tests

```powershell
cd backend
python -m pytest
```

Tests run against mocked Gemini responses and an in-memory repository mirror (plus mocked Supabase PostgREST queries) so no live Gemini API credits or production credentials are required.

## Security Notes

- Never commit `.env` files, API keys, or service-role keys.
- The frontend must authenticate users via Supabase Auth and pass `Authorization: Bearer <access_token>` to the backend.
- The backend verifies JWT signatures independently via Supabase JWKS (`RS256`/`ES256`) or `SUPABASE_JWT_SECRET` (`HS256`) and resolves organisation membership and roles from `company_members`.
- Never expose `GEMINI_API_KEY` or `SUPABASE_SERVICE_ROLE_KEY` to the frontend.

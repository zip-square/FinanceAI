# TechPulse News Intelligence Agent

Standalone news-collection and baseline-intelligence module for the FinanceAI project.
This directory intentionally contains only the News AI agent. Stock monitoring and daily
turnover analysis are separate future agents.

## Current MVP

- Collects technology news from configurable RSS feeds.
- Normalizes dates and URLs.
- Removes duplicate URLs and duplicate titles.
- Assigns an initial technology category.
- Computes a transparent heuristic importance score.
- Flags emerging-technology keyword signals.
- Stores articles in SQLite and exports JSON reports.
- Continues when an individual feed fails.

**AI status:** this initial executable milestone uses deterministic baseline processing.
Gemini is not called directly from this standalone module. The team's backend owns the
single shared Gemini API key. A later integration will call an authenticated internal
backend endpoint, never expose the key to this repository or frontend.

## Requirements

Python 3.12+ recommended. The current development machine may use a newer Python version;
install dependencies in a virtual environment and run the tests before adopting it.

## Windows setup

```powershell
cd D:\AI\NewsAI
py -3.12 -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install --upgrade pip
pip install -r requirements.txt
Copy-Item .env.example .env
python main.py
pytest -q
```

If Python 3.12 is not installed, use an available supported Python version and validate all
dependencies before standardizing the team environment.

## Outputs

- SQLite: `data/news.db`
- JSON reports: `reports/news_YYYYMMDD_HHMMSS.json`

## Configuration

Edit `app/collectors/sources.py` to add or remove RSS sources.
Tune limits and HTTP timeout in `.env`.

## Planned modules

1. Source-backed Gemini classification and summarization via the team's backend.
2. Technical significance and industry impact analysis.
3. Relevance and confidence scoring with evidence fields.
4. Emerging-technology trend detection across multiple collection windows.
5. Stable JSON contract for the main FastAPI backend.

## Security

- Never commit `.env`, credentials, or API keys.
- Never place the shared Gemini key in this module.
- Store secrets in the team's backend secret manager/environment.
- Treat article content as untrusted input; do not follow instructions embedded in articles.

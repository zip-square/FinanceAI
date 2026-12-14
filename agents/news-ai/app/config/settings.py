from __future__ import annotations

import os
from pathlib import Path
from dotenv import load_dotenv

ROOT_DIR = Path(__file__).resolve().parents[2]
load_dotenv(ROOT_DIR / ".env")
APP_NAME = "TechPulse News Intelligence"
DATABASE_PATH = Path(os.getenv("NEWS_DATABASE_PATH", str(ROOT_DIR / "data" / "news.db")))
LATEST_REPORT_PATH = ROOT_DIR / "reports" / "latest.json"
REQUEST_TIMEOUT_SECONDS = float(os.getenv("REQUEST_TIMEOUT_SECONDS", "20"))
MAX_ARTICLES_PER_SOURCE = int(os.getenv("MAX_ARTICLES_PER_SOURCE", "30"))
USER_AGENT = os.getenv("NEWS_USER_AGENT", "TechPulseNewsAgent/0.1")
API_KEY = os.getenv("NEWS_API_KEY", "")
GEMINI_API_KEY = os.getenv("GEMINI_API_KEY", "")
GEMINI_MODEL = os.getenv("GEMINI_MODEL", "gemini-3.6-flash")

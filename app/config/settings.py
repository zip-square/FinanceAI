from __future__ import annotations
import os
from pathlib import Path
from dotenv import load_dotenv

ROOT_DIR = Path(__file__).resolve().parents[2]
load_dotenv(ROOT_DIR / ".env")
APP_NAME = "TechPulse News Intelligence"
DATABASE_PATH = Path(os.getenv("NEWS_DATABASE_PATH", str(ROOT_DIR / "data" / "news.db")))
REQUEST_TIMEOUT_SECONDS = float(os.getenv("REQUEST_TIMEOUT_SECONDS", "20"))
MAX_ARTICLES_PER_SOURCE = int(os.getenv("MAX_ARTICLES_PER_SOURCE", "30"))
USER_AGENT = os.getenv("NEWS_USER_AGENT", "TechPulseNewsAgent/0.1")
# The shared Gemini credential is owned by the team's backend; never load it here.

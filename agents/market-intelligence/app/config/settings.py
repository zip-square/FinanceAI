from __future__ import annotations
import os
from pathlib import Path
from dotenv import load_dotenv

ROOT_DIR = Path(__file__).resolve().parents[2]
load_dotenv(ROOT_DIR / ".env")
APP_NAME = "FinanceAI Market Intelligence"
API_KEY = os.getenv("MARKET_API_KEY", "")
PROVIDER = os.getenv("MARKET_DATA_PROVIDER", "yfinance").lower()
DATABASE_PATH = Path(os.getenv("MARKET_DATABASE_PATH", str(ROOT_DIR / "data" / "market.db")))
REQUEST_TIMEOUT_SECONDS = float(os.getenv("MARKET_REQUEST_TIMEOUT_SECONDS", "20"))
MAX_HISTORY_DAYS = int(os.getenv("MARKET_MAX_HISTORY_DAYS", "3650"))

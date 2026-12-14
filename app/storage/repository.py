import json
import sqlite3
from datetime import datetime, timezone
from pathlib import Path
from app.config.settings import DATABASE_PATH

def initialize_database(path: Path = DATABASE_PATH) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    with sqlite3.connect(path) as conn:
        conn.execute("""CREATE TABLE IF NOT EXISTS articles (
        id INTEGER PRIMARY KEY AUTOINCREMENT, url TEXT NOT NULL UNIQUE,
        title TEXT NOT NULL, source TEXT NOT NULL, published_at TEXT,
        collected_at TEXT NOT NULL, payload_json TEXT NOT NULL)""")
        conn.execute("CREATE INDEX IF NOT EXISTS idx_articles_published ON articles(published_at)")

def save_articles(items: list[dict], path: Path = DATABASE_PATH) -> int:
    initialize_database(path); saved = 0
    with sqlite3.connect(path) as conn:
        for item in items:
            payload = json.dumps(item, ensure_ascii=False, default=str)
            cursor = conn.execute("""INSERT OR IGNORE INTO articles
            (url,title,source,published_at,collected_at,payload_json) VALUES (?,?,?,?,?,?)""",
            (item["url"],item["title"],item["source"],
             item.get("published_at").isoformat() if item.get("published_at") else None,
             item.get("collected_at",datetime.now(timezone.utc)).isoformat(),payload))
            saved += cursor.rowcount
    return saved

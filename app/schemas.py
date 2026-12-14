from datetime import datetime
from pydantic import BaseModel, Field, HttpUrl

class NewsArticle(BaseModel):
    title: str = Field(min_length=3, max_length=500)
    source: str = Field(min_length=1, max_length=200)
    url: HttpUrl
    published_at: datetime | None = None
    collected_at: datetime
    description: str = ""
    content: str = ""
    category: str = "Unclassified"
    technologies: list[str] = Field(default_factory=list)
    summary: str = ""
    technical_significance: str = ""
    industry_impact: str = ""
    importance_score: int = Field(default=0, ge=0, le=100)
    emerging_signal: bool = False
    confidence: float = Field(default=0.0, ge=0.0, le=1.0)
    analysis_provider: str = "pending"

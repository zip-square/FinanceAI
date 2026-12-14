from app.processors.deduplicator import deduplicate, canonicalize_url
from app.processors.classification import classify_text
from app.processors.scoring import analyze_baseline

def test_canonicalize_removes_tracking_parameters():
    assert canonicalize_url("https://EXAMPLE.com/story?utm_source=x&id=1#top") == "https://example.com/story?id=1"

def test_deduplicate_url_and_title():
    rows = [{"url":"https://example.com/a?utm_source=x","title":"A Story"},
            {"url":"https://example.com/a","title":"Another title"},
            {"url":"https://example.com/b","title":" a   story "}]
    assert len(deduplicate(rows)) == 1

def test_classification_ai():
    assert classify_text("New large language model released") == "Artificial Intelligence"

def test_baseline_score_bounds():
    result = analyze_baseline("New quantum computing platform announced")
    assert 0 <= result["importance_score"] <= 100
    assert result["emerging_signal"] is True

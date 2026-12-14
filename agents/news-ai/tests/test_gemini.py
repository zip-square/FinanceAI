import asyncio

from app.intelligence.gemini import _fallback, enrich_with_gemini


def test_fallback_preserves_baseline_fields_and_marks_provider():
    original = [{
        "id": "news-1",
        "title": "Example AI release",
        "importance_score": 70,
        "analysis_provider": "baseline",
        "summary": "Baseline summary",
    }]
    result, error = _fallback(original, "test failure")
    assert error == "test failure"
    assert result[0]["importance_score"] == 70
    assert result[0]["summary"] == "Baseline summary"
    assert result[0]["analysis_provider"] == "baseline_fallback"
    assert result[0]["ai_analysis_status"] == "fallback"


def test_empty_batch_does_not_call_provider():
    result, error = asyncio.run(enrich_with_gemini([]))
    assert result == []
    assert error is None

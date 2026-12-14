from app.collectors.article_extractor import MAX_CONTENT_CHARS

def test_content_limit_is_reasonable():
    assert MAX_CONTENT_CHARS == 30000

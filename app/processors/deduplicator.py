from urllib.parse import parse_qsl, urlencode, urlsplit, urlunsplit

TRACKING_PARAMS = {"fbclid", "gclid", "mc_cid", "mc_eid", "ref", "source"}

def canonicalize_url(url: str) -> str:
    parts = urlsplit(url.strip())
    query = [(k,v) for k,v in parse_qsl(parts.query, keep_blank_values=True)
             if not k.lower().startswith("utm_") and k.lower() not in TRACKING_PARAMS]
    return urlunsplit((parts.scheme.lower(), parts.netloc.lower(), parts.path.rstrip("/") or "/", urlencode(query), ""))

def deduplicate(items: list[dict]) -> list[dict]:
    seen_urls, seen_titles, unique = set(), set(), []
    for item in items:
        url = canonicalize_url(item["url"])
        title = " ".join(item["title"].casefold().split())
        if url in seen_urls or title in seen_titles:
            continue
        seen_urls.add(url); seen_titles.add(title)
        item["url"] = url
        unique.append(item)
    return unique

from app.processors.classification import CATEGORIES

EMERGING_TERMS = {"quantum computing","neuromorphic computing","photonic computing","brain-computer interface","spatial computing","agentic ai","world model","small language model","multimodal model"}

def analyze_baseline(title: str, description: str = "") -> dict:
    text = f"{title} {description}".casefold()
    category = next((n for n, terms in CATEGORIES.items() if any(t in text for t in terms)), "General Technology")
    matched = sorted({t for terms in CATEGORIES.values() for t in terms if t in text})
    emerging = sorted(t for t in EMERGING_TERMS if t in text)
    score = 25 + min(30, len(matched)*5)
    score += 20 if any(w in text for w in ("launch","release","introduce","announced","open source")) else 0
    score += 15 if emerging else 0
    return {"category":category,"technologies":matched[:12],"importance_score":min(score,100),
            "emerging_signal":bool(emerging),"confidence":0.35,
            "summary":description[:500] if description else title,
            "technical_significance":"Requires AI analysis and source verification.",
            "industry_impact":"Not assessed by baseline analyzer.","analysis_provider":"baseline"}

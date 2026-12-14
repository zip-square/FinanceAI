CATEGORIES = {
 "Artificial Intelligence": ["artificial intelligence","ai model","llm","language model","generative ai","ai agent","gemini","gpt","claude"],
 "Machine Learning": ["machine learning","deep learning","neural network","training dataset","inference","pytorch","tensorflow"],
 "Cloud Computing": ["aws","amazon web services","azure","google cloud","cloud computing","serverless","cloud platform"],
 "DevOps": ["docker","kubernetes","ci/cd","continuous integration","deployment","terraform","ansible"],
 "Cybersecurity": ["cybersecurity","vulnerability","zero-day","malware","ransomware","security patch","encryption"],
 "Programming & Software": ["python","javascript","typescript","rust","framework","programming language","software release"],
 "Robotics & IoT": ["robotics","robot","iot","internet of things","embedded","esp32","autonomous system"],
 "Emerging Technology": ["quantum computing","photonic computing","neuromorphic","spatial computing","brain-computer interface"],
}
def classify_text(title: str, description: str = "") -> str:
    text = f"{title} {description}".casefold()
    scores = {cat: sum(term in text for term in terms) for cat, terms in CATEGORIES.items()}
    best = max(scores, key=scores.get)
    return best if scores[best] else "General Technology"

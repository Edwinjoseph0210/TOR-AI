import google.generativeai as genai
from openai import OpenAI
import re

from app.config import GEMINI_API_KEY, MISTRAL_API_KEY
from app.services.text_cleaning import clean_text_for_storage

# Setup Gemini
genai.configure(api_key=GEMINI_API_KEY)

# Setup Mistral (via OpenAI-compatible API)
mistral_client = OpenAI(
    api_key=MISTRAL_API_KEY,
    base_url="https://api.mistral.ai/v1"
)


def generate_with_gemini(prompt: str) -> str:
    model = genai.GenerativeModel("gemini-pro")
    response = model.generate_content(prompt)
    return response.text


def generate_with_mistral(prompt: str) -> str:
    response = mistral_client.chat.completions.create(
        model="mistral-medium",
        messages=[
            {"role": "user", "content": prompt}
        ]
    )
    return response.choices[0].message.content


def generate_teaching_content(prompt: str) -> str:
    try:
        raw = generate_with_gemini(prompt)
    except Exception as e:
        print("Gemini failed, switching to Mistral:", e)
        raw = generate_with_mistral(prompt)

    return clean_text_for_storage(raw)
    
def build_teaching_prompt(content: str) -> str:
    return f"""
You are an expert teacher.

Teach the following content step by step in simple language, in human understandable format, shed the asterisks.

Break it into:
- Introduction
- Key Concepts
- Examples
- Summary

Pause naturally for student questions.

Content:
{content[:3000]}
"""

def split_into_chunks(text: str, chunk_size: int = 420):
    """
    Split lesson content into sentence-aware chunks so resume points feel natural.

    We keep chunks small enough for responsive Q&A interruptions while avoiding
    hard character cuts in the middle of a sentence.
    """
    cleaned = (text or "").strip()
    if not cleaned:
        return []

    sentences = [s.strip() for s in re.split(r"(?<=[.!?])\s+", cleaned) if s.strip()]
    if not sentences:
        return [cleaned[:chunk_size]]

    chunks = []
    current = ""

    for sentence in sentences:
        candidate = f"{current} {sentence}".strip() if current else sentence

        if len(candidate) <= chunk_size:
            current = candidate
            continue

        if current:
            chunks.append(current)
            current = sentence
        else:
            # Single very long sentence fallback.
            for i in range(0, len(sentence), chunk_size):
                part = sentence[i:i + chunk_size].strip()
                if part:
                    chunks.append(part)
            current = ""

    if current:
        chunks.append(current)

    return chunks

def generate_teaching_step(chunk: str) -> str:
    prompt = f"""
You are a teacher.

Explain this part clearly and simply.
End naturally so students can ask questions.

Content:
{chunk}
"""
    return generate_teaching_content(prompt)
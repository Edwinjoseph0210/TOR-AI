import json
import os
from pathlib import Path

from app.services.ai_service import generate_teaching_step, split_into_chunks
from app.services.text_cleaning import clean_text_for_storage

PLAN_DIR = Path("session_plans")
PLAN_DIR.mkdir(exist_ok=True)


def _plan_path(session_id: int) -> Path:
    return PLAN_DIR / f"session_{session_id}.json"


def build_session_plan(session_id: int, content_text: str) -> dict:
    """
    Precompute teaching chunks for a session at creation time.
    This shifts generation cost earlier so live lecture controls are faster.
    """
    chunks = split_into_chunks(content_text)

    plan = {
        "session_id": session_id,
        "chunk_count": len(chunks),
        "chunks": [],
    }

    for index, chunk in enumerate(chunks):
        try:
            teaching = generate_teaching_step(chunk)
            teaching = clean_text_for_storage(teaching)
        except Exception:
            # Fallback: use the chunk itself if generation fails.
            teaching = clean_text_for_storage(chunk)

        plan["chunks"].append(
            {
                "index": index,
                "content_chunk": chunk,
                "teaching_text": teaching,
            }
        )

    _plan_path(session_id).write_text(json.dumps(plan, ensure_ascii=True), encoding="utf-8")
    return plan


def load_session_plan(session_id: int) -> dict | None:
    path = _plan_path(session_id)
    if not path.exists():
        return None

    try:
        return json.loads(path.read_text(encoding="utf-8"))
    except Exception:
        return None


def get_plan_teaching_chunks(session_id: int) -> list[str] | None:
    plan = load_session_plan(session_id)
    if not plan:
        return None

    chunks = plan.get("chunks", [])
    teaching_chunks = []
    for chunk in chunks:
        text = (chunk or {}).get("teaching_text", "")
        if text:
            teaching_chunks.append(text)

    return teaching_chunks if teaching_chunks else None


def delete_session_plan(session_id: int):
    path = _plan_path(session_id)
    if path.exists():
        os.remove(path)

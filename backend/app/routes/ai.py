from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.db.session import get_db
from app.models.classroom import Classroom
from app.models.content import Content
from app.models.session import Session as SessionModel
from app.models.session_state import SessionState
from app.models.user import User
from app.services.ai_service import (
    build_teaching_prompt,
    generate_teaching_content,
    generate_teaching_step,
    split_into_chunks,
)
from app.services.audio_service import text_to_speech
from app.services.session_plan_service import get_plan_teaching_chunks
from app.utils.dependencies import get_current_user

router = APIRouter()


def validate_user_access(session_obj: SessionModel, current_user: User, db: Session):
    if current_user.role == "admin":
        return

    if current_user.role == "teacher":
        from app.models.teacher_classroom import TeacherClassroom

        assignment = db.query(TeacherClassroom).filter(
            TeacherClassroom.teacher_id == current_user.id,
            TeacherClassroom.classroom_id == session_obj.classroom_id,
        ).first()
        if assignment:
            return

    if current_user.role == "classroom":
        classroom = db.query(Classroom).filter(Classroom.user_id == current_user.id).first()
        if classroom and classroom.id == session_obj.classroom_id:
            return

    raise HTTPException(status_code=403, detail="Access denied")


def enforce_classroom_ownership(session_obj: SessionModel, current_user: User, db: Session):
    if current_user.role != "classroom":
        return

    classroom = db.query(Classroom).filter(Classroom.user_id == current_user.id).first()
    if not classroom or classroom.id != session_obj.classroom_id:
        raise HTTPException(status_code=403, detail="Not your classroom session")


def get_session_or_404(session_id: int, db: Session) -> SessionModel:
    session_obj = db.query(SessionModel).filter(SessionModel.id == session_id).first()
    if not session_obj:
        raise HTTPException(status_code=404, detail="Session not found")
    return session_obj


def build_content_chunks_or_status(content: Content):
    chunks = split_into_chunks(content.extracted_text)
    if not chunks:
        return None, {
            "message": "This session has no extracted text yet. Ask the teacher to upload a text-readable PDF or re-upload content.",
            "audio": None,
            "status": "needs_content",
        }
    return chunks, None


def get_teaching_chunks_for_session(session_obj: SessionModel, content: Content):
    # Prefer precomputed teaching plan generated at session creation.
    planned_chunks = get_plan_teaching_chunks(session_obj.id)
    if planned_chunks:
        return planned_chunks, None

    chunks, empty_response = build_content_chunks_or_status(content)
    if empty_response:
        return None, empty_response

    generated_chunks = []
    for chunk in chunks:
        try:
            generated_chunks.append(generate_teaching_step(chunk))
        except Exception:
            generated_chunks.append(chunk)

    return generated_chunks, None


@router.get("/teach/{session_id}")
def teach_session(
    session_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    session_obj = get_session_or_404(session_id, db)
    validate_user_access(session_obj, current_user, db)
    enforce_classroom_ownership(session_obj, current_user, db)

    content = db.query(Content).filter(Content.id == session_obj.content_id).first()
    if not content:
        raise HTTPException(status_code=404, detail="Content not found")

    prompt = build_teaching_prompt(content.extracted_text)
    ai_output = generate_teaching_content(prompt)

    return {
        "session_id": session_id,
        "teaching_content": ai_output,
    }


@router.post("/ask")
def ask_content_question(
    question: str,
    content_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    _ = current_user
    content = db.query(Content).filter(Content.id == content_id).first()
    if not content:
        raise HTTPException(status_code=404, detail="Content not found")

    prompt = f"""
Answer the question based ONLY on the following content.

Content:
{content.extracted_text[:3000]}

Question:
{question}
"""

    answer = generate_teaching_content(prompt)
    return {"answer": answer}


@router.post("/start/{session_id}")
def start_session(
    session_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
    force_restart: bool = False,
):
    session_obj = get_session_or_404(session_id, db)
    validate_user_access(session_obj, current_user, db)
    enforce_classroom_ownership(session_obj, current_user, db)

    content = db.query(Content).filter(Content.id == session_obj.content_id).first()
    if not content:
        raise HTTPException(status_code=404, detail="Content not found")

    chunks, empty_response = get_teaching_chunks_for_session(session_obj, content)
    if empty_response:
        return empty_response

    state = db.query(SessionState).filter(SessionState.session_id == session_id).first()
    if state and state.current_index > 0 and not force_restart:
        # Resume from where session last stopped instead of restarting.
        next_index = state.current_index
        if next_index >= len(chunks):
            return {"message": "Session completed", "status": "completed"}
        teaching = chunks[next_index]
        state.current_index = next_index + 1
        state.status = "running"
        resumed = True
        chunk_index = next_index
    else:
        # Fresh start (or explicit restart) from first chunk.
        if state:
            state.current_index = 1
            state.status = "running"
        else:
            state = SessionState(session_id=session_id, current_index=1, status="running")
            db.add(state)
        teaching = chunks[0]
        resumed = False
        chunk_index = 0

    db.commit()

    if not teaching:
        teaching = "Session started, but content could not be prepared."

    try:
        audio_file = text_to_speech(teaching)
        audio_url = f"http://127.0.0.1:8000/{audio_file}"
    except Exception:
        audio_url = None

    return {
        "message": teaching,
        "audio": audio_url,
        "status": "waiting_for_question",
        "chunk_index": chunk_index,
        "resumed": resumed,
    }


@router.post("/ask/{session_id}")
def ask_session_question(
    session_id: int,
    question: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    session_obj = get_session_or_404(session_id, db)
    validate_user_access(session_obj, current_user, db)
    enforce_classroom_ownership(session_obj, current_user, db)

    state = db.query(SessionState).filter(SessionState.session_id == session_id).first()
    if not state:
        raise HTTPException(status_code=400, detail="Session has not started")
    state.status = "paused"

    content = db.query(Content).filter(Content.id == session_obj.content_id).first()
    if not content:
        raise HTTPException(status_code=404, detail="Content not found")

    prompt = f"""
Answer the question based on this content:

{content.extracted_text[:3000]}

Question:
{question}
"""

    answer = generate_teaching_content(prompt)

    try:
        audio_file = text_to_speech(answer)
        audio_url = f"http://127.0.0.1:8000/{audio_file}"
    except Exception:
        audio_url = None

    db.commit()

    return {
        "answer": answer,
        "audio": audio_url,
        "status": "waiting_for_continue",
    }


@router.post("/continue/{session_id}")
def continue_session(
    session_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    session_obj = get_session_or_404(session_id, db)
    validate_user_access(session_obj, current_user, db)
    enforce_classroom_ownership(session_obj, current_user, db)

    state = db.query(SessionState).filter(SessionState.session_id == session_id).first()
    if not state:
        raise HTTPException(status_code=400, detail="Session has not started")

    if state.status == "paused":
        state.status = "running"

    content = db.query(Content).filter(Content.id == session_obj.content_id).first()
    if not content:
        raise HTTPException(status_code=404, detail="Content not found")

    chunks, empty_response = get_teaching_chunks_for_session(session_obj, content)
    if empty_response:
        return empty_response

    next_index = state.current_index
    if next_index >= len(chunks):
        db.commit()
        return {"message": "Session completed"}

    teaching = chunks[next_index] if chunks[next_index] else "Could not load the next teaching step."

    try:
        audio_file = text_to_speech(teaching)
        audio_url = f"http://127.0.0.1:8000/{audio_file}"
    except Exception:
        audio_url = None

    state.current_index = next_index + 1

    db.commit()

    return {
        "message": teaching,
        "audio": audio_url,
        "status": "waiting_for_question",
        "chunk_index": next_index,
    }
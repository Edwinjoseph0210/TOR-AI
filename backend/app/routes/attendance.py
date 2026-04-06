import os
from datetime import datetime, timedelta

from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile
from PIL import Image
from sqlalchemy.orm import Session

from app.db.session import get_db
from app.models.attendance import Attendance
from app.models.attendance_log import AttendanceLog
from app.models.classroom import Classroom
from app.models.content import Content
from app.models.session import Session as SessionModel
from app.models.student import Student
from app.models.teacher_classroom import TeacherClassroom
from app.models.user import User
from app.schemas.attendance import (
    AttendanceFaceCheckResponse,
    AttendanceBulkMarkRequest,
    AttendanceMarkRequest,
    AttendanceSessionResponse,
    AttendanceStudentItem,
)
from app.schemas.attendance_view import (
    AttendanceHistoryItem,
    AttendanceLogItem,
    ClassroomAttendanceSummaryItem,
    StudentActiveSession,
    StudentSessionListItem,
    StudentAttendanceSummary,
)
from app.utils.dependencies import get_current_user, require_role

router = APIRouter()
JOIN_WINDOW_MINUTES = 10


def _average_hash_from_image(image: Image.Image, size: int = 16) -> int:
    grayscale = image.convert("L").resize((size, size))
    pixels = list(grayscale.getdata())
    avg = sum(pixels) / len(pixels)
    bits = 0
    for index, pixel in enumerate(pixels):
        if pixel >= avg:
            bits |= (1 << index)
    return bits


def _average_hash_from_upload(file: UploadFile) -> int:
    file.file.seek(0)
    image = Image.open(file.file)
    return _average_hash_from_image(image)


def _average_hash_from_file(path: str) -> int | None:
    if not os.path.exists(path):
        return None
    try:
        with Image.open(path) as image:
            return _average_hash_from_image(image)
    except Exception:
        return None


def _hamming_distance(a: int, b: int) -> int:
    return (a ^ b).bit_count()


def _find_active_session_for_classroom(classroom_id: int, db: Session) -> SessionModel | None:
    now = datetime.utcnow()
    sessions = db.query(SessionModel).filter(SessionModel.classroom_id == classroom_id).all()
    active: list[SessionModel] = []

    for session in sessions:
        if not session.start_time or not session.duration:
            continue
        end_time = session.start_time + timedelta(minutes=session.duration)
        if session.start_time <= now <= end_time:
            active.append(session)

    if not active:
        return None
    return sorted(active, key=lambda item: item.start_time, reverse=True)[0]


def _is_within_join_window(session_obj: SessionModel, now: datetime | None = None) -> bool:
    if not session_obj.start_time:
        return False
    current = now or datetime.utcnow()
    join_window_end = session_obj.start_time + timedelta(minutes=JOIN_WINDOW_MINUTES)
    return session_obj.start_time <= current <= join_window_end


def _normalize_name(value: str) -> str:
    return "".join(ch.lower() for ch in (value or "") if ch.isalnum())


def _reference_paths_for_student(student: Student) -> list[str]:
    paths: list[str] = []

    if student.photo_path:
        paths.append(os.path.join("uploads", student.photo_path))

    faces_root = "faces 2"
    if os.path.isdir(faces_root):
        normalized_target = _normalize_name(student.name)
        for folder in os.listdir(faces_root):
            folder_path = os.path.join(faces_root, folder)
            if not os.path.isdir(folder_path):
                continue
            if _normalize_name(folder) != normalized_target:
                continue
            for name in os.listdir(folder_path):
                lower = name.lower()
                if lower.endswith((".jpg", ".jpeg", ".png", ".webp")):
                    paths.append(os.path.join(folder_path, name))

    ai_faces_root = os.path.join("AI_Face_Recognition-main 2", "faces")
    if os.path.isdir(ai_faces_root):
        normalized_target = _normalize_name(student.name)
        for name in os.listdir(ai_faces_root):
            lower = name.lower()
            if not lower.endswith((".jpg", ".jpeg", ".png", ".webp")):
                continue
            basename = os.path.splitext(name)[0]
            if _normalize_name(basename) == normalized_target:
                paths.append(os.path.join(ai_faces_root, name))

    # Keep insertion order but remove duplicates.
    deduped: list[str] = []
    seen = set()
    for path in paths:
        if path in seen:
            continue
        seen.add(path)
        deduped.append(path)
    return deduped


def _get_session_or_404(session_id: int, db: Session) -> SessionModel:
    session_obj = db.query(SessionModel).filter(SessionModel.id == session_id).first()
    if not session_obj:
        raise HTTPException(status_code=404, detail="Session not found")
    return session_obj


def _validate_access(session_obj: SessionModel, current_user: User, db: Session):
    if current_user.role == "admin":
        return

    if current_user.role == "teacher":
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


def _initialize_missing_records(session_id: int, classroom_id: int, db: Session):
    students = db.query(Student).filter(Student.classroom_id == classroom_id).all()
    if not students:
        return []

    existing = db.query(Attendance).filter(Attendance.session_id == session_id).all()
    existing_student_ids = {row.student_id for row in existing}

    for student in students:
        if student.id in existing_student_ids:
            continue
        db.add(
            Attendance(
                session_id=session_id,
                student_id=student.id,
                status="unmarked",
            )
        )

    db.commit()
    return students


def _record_attendance_log(
    session_obj: SessionModel,
    student_id: int,
    previous_status: str | None,
    new_status: str,
    current_user: User,
    db: Session,
    source: str = "manual",
    confidence_score: float | None = None,
    reason: str | None = None,
):
    db.add(
        AttendanceLog(
            session_id=session_obj.id,
            classroom_id=session_obj.classroom_id,
            student_id=student_id,
            previous_status=previous_status,
            new_status=new_status,
            source=source,
            actor_user_id=current_user.id,
            actor_role=current_user.role,
            confidence_score=confidence_score,
            reason=reason,
        )
    )


def _summary_percentage(total_sessions: int, present_count: int) -> float:
    if total_sessions == 0:
        return 0.0
    return round((present_count / total_sessions) * 100.0, 2)


def _can_view_classroom(classroom_id: int, current_user: User, db: Session):
    if current_user.role == "admin":
        return

    if current_user.role == "teacher":
        assignment = db.query(TeacherClassroom).filter(
            TeacherClassroom.teacher_id == current_user.id,
            TeacherClassroom.classroom_id == classroom_id,
        ).first()
        if assignment:
            return

    if current_user.role == "classroom":
        classroom = db.query(Classroom).filter(Classroom.user_id == current_user.id).first()
        if classroom and classroom.id == classroom_id:
            return

    raise HTTPException(status_code=403, detail="Access denied")


def _build_session_response(session_obj: SessionModel, db: Session) -> AttendanceSessionResponse:
    students = db.query(Student).filter(Student.classroom_id == session_obj.classroom_id).all()
    records = db.query(Attendance).filter(Attendance.session_id == session_obj.id).all()
    records_by_student = {record.student_id: record for record in records}

    items: list[AttendanceStudentItem] = []
    marked_count = 0

    for student in students:
        record = records_by_student.get(student.id)
        status = record.status if record else "unmarked"
        if status != "unmarked":
            marked_count += 1
        items.append(
            AttendanceStudentItem(
                student_id=student.id,
                student_name=student.name,
                status=status,
                notes=record.notes if record else None,
                marked_at=record.marked_at if record else None,
            )
        )

    return AttendanceSessionResponse(
        session_id=session_obj.id,
        classroom_id=session_obj.classroom_id,
        total_students=len(students),
        marked_count=marked_count,
        students=items,
    )


@router.post("/session/{session_id}/initialize", response_model=AttendanceSessionResponse)
def initialize_attendance(
    session_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    session_obj = _get_session_or_404(session_id, db)
    _validate_access(session_obj, current_user, db)
    _initialize_missing_records(session_obj.id, session_obj.classroom_id, db)
    return _build_session_response(session_obj, db)


@router.get("/session/{session_id}", response_model=AttendanceSessionResponse)
def get_session_attendance(
    session_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    session_obj = _get_session_or_404(session_id, db)
    _validate_access(session_obj, current_user, db)
    _initialize_missing_records(session_obj.id, session_obj.classroom_id, db)
    return _build_session_response(session_obj, db)


@router.put("/session/{session_id}/student/{student_id}", response_model=AttendanceSessionResponse)
def mark_student_attendance(
    session_id: int,
    student_id: int,
    payload: AttendanceMarkRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    session_obj = _get_session_or_404(session_id, db)
    _validate_access(session_obj, current_user, db)

    student = db.query(Student).filter(Student.id == student_id).first()
    if not student or student.classroom_id != session_obj.classroom_id:
        raise HTTPException(status_code=404, detail="Student not found in this session classroom")

    record = db.query(Attendance).filter(
        Attendance.session_id == session_id,
        Attendance.student_id == student_id,
    ).first()

    if not record:
        record = Attendance(session_id=session_id, student_id=student_id)
        db.add(record)
        previous_status = "unmarked"
    else:
        previous_status = record.status

    record.status = payload.status
    record.notes = payload.notes
    record.marked_by_user_id = current_user.id
    record.marked_at = datetime.utcnow()

    _record_attendance_log(
        session_obj=session_obj,
        student_id=student_id,
        previous_status=previous_status,
        new_status=payload.status,
        current_user=current_user,
        db=db,
        source="manual",
        reason=payload.notes,
    )

    db.commit()
    return _build_session_response(session_obj, db)


@router.post("/session/{session_id}/face-checkin", response_model=AttendanceFaceCheckResponse)
def mark_by_face_checkin(
    session_id: int,
    image: UploadFile = File(...),
    min_confidence: float = Form(0.70),
    notes: str | None = Form(None),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    session_obj = _get_session_or_404(session_id, db)
    _validate_access(session_obj, current_user, db)
    _initialize_missing_records(session_obj.id, session_obj.classroom_id, db)

    if min_confidence < 0 or min_confidence > 1:
        raise HTTPException(status_code=400, detail="min_confidence must be between 0 and 1")

    candidates = db.query(Student).filter(Student.classroom_id == session_obj.classroom_id).all()
    if not candidates:
        raise HTTPException(status_code=404, detail="No students found for this classroom")

    uploaded_hash = _average_hash_from_upload(image)
    bit_length = 16 * 16

    best_student: Student | None = None
    best_confidence = -1.0

    for student in candidates:
        reference_paths = _reference_paths_for_student(student)
        if not reference_paths:
            continue

        student_best = -1.0
        for reference_path in reference_paths:
            ref_hash = _average_hash_from_file(reference_path)
            if ref_hash is None:
                continue

            distance = _hamming_distance(uploaded_hash, ref_hash)
            confidence = round(max(0.0, 1.0 - (distance / bit_length)), 4)
            if confidence > student_best:
                student_best = confidence

        if student_best > best_confidence:
            best_confidence = student_best
            best_student = student

    if not best_student:
        raise HTTPException(status_code=404, detail="No valid student reference photos found")

    if best_confidence < min_confidence:
        raise HTTPException(
            status_code=404,
            detail=f"Face not matched confidently (best={best_confidence:.2f}, min={min_confidence:.2f})"
        )

    record = db.query(Attendance).filter(
        Attendance.session_id == session_id,
        Attendance.student_id == best_student.id,
    ).first()

    if not record:
        record = Attendance(session_id=session_id, student_id=best_student.id)
        db.add(record)
        previous_status = "unmarked"
    else:
        previous_status = record.status

    note_text = f"Face check-in ({best_confidence:.2f})"
    if notes:
        note_text = f"{note_text} - {notes.strip()}"

    record.status = "present"
    record.notes = note_text
    record.marked_by_user_id = current_user.id
    record.marked_at = datetime.utcnow()

    _record_attendance_log(
        session_obj=session_obj,
        student_id=best_student.id,
        previous_status=previous_status,
        new_status="present",
        current_user=current_user,
        db=db,
        source="face",
        confidence_score=best_confidence,
        reason=note_text,
    )

    db.commit()

    return AttendanceFaceCheckResponse(
        session_id=session_id,
        matched_student_id=best_student.id,
        matched_student_name=best_student.name,
        confidence=best_confidence,
        status="present",
        note=note_text,
    )


@router.put("/session/{session_id}/bulk", response_model=AttendanceSessionResponse)
def bulk_mark_attendance(
    session_id: int,
    payload: AttendanceBulkMarkRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    session_obj = _get_session_or_404(session_id, db)
    _validate_access(session_obj, current_user, db)

    if not payload.student_ids:
        raise HTTPException(status_code=400, detail="student_ids cannot be empty")

    students = db.query(Student).filter(
        Student.id.in_(payload.student_ids),
        Student.classroom_id == session_obj.classroom_id,
    ).all()
    valid_student_ids = {student.id for student in students}

    if len(valid_student_ids) != len(set(payload.student_ids)):
        raise HTTPException(status_code=400, detail="One or more students do not belong to this session classroom")

    records = db.query(Attendance).filter(
        Attendance.session_id == session_id,
        Attendance.student_id.in_(payload.student_ids),
    ).all()
    records_by_student = {record.student_id: record for record in records}

    for student_id in payload.student_ids:
        record = records_by_student.get(student_id)
        if not record:
            record = Attendance(session_id=session_id, student_id=student_id)
            db.add(record)
            previous_status = "unmarked"
        else:
            previous_status = record.status

        record.status = payload.status
        record.notes = payload.notes
        record.marked_by_user_id = current_user.id
        record.marked_at = datetime.utcnow()

        _record_attendance_log(
            session_obj=session_obj,
            student_id=student_id,
            previous_status=previous_status,
            new_status=payload.status,
            current_user=current_user,
            db=db,
            source="bulk",
            reason=payload.notes,
        )

    db.commit()
    return _build_session_response(session_obj, db)


@router.get("/student/me/summary", response_model=StudentAttendanceSummary)
def get_my_attendance_summary(
    db: Session = Depends(get_db),
    current_user: User = Depends(require_role("student")),
):
    student = db.query(Student).filter(Student.user_id == current_user.id).first()
    if not student:
        raise HTTPException(status_code=404, detail="Student profile not linked to this account")

    records = db.query(Attendance).filter(Attendance.student_id == student.id).all()
    sessions_by_id = {
        s.id: s
        for s in db.query(SessionModel).filter(SessionModel.id.in_([r.session_id for r in records])).all()
    } if records else {}
    content_ids = [s.content_id for s in sessions_by_id.values() if s.content_id is not None]
    contents_by_id = {
        c.id: c
        for c in db.query(Content).filter(Content.id.in_(content_ids)).all()
    } if content_ids else {}

    present_count = sum(1 for r in records if r.status == "present")
    absent_count = sum(1 for r in records if r.status == "absent")
    late_count = sum(1 for r in records if r.status == "late")
    excused_count = sum(1 for r in records if r.status == "excused")

    history = [
        AttendanceHistoryItem(
            session_id=r.session_id,
            classroom_id=(sessions_by_id.get(r.session_id).classroom_id if sessions_by_id.get(r.session_id) else student.classroom_id),
            status=r.status,
            marked_at=r.marked_at,
            session_start_time=(sessions_by_id.get(r.session_id).start_time if sessions_by_id.get(r.session_id) else None),
            session_duration_minutes=(sessions_by_id.get(r.session_id).duration if sessions_by_id.get(r.session_id) else None),
            content_id=(sessions_by_id.get(r.session_id).content_id if sessions_by_id.get(r.session_id) else None),
            school_hour=(sessions_by_id.get(r.session_id).school_hour if sessions_by_id.get(r.session_id) else None),
            school_hour_custom=(sessions_by_id.get(r.session_id).school_hour_custom if sessions_by_id.get(r.session_id) else None),
            content_label=(
                os.path.basename(contents_by_id[sessions_by_id.get(r.session_id).content_id].file_path)
                if (
                    sessions_by_id.get(r.session_id)
                    and sessions_by_id.get(r.session_id).content_id in contents_by_id
                    and contents_by_id[sessions_by_id.get(r.session_id).content_id].file_path
                )
                else None
            ),
        )
        for r in sorted(records, key=lambda item: item.marked_at or datetime.min, reverse=True)
    ]

    return StudentAttendanceSummary(
        student_id=student.id,
        student_name=student.name,
        total_sessions=len(records),
        present_count=present_count,
        absent_count=absent_count,
        late_count=late_count,
        excused_count=excused_count,
        attendance_percentage=_summary_percentage(len(records), present_count),
        history=history,
    )


@router.get("/student/me/active-session", response_model=StudentActiveSession | None)
def get_my_active_session(
    db: Session = Depends(get_db),
    current_user: User = Depends(require_role("student")),
):
    student = db.query(Student).filter(Student.user_id == current_user.id).first()
    if not student:
        raise HTTPException(status_code=404, detail="Student profile not linked to this account")

    session_obj = _find_active_session_for_classroom(student.classroom_id, db)
    if not session_obj:
        return None

    record = db.query(Attendance).filter(
        Attendance.session_id == session_obj.id,
        Attendance.student_id == student.id,
    ).first()

    return StudentActiveSession(
        session_id=session_obj.id,
        classroom_id=session_obj.classroom_id,
        start_time=session_obj.start_time,
        duration=session_obj.duration,
        school_hour=session_obj.school_hour,
        school_hour_custom=session_obj.school_hour_custom,
        my_status=record.status if record else "unmarked",
    )


@router.get("/student/me/sessions", response_model=list[StudentSessionListItem])
def get_my_sessions(
    db: Session = Depends(get_db),
    current_user: User = Depends(require_role("student")),
):
    student = db.query(Student).filter(Student.user_id == current_user.id).first()
    if not student:
        raise HTTPException(status_code=404, detail="Student profile not linked to this account")

    sessions = db.query(SessionModel).filter(
        SessionModel.classroom_id == student.classroom_id
    ).order_by(SessionModel.start_time.desc()).all()

    if not sessions:
        return []

    records = db.query(Attendance).filter(
        Attendance.student_id == student.id,
        Attendance.session_id.in_([s.id for s in sessions]),
    ).all()
    record_map = {row.session_id: row for row in records}

    now = datetime.utcnow()
    items: list[StudentSessionListItem] = []
    for session in sessions:
        end_time = session.start_time + timedelta(minutes=session.duration or 0) if session.start_time else None
        is_active_now = bool(session.start_time and end_time and session.start_time <= now <= end_time)
        join_window_end = session.start_time + timedelta(minutes=JOIN_WINDOW_MINUTES) if session.start_time else None
        join_allowed_now = bool(session.start_time and join_window_end and session.start_time <= now <= join_window_end)
        status = record_map.get(session.id).status if record_map.get(session.id) else "unmarked"
        items.append(
            StudentSessionListItem(
                session_id=session.id,
                classroom_id=session.classroom_id,
                start_time=session.start_time,
                duration=session.duration,
                school_hour=session.school_hour,
                school_hour_custom=session.school_hour_custom,
                my_status=status,
                is_active_now=is_active_now,
                join_allowed_now=join_allowed_now,
                join_window_end=join_window_end,
            )
        )

    return items


@router.post("/student/me/face-checkin", response_model=AttendanceFaceCheckResponse)
def student_face_checkin(
    image: UploadFile = File(...),
    min_confidence: float = Form(0.70),
    notes: str | None = Form(None),
    db: Session = Depends(get_db),
    current_user: User = Depends(require_role("student")),
):
    student = db.query(Student).filter(Student.user_id == current_user.id).first()
    if not student:
        raise HTTPException(status_code=404, detail="Student profile not linked to this account")

    session_obj = _find_active_session_for_classroom(student.classroom_id, db)
    if not session_obj:
        raise HTTPException(status_code=404, detail="No active class session right now")

    if min_confidence < 0 or min_confidence > 1:
        raise HTTPException(status_code=400, detail="min_confidence must be between 0 and 1")

    _initialize_missing_records(session_obj.id, session_obj.classroom_id, db)

    uploaded_hash = _average_hash_from_upload(image)
    bit_length = 16 * 16

    references = _reference_paths_for_student(student)
    if not references:
        raise HTTPException(status_code=404, detail="No face references found for this student")

    best_confidence = -1.0
    for reference_path in references:
        ref_hash = _average_hash_from_file(reference_path)
        if ref_hash is None:
            continue
        distance = _hamming_distance(uploaded_hash, ref_hash)
        confidence = round(max(0.0, 1.0 - (distance / bit_length)), 4)
        if confidence > best_confidence:
            best_confidence = confidence

    if best_confidence < min_confidence:
        raise HTTPException(
            status_code=404,
            detail=f"Face not matched confidently (best={best_confidence:.2f}, min={min_confidence:.2f})"
        )

    record = db.query(Attendance).filter(
        Attendance.session_id == session_obj.id,
        Attendance.student_id == student.id,
    ).first()

    if not record:
        record = Attendance(session_id=session_obj.id, student_id=student.id)
        db.add(record)
        previous_status = "unmarked"
    else:
        previous_status = record.status

    note_text = f"Student login face check-in ({best_confidence:.2f})"
    if notes:
        note_text = f"{note_text} - {notes.strip()}"

    record.status = "present"
    record.notes = note_text
    record.marked_by_user_id = current_user.id
    record.marked_at = datetime.utcnow()

    _record_attendance_log(
        session_obj=session_obj,
        student_id=student.id,
        previous_status=previous_status,
        new_status="present",
        current_user=current_user,
        db=db,
        source="face",
        confidence_score=best_confidence,
        reason=note_text,
    )

    db.commit()

    return AttendanceFaceCheckResponse(
        session_id=session_obj.id,
        matched_student_id=student.id,
        matched_student_name=student.name,
        confidence=best_confidence,
        status="present",
        note=note_text,
    )


@router.post("/student/me/session/{session_id}/face-checkin", response_model=AttendanceFaceCheckResponse)
def student_face_checkin_for_session(
    session_id: int,
    image: UploadFile = File(...),
    min_confidence: float = Form(0.70),
    notes: str | None = Form(None),
    db: Session = Depends(get_db),
    current_user: User = Depends(require_role("student")),
):
    student = db.query(Student).filter(Student.user_id == current_user.id).first()
    if not student:
        raise HTTPException(status_code=404, detail="Student profile not linked to this account")

    session_obj = _get_session_or_404(session_id, db)
    if session_obj.classroom_id != student.classroom_id:
        raise HTTPException(status_code=403, detail="This session does not belong to your classroom")
    if not _is_within_join_window(session_obj):
        raise HTTPException(
            status_code=403,
            detail=f"Attendance check-in is allowed only in the first {JOIN_WINDOW_MINUTES} minutes after session start"
        )

    if min_confidence < 0 or min_confidence > 1:
        raise HTTPException(status_code=400, detail="min_confidence must be between 0 and 1")

    _initialize_missing_records(session_obj.id, session_obj.classroom_id, db)

    uploaded_hash = _average_hash_from_upload(image)
    bit_length = 16 * 16

    references = _reference_paths_for_student(student)
    if not references:
        raise HTTPException(status_code=404, detail="No face references found for this student")

    best_confidence = -1.0
    for reference_path in references:
        ref_hash = _average_hash_from_file(reference_path)
        if ref_hash is None:
            continue
        distance = _hamming_distance(uploaded_hash, ref_hash)
        confidence = round(max(0.0, 1.0 - (distance / bit_length)), 4)
        if confidence > best_confidence:
            best_confidence = confidence

    if best_confidence < min_confidence:
        raise HTTPException(
            status_code=404,
            detail=f"Face not matched confidently (best={best_confidence:.2f}, min={min_confidence:.2f})"
        )

    record = db.query(Attendance).filter(
        Attendance.session_id == session_obj.id,
        Attendance.student_id == student.id,
    ).first()

    if not record:
        record = Attendance(session_id=session_obj.id, student_id=student.id)
        db.add(record)
        previous_status = "unmarked"
    else:
        previous_status = record.status

    note_text = f"Student session face check-in ({best_confidence:.2f})"
    if notes:
        note_text = f"{note_text} - {notes.strip()}"

    record.status = "present"
    record.notes = note_text
    record.marked_by_user_id = current_user.id
    record.marked_at = datetime.utcnow()

    _record_attendance_log(
        session_obj=session_obj,
        student_id=student.id,
        previous_status=previous_status,
        new_status="present",
        current_user=current_user,
        db=db,
        source="face",
        confidence_score=best_confidence,
        reason=note_text,
    )

    db.commit()

    return AttendanceFaceCheckResponse(
        session_id=session_obj.id,
        matched_student_id=student.id,
        matched_student_name=student.name,
        confidence=best_confidence,
        status="present",
        note=note_text,
    )


@router.get("/classroom/{classroom_id}/summary", response_model=list[ClassroomAttendanceSummaryItem])
def get_classroom_attendance_summary(
    classroom_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    _can_view_classroom(classroom_id, current_user, db)

    students = db.query(Student).filter(Student.classroom_id == classroom_id).all()
    if not students:
        return []

    student_ids = [student.id for student in students]
    records = db.query(Attendance).filter(Attendance.student_id.in_(student_ids)).all()

    records_by_student: dict[int, list[Attendance]] = {}
    for record in records:
        records_by_student.setdefault(record.student_id, []).append(record)

    summary: list[ClassroomAttendanceSummaryItem] = []
    for student in sorted(students, key=lambda s: (s.roll_number or 999999, s.name.lower())):
        student_records = records_by_student.get(student.id, [])
        total_sessions = len(student_records)
        present_count = sum(1 for r in student_records if r.status == "present")
        absent_count = sum(1 for r in student_records if r.status == "absent")
        late_count = sum(1 for r in student_records if r.status == "late")
        excused_count = sum(1 for r in student_records if r.status == "excused")

        summary.append(
            ClassroomAttendanceSummaryItem(
                student_id=student.id,
                student_name=student.name,
                roll_number=student.roll_number,
                total_sessions=total_sessions,
                present_count=present_count,
                absent_count=absent_count,
                late_count=late_count,
                excused_count=excused_count,
                attendance_percentage=_summary_percentage(total_sessions, present_count),
            )
        )

    return summary


@router.get("/logs", response_model=list[AttendanceLogItem])
def get_attendance_logs(
    classroom_id: int | None = None,
    session_id: int | None = None,
    student_id: int | None = None,
    limit: int = 100,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    safe_limit = max(1, min(limit, 500))

    query = db.query(AttendanceLog)

    if classroom_id is not None:
        _can_view_classroom(classroom_id, current_user, db)
        query = query.filter(AttendanceLog.classroom_id == classroom_id)
    elif current_user.role == "teacher":
        allowed_classrooms = db.query(TeacherClassroom.classroom_id).filter(
            TeacherClassroom.teacher_id == current_user.id
        ).all()
        allowed_ids = [row[0] for row in allowed_classrooms]
        if not allowed_ids:
            return []
        query = query.filter(AttendanceLog.classroom_id.in_(allowed_ids))
    elif current_user.role == "classroom":
        classroom = db.query(Classroom).filter(Classroom.user_id == current_user.id).first()
        if not classroom:
            return []
        query = query.filter(AttendanceLog.classroom_id == classroom.id)
    elif current_user.role == "student":
        student = db.query(Student).filter(Student.user_id == current_user.id).first()
        if not student:
            return []
        query = query.filter(AttendanceLog.student_id == student.id)

    if session_id is not None:
        query = query.filter(AttendanceLog.session_id == session_id)
    if student_id is not None:
        query = query.filter(AttendanceLog.student_id == student_id)

    logs = query.order_by(AttendanceLog.created_at.desc()).limit(safe_limit).all()
    return logs
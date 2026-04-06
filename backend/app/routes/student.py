import os
import shutil
import uuid

from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile
from sqlalchemy.orm import Session

from app.db.session import get_db
from app.models.student import Student
from app.models.classroom import Classroom
from app.models.teacher_classroom import TeacherClassroom
from app.models.user import User
from app.schemas.student import StudentCreate, StudentResponse
from app.utils.dependencies import get_current_user, require_role

router = APIRouter()
PHOTO_DIR = "uploads/student_photos"
os.makedirs(PHOTO_DIR, exist_ok=True)


def _recompute_roll_numbers(classroom_id: int, db: Session):
    students = db.query(Student).filter(Student.classroom_id == classroom_id).all()
    ordered = sorted(students, key=lambda s: ((s.name or "").strip().lower(), s.id))
    for index, student in enumerate(ordered, start=1):
        student.roll_number = index


def _validate_classroom_exists(classroom_id: int, db: Session):
    classroom = db.query(Classroom).filter(Classroom.id == classroom_id).first()
    if not classroom:
        raise HTTPException(status_code=404, detail="Classroom not found")
    return classroom


def _can_view_classroom_roster(classroom_id: int, current_user: User, db: Session):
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


def _save_photo(file: UploadFile) -> str:
    ext = os.path.splitext(file.filename or "")[1].lower()
    if ext not in {".jpg", ".jpeg", ".png", ".webp"}:
        raise HTTPException(status_code=400, detail="Photo must be jpg, jpeg, png, or webp")

    filename = f"{uuid.uuid4()}{ext}"
    relative_path = f"student_photos/{filename}"
    full_path = os.path.join("uploads", relative_path)

    with open(full_path, "wb") as buffer:
        shutil.copyfileobj(file.file, buffer)

    return relative_path

@router.post("/", response_model=StudentResponse)
def create_student(
    student: StudentCreate,
    db: Session = Depends(get_db),
    current_user = Depends(require_role("admin"))
):
    _validate_classroom_exists(student.classroom_id, db)

    if student.user_id:
        user = db.query(User).filter(User.id == student.user_id).first()
        if not user or user.role != "student":
            raise HTTPException(status_code=400, detail="user_id must reference a student user")

    new_student = Student(
        name=student.name,
        classroom_id=student.classroom_id,
        user_id=student.user_id,
    )

    db.add(new_student)
    db.commit()
    _recompute_roll_numbers(student.classroom_id, db)
    db.commit()
    db.refresh(new_student)

    return new_student


@router.post("/with-photo", response_model=StudentResponse)
def create_student_with_photo(
    name: str = Form(...),
    classroom_id: int = Form(...),
    user_id: int | None = Form(None),
    photo: UploadFile = File(...),
    db: Session = Depends(get_db),
    current_user: User = Depends(require_role("admin")),
):
    _ = current_user
    _validate_classroom_exists(classroom_id, db)

    if user_id:
        user = db.query(User).filter(User.id == user_id).first()
        if not user or user.role != "student":
            raise HTTPException(status_code=400, detail="user_id must reference a student user")

    photo_path = _save_photo(photo)

    new_student = Student(
        name=name,
        classroom_id=classroom_id,
        user_id=user_id,
        photo_path=photo_path,
    )
    db.add(new_student)
    db.commit()
    _recompute_roll_numbers(classroom_id, db)
    db.commit()
    db.refresh(new_student)

    return new_student

@router.get("/classroom/{classroom_id}", response_model=list[StudentResponse])
def get_students(
    classroom_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    _can_view_classroom_roster(classroom_id, current_user, db)
    return db.query(Student).filter(Student.classroom_id == classroom_id).order_by(Student.roll_number.asc()).all()


@router.get("/me", response_model=StudentResponse)
def get_my_student_profile(
    db: Session = Depends(get_db),
    current_user: User = Depends(require_role("student")),
):
    student = db.query(Student).filter(Student.user_id == current_user.id).first()
    if not student:
        raise HTTPException(status_code=404, detail="Student profile not linked to this account")
    return student
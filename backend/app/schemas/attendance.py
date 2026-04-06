from datetime import datetime
from typing import Literal

from pydantic import BaseModel

AttendanceStatus = Literal["unmarked", "present", "absent", "late", "excused"]


class AttendanceMarkRequest(BaseModel):
    status: AttendanceStatus
    notes: str | None = None


class AttendanceBulkMarkRequest(BaseModel):
    student_ids: list[int]
    status: AttendanceStatus
    notes: str | None = None


class AttendanceStudentItem(BaseModel):
    student_id: int
    student_name: str
    status: AttendanceStatus
    notes: str | None = None
    marked_at: datetime | None = None


class AttendanceSessionResponse(BaseModel):
    session_id: int
    classroom_id: int
    total_students: int
    marked_count: int
    students: list[AttendanceStudentItem]


class AttendanceFaceCheckResponse(BaseModel):
    session_id: int
    matched_student_id: int
    matched_student_name: str
    confidence: float
    status: AttendanceStatus
    note: str | None = None

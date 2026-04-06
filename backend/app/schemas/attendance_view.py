from datetime import datetime

from pydantic import BaseModel


class AttendanceHistoryItem(BaseModel):
    session_id: int
    classroom_id: int
    status: str
    marked_at: datetime | None = None
    session_start_time: datetime | None = None
    session_duration_minutes: int | None = None
    content_id: int | None = None
    content_label: str | None = None
    school_hour: str | None = None
    school_hour_custom: str | None = None


class StudentAttendanceSummary(BaseModel):
    student_id: int
    student_name: str
    total_sessions: int
    present_count: int
    absent_count: int
    late_count: int
    excused_count: int
    attendance_percentage: float
    history: list[AttendanceHistoryItem]


class StudentActiveSession(BaseModel):
    session_id: int
    classroom_id: int
    start_time: datetime
    duration: int
    school_hour: str | None = None
    school_hour_custom: str | None = None
    my_status: str = "unmarked"


class StudentSessionListItem(BaseModel):
    session_id: int
    classroom_id: int
    start_time: datetime
    duration: int
    school_hour: str | None = None
    school_hour_custom: str | None = None
    my_status: str = "unmarked"
    is_active_now: bool = False
    join_allowed_now: bool = False
    join_window_end: datetime | None = None


class ClassroomAttendanceSummaryItem(BaseModel):
    student_id: int
    student_name: str
    roll_number: int | None = None
    total_sessions: int
    present_count: int
    absent_count: int
    late_count: int
    excused_count: int
    attendance_percentage: float


class AttendanceLogItem(BaseModel):
    id: int
    session_id: int
    classroom_id: int
    student_id: int
    previous_status: str | None = None
    new_status: str
    source: str
    actor_user_id: int | None = None
    actor_role: str | None = None
    confidence_score: float | None = None
    reason: str | None = None
    created_at: datetime

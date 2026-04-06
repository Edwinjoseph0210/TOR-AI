from pydantic import BaseModel
from datetime import datetime

class SessionCreate(BaseModel):
    classroom_id: int
    content_id: int
    start_time: datetime
    duration: int
    school_hour: str | None = None
    school_hour_custom: str | None = None


class SessionResponse(BaseModel):
    id: int
    classroom_id: int
    content_id: int
    start_time: datetime
    duration: int
    school_hour: str | None = None
    school_hour_custom: str | None = None

    class Config:
        from_attributes = True
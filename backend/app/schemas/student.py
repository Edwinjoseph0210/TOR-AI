from pydantic import BaseModel

class StudentCreate(BaseModel):
    name: str
    classroom_id: int
    user_id: int | None = None


class StudentResponse(BaseModel):
    id: int
    name: str
    classroom_id: int
    roll_number: int | None = None
    photo_path: str | None = None
    user_id: int | None = None

    class Config:
        from_attributes = True
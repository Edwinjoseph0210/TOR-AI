from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

DATABASE_URL = "sqlite:///./ai_tutor.db"

engine = create_engine(
    DATABASE_URL, connect_args={"check_same_thread": False}
)

SessionLocal = sessionmaker(bind=engine, autoflush=False, autocommit=False)


def ensure_sqlite_schema_updates():
    if not DATABASE_URL.startswith("sqlite"):
        return

    with engine.begin() as connection:
        session_result = connection.exec_driver_sql("PRAGMA table_info(sessions)")
        session_columns = {row[1] for row in session_result.fetchall()}

        if "school_hour" not in session_columns:
            connection.exec_driver_sql("ALTER TABLE sessions ADD COLUMN school_hour TEXT")
        if "school_hour_custom" not in session_columns:
            connection.exec_driver_sql("ALTER TABLE sessions ADD COLUMN school_hour_custom TEXT")

        result = connection.exec_driver_sql("PRAGMA table_info(students)")
        columns = {row[1] for row in result.fetchall()}

        if "roll_number" not in columns:
            connection.exec_driver_sql("ALTER TABLE students ADD COLUMN roll_number INTEGER")
        if "photo_path" not in columns:
            connection.exec_driver_sql("ALTER TABLE students ADD COLUMN photo_path TEXT")
        if "user_id" not in columns:
            connection.exec_driver_sql("ALTER TABLE students ADD COLUMN user_id INTEGER")
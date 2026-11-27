"""MySQL SQLAlchemy connector with automatic Sample-Data Mode fallback."""
from __future__ import annotations

import os
from typing import Optional
import pandas as pd
from sqlalchemy import create_engine, text
from sqlalchemy.engine import Engine


def get_mysql_engine(
    host: Optional[str] = None,
    port: int = 3306,
    user: Optional[str] = None,
    password: Optional[str] = None,
    database: Optional[str] = None,
) -> Optional[Engine]:
    h = host or os.getenv("MYSQL_HOST")
    u = user or os.getenv("MYSQL_USER")
    db = database or os.getenv("MYSQL_DATABASE")
    pw = password if password is not None else os.getenv("MYSQL_PASSWORD", "")
    if not (h and u and db):
        return None
    url = f"mysql+pymysql://{u}:{pw}@{h}:{port}/{db}"
    engine = create_engine(url, pool_pre_ping=True)
    with engine.connect() as conn:
        conn.execute(text("SELECT 1"))
    return engine


def run_analytical_query(engine: Optional[Engine], sql_text: str) -> pd.DataFrame:
    if engine is None:
        raise RuntimeError("MySQL not connected; use Sample-Data Mode.")
    with engine.connect() as conn:
        return pd.read_sql(text(sql_text), conn)

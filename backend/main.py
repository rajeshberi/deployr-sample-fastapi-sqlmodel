"""FastAPI + SQLModel + Postgres — a faithful adaptation of the
official SQLModel/FastAPI tutorial (the "Hero" CRUD), wired for
deployr: reads the deployr-injected DATABASE_URL, creates its tables
on boot, and listens on $PORT. The frontend proxies /api/* to this
service (the /api prefix is stripped), so routes live at the root.
"""
import os
import time

from fastapi import FastAPI, HTTPException
from sqlmodel import Field, Session, SQLModel, create_engine, select


class Hero(SQLModel, table=True):
    id: int | None = Field(default=None, primary_key=True)
    name: str
    secret_name: str
    age: int | None = Field(default=None)


# deployr injects DATABASE_URL as postgresql://... ; SQLAlchemy 2 +
# psycopg 3 needs the postgresql+psycopg:// driver scheme.
_raw = os.environ.get(
    "DATABASE_URL", "postgresql://localhost:5432/postgres"
)
if _raw.startswith("postgresql://"):
    _raw = _raw.replace("postgresql://", "postgresql+psycopg://", 1)

engine = create_engine(_raw, pool_pre_ping=True)


def _init_db(attempts: int = 15, delay: float = 1.5) -> None:
    """Create tables on boot. deployr starts Postgres and waits for
    pg_isready before this container, but retry defensively so a
    momentary connection blip never crash-loops the container."""
    last: Exception | None = None
    for _ in range(attempts):
        try:
            SQLModel.metadata.create_all(engine)
            return
        except Exception as exc:  # noqa: BLE001 - boot resilience
            last = exc
            time.sleep(delay)
    raise RuntimeError(f"could not init DB after {attempts} tries: {last}")


app = FastAPI(title="deployr sample · FastAPI + SQLModel + Postgres")


@app.on_event("startup")
def on_startup() -> None:
    _init_db()


@app.get("/health")
def health() -> dict:
    return {"ok": True}


@app.get("/heroes")
def list_heroes() -> list[Hero]:
    with Session(engine) as session:
        return list(session.exec(select(Hero)).all())


@app.post("/heroes")
def create_hero(hero: Hero) -> Hero:
    with Session(engine) as session:
        hero.id = None
        session.add(hero)
        session.commit()
        session.refresh(hero)
        return hero


@app.get("/heroes/{hero_id}")
def get_hero(hero_id: int) -> Hero:
    with Session(engine) as session:
        hero = session.get(Hero, hero_id)
        if hero is None:
            raise HTTPException(status_code=404, detail="hero not found")
        return hero


@app.delete("/heroes/{hero_id}")
def delete_hero(hero_id: int) -> dict:
    with Session(engine) as session:
        hero = session.get(Hero, hero_id)
        if hero is None:
            raise HTTPException(status_code=404, detail="hero not found")
        session.delete(hero)
        session.commit()
        return {"deleted": hero_id}

# deployr sample — FastAPI + SQLModel + Postgres

A **deployr-ready** full-stack monorepo. The backend is a faithful
adaptation of the official **SQLModel + FastAPI** tutorial (the
"Hero" CRUD); the frontend is a small Node server that serves a UI
and reverse-proxies `/api/*` to the private backend.

## Layout (matches deployr's auto-detect contract)

```
frontend/   Node server: serves the UI, proxies /api/* -> BACKEND_URL
backend/    FastAPI + SQLModel; reads DATABASE_URL; creates tables on boot
```

deployr auto-detects this as **FRONTEND (node) + BACKEND (python) +
DATABASE (postgres)**, provisions a Postgres, and injects:

- `DATABASE_URL` → backend (normalized to the `postgresql+psycopg://`
  driver scheme; `SQLModel.metadata.create_all` runs on startup with a
  short retry — no migration step needed)
- `BACKEND_URL` → frontend (the proxy target; backend stays private)
- `PORT` → both (the public surface is the frontend only)

Build/run: Paketo's Python buildpack installs `requirements.txt` and
runs the `Procfile` (`uvicorn main:app`); the Node buildpack runs the
frontend's `start` script.

## API (proxied at `/api/*`)

`GET /api/heroes` · `POST /api/heroes` · `GET /api/heroes/{id}` ·
`DELETE /api/heroes/{id}` · `GET /api/health`

Open the deployed URL and click **Run demo** (or "Add a hero") to see
records round-trip through frontend → FastAPI → Postgres.

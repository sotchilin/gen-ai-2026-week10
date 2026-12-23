# Chilin OT Management System

A FastAPI, Supabase/PostgreSQL, and React application for occupational therapy operations. The system replaces spreadsheet-based resident profiles and session transfer lists with relational resident, clinical, dietary, group, session, and enrollment records.

## Features

- Daily dashboard for group participation, pending transfers, and dietary review alerts.
- Resident directory with room/bed, dementia and wheelchair flags, assessment history, and dietary requirements.
- Current-view exports from each workspace as CSV and XLSX, with print-ready PDF output.
- Therapy group and session scheduling.
- Session enrollment, transfer progress, and attendance tracking.
- MoCA/HKBC history for longitudinal review and date-range engagement reporting.
- Monthly OT treatment-record CSV export.
- Local rule-based input safety checks. Clinical information is not sent to OpenRouter or another LLM.

## Setup

### 1. Configure Supabase

For a new database, run [`createTable.sql`](./createTable.sql) in the Supabase SQL Editor. For an existing database with resident or fall records, run the focused [`supabase_migration.sql`](./supabase_migration.sql) migration instead. It retains existing rows and columns, upgrades `name` to `chi_name`, adds `eng_name`, and renames/maps the legacy `falls` table to the current `fall` schema. If both `fall` and `falls` exist, the migration stops without committing changes so the tables can be reviewed first.

Optional sample fall records for development/testing are in [`fall_demo_data.sql`](./fall_demo_data.sql). This script inserts up to three explicitly labeled demo incidents for existing active residents and is safe to rerun. Do not run it against a live care-record database.

Create a root `.env` file using the existing variable format:

```env
SUPABASE_URL="https://your-project.supabase.co"
SUPABASE_KEY="your-supabase-key"
FRONTEND_ORIGINS="http://localhost:5173,http://127.0.0.1:5173"
```

Keep `.env` private and never commit credentials. The backend currently relies on server-side Supabase access; do not expose a service-role key to the browser. This is a local development prototype: do not enter real resident/health information or deploy it until authenticated user accounts, role-based authorization, audit controls, and appropriate Supabase RLS policies are implemented.

### 2. Run the backend

```bash
pip install fastapi uvicorn supabase python-dotenv pydantic
python main.py
```

The API runs at `http://localhost:8000`. Interactive API documentation is available at `http://localhost:8000/docs`.

### 3. Run the frontend

```bash
cd frontend
npm install
npm run dev
```

Open `http://localhost:5173`. Vite proxies `/api` requests to the FastAPI server.

Workspace exports honor the current page view, including selected dates, resident search, and the selected logistics session. CSV and XLSX files download directly; PDF opens a print-ready report where the browser can save or print to PDF.

## API overview

| Method | Route | Purpose |
| --- | --- | --- |
| `GET` | `/health` | Check API and database readiness |
| `GET`, `POST` | `/residents` | List and create residents |
| `GET`, `PATCH` | `/residents/{id}` | View and update a resident |
| `GET` | `/falls` | List fall history with linked resident names |
| `GET`, `POST` | `/residents/{id}/clinical-profiles` | Read or add assessment history |
| `GET`, `POST` | `/residents/{id}/dietary-requirements` | Read or add dietary history |
| `POST` | `/residents/{id}/falls` | Record a resident fall incident |
| `PATCH` | `/falls/{id}` | Edit a recorded fall incident |
| `GET`, `POST` | `/therapy-groups` | List or create therapy groups |
| `GET`, `POST` | `/sessions` | List or schedule sessions |
| `GET`, `POST` | `/sessions/{id}/enrollments` | View or enroll residents |
| `PATCH` | `/enrollments/{id}` | Update transfer and attendance status |
| `GET` | `/dashboard?on_date=YYYY-MM-DD` | Daily dashboard, alerts, and fall summary |
| `GET` | `/analytics/engagement` | Attendance rate for a date range |
| `GET` | `/analytics/residents/{id}/trend` | Up to 20 years of assessment records |
| `GET` | `/reports/monthly.csv?month=YYYY-MM` | Download a monthly CSV treatment record |

Database errors are returned explicitly rather than presented as empty resident or session lists. Apply the schema before using the application.

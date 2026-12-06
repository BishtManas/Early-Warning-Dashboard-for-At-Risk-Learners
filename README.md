# Early-Warning Dashboard for At-Risk Learners

A staff-only web app that helps teachers notice academic trouble early. It scores attendance, missing assignments, and recent tests with rules a teacher can read, then keeps a record of the support that was offered and what changed afterwards.

The score is a screening aid. It is not a diagnosis, a public label, or a prediction that a student will fail.

## What you can do in the demo

The database starts with **72 synthetic students** and **14 weeks** of records. The patterns are different on purpose: consistently strong students, falling attendance, missing work, falling tests, several problems at once, irregular weeks, and students who improve after support.

**Rahul Sharma** (`CS-A-001`) is the worked example:

- Weeks 1–4 stay in the low band.
- Week 5 is the first medium-risk week. That flag comes from the scoring rules, using only data known by week 5.
- Week 6 is the first high-risk week, well before the end of the teaching semester.
- Extra classes are recorded in week 8. By week 14 his screening score is back in the low band.
- The comparison says **observed improvement**. It does not claim the classes caused the change.

Open **Early-Warning Timeline**, press play, and watch that week by week. Future weeks on the strip stay grey until you reach them.

## How the score works

Each student gets a score from 0 to 100. Three parts are added:

| Part | Maximum | What it looks at |
|---|---:|---|
| Attendance | 35 | Average attendance |
| Missed assignments | 25 | Share of assignments not submitted |
| Recent tests | 40 | Average test score |

Default bands:

- Attendance: 85% or above = 0, 75–84% = 10, 60–74% = 22, below 60% = 35
- Missed work: 10% or below = 0, up to 25% = 8, up to 40% = 16, above 40% = 25
- Tests: 75 or above = 0, 60–74 = 12, 45–59 = 25, below 45 = 40

Categories: **0–29 low**, **30–59 medium**, **60–100 high**.

The app uses the **most recent 4 weeks**, not the whole semester. One bad week does not wipe out a good month, and one good week does not hide a slide. Early weeks use fewer weeks when four are not available yet. A week never looks into the future, which is what makes the timeline replay honest.

Missed assignments alone can add at most 25 points, so that problem by itself stays in the low band. The profile still shows that 25, so a teacher can see the missing work before the total crosses into medium. An administrator can change every threshold in Settings. Saving recalculates every stored week.

A small logistic regression is also trained on this synthetic cohort. It estimates whether week 8 would be high, using week-5 indicators. It is labelled as a demo estimate and does not replace the rule score.

## Two panels

**Teacher / staff panel** (`/`): overview with shortcuts, a lesson-by-lesson **Mark attendance** register, **Messages**, **Notes**, students, risk analysis, interventions, the timeline, reports, data, and settings.

**Student panel** (`/student`): the student's own attendance, assignments, test scores, weekly goals, booked support sessions, **Notes** from their teachers, and **Messages** with their teachers.

**Online class**: a teacher schedules a class for one section (or every section) and presses **Start class** when it is time. Students in that section see **Join class** and enter a video room with camera, microphone, screen share, and chat. The teacher presses **End class for everyone** when it is over. The app records who joined, and only staff can see that list. The video itself is handled by Jitsi (`meet.jit.si`), so the meeting needs an internet connection. The room name is random, and the app only gives it to someone who is allowed into that class.

**Notes**: a teacher writes a note (title, subject, text) and can also attach a PDF of up to 10 MB. They choose one class or all classes, and can pin the note to the top. Students in that class see it with a **New** badge until they open it, and can read the PDF in the page or download it. Only the teacher who wrote a note, or an administrator, can edit or delete it. The demo includes sample notes for CS-A, which is Rahul's and Ananya's class, including one PDF handout. It never shows a risk score, band, or staff note. The API enforces this too: every staff endpoint returns 403 for a student account.

You can be signed in as a teacher and a student at the same time. Each browser tab keeps its own login, so open a second tab, sign in as the other person, and chat between them. Closing a tab signs that tab out.

## Privacy

- Sign-in is required. Roles are administrator, teacher, and student.
- Risk labels are only on staff screens. Students see only their own records.
- Important actions are written to an audit log.
- Do not use the score to punish a student. Use it to decide who may need a conversation.

## Run it

You need Python 3.11, Node.js 20 or newer, and Docker.

### 1. Start MySQL

From the project folder:

```bash
docker compose up -d
```

This starts MySQL 8 on **port 3308**, so it does not clash with a MySQL server already using 3306. The app user is `ewd` / `ewd_pass_123` and the database is `early_warning_db`.

It also starts **Adminer** at [http://localhost:8081](http://localhost:8081), a browser page for looking at the tables. See [docs/DATABASE.md](docs/DATABASE.md) for how to sign in, terminal commands, and the ER diagram.

Copy the environment file if you do not already have one:

```bash
cp .env.example .env
```

If you want your own MySQL instead of Docker, create the database and set `DATABASE_URL` in `.env`:

```text
DATABASE_URL=mysql+pymysql://USER:PASSWORD@127.0.0.1:3306/early_warning_db
SECRET_KEY=replace-this-with-a-long-random-string
```

### 2. Backend

```bash
cd backend
python3.11 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
alembic upgrade head
uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```

On Windows, activate the virtual environment with `venv\Scripts\activate`.

The API is at [http://127.0.0.1:8000](http://127.0.0.1:8000) and the interactive docs are at [http://127.0.0.1:8000/docs](http://127.0.0.1:8000/docs).

The first start creates the tables if needed and, when the database is empty, generates the demo cohort.

### 3. Frontend

In a second terminal:

```bash
cd frontend
npm install
npm run dev
```

Open [http://127.0.0.1:5173](http://127.0.0.1:5173).

### Demo accounts

| Panel | Name | Email | Password |
|---|---|---|---|
| Teacher | Rohan Mehta | teacher@ewd.edu | Teacher@123 |
| Teacher | Dr. Meera Iyer | meera@ewd.edu | Teacher@123 |
| Administrator | Ananya Krishnan | admin@ewd.edu | Admin@123 |
| Student | Rahul Sharma | rahul@student.ewd.edu | Student@123 |
| Student | Ananya Joshi | ananya@student.ewd.edu | Student@123 |

The login page has one-click buttons for all five. Rohan already has a short chat with Rahul, and Meera with Ananya.

To reload the demo data from scratch: `cd backend && .venv/bin/python -m app.reset_demo`.

The teacher can work with students, attendance, interventions, imports, reports, and messages. Only the administrator can change scoring thresholds or replace the synthetic semester. Change these passwords before any real deployment, and put a real `SECRET_KEY` in `.env`.

## Checks

From `backend`, with the virtual environment active:

```bash
pytest
```

That checks the scoring boundaries, Rahul’s week-by-week story, the cohort mix, CSV rejection of bad rows, intervention comparisons, report downloads, that students cannot reach staff data, the attendance register, and chat.

## Project layout

- `frontend/` — React, TypeScript, Vite, Tailwind, shadcn-style components, Recharts, Framer Motion
- `backend/app/services/risk_engine.py` — the explainable score
- `backend/app/services/data_generator.py` — the synthetic semester
- `backend/app/api/routes/` — REST endpoints
- `backend/app/services/attendance.py` — the lesson register
- `backend/app/services/chat.py` — teacher and student messages
- `backend/app/services/student_portal.py` — what a student may see about themselves
- `backend/migrations/` — Alembic (applied automatically when the backend starts)
- `docker-compose.yml` — MySQL and Adminer for local use
- `docs/DATABASE.md` — ER diagram and how to browse the data

## Stack

React, TypeScript, Vite, Tailwind CSS, shadcn-style UI, Lucide, Recharts, Framer Motion, React Router, FastAPI, SQLAlchemy, Pydantic, Alembic, MySQL, Pandas, NumPy, and scikit-learn for the optional demo model.

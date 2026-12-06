# Database

The app stores everything in **MySQL 8** (not PostgreSQL). Docker runs it as the container `ewd-mysql` on port **3308**.

| Setting | Value |
|---|---|
| Host | `127.0.0.1` |
| Port | `3308` |
| Database | `early_warning_db` |
| User | `ewd` |
| Password | `ewd_pass_123` |
| Root password | `ewd_root_123` |

## Three ways to look at your data

### 1. In the browser with Adminer (easiest)

```bash
docker compose up -d
```

Open [http://localhost:8081](http://localhost:8081) and sign in with:

- System: **MySQL**
- Server: **db**
- Username: **ewd**
- Password: **ewd_pass_123**
- Database: **early_warning_db**

Click a table name on the left, then **Select data** to see its rows. **SQL command** lets you type a query.

### 2. In the terminal

```bash
docker exec -it ewd-mysql mysql -uewd -pewd_pass_123 early_warning_db
```

Then try:

```sql
SHOW TABLES;
SELECT id, email, role, student_id FROM users;
SELECT * FROM messages ORDER BY created_at DESC LIMIT 10;
SELECT s.full_name, w.week_number, w.attendance_percent
FROM weekly_attendance w JOIN students s ON s.id = w.student_id
WHERE s.full_name = 'Rahul Sharma' ORDER BY w.week_number;
```

Type `exit` to leave.

### 3. With a desktop tool

DBeaver, MySQL Workbench, TablePlus, or the VS Code / Cursor "Database Client" extension all work. Create a **MySQL** connection with host `127.0.0.1`, port `3308`, and the user and password above.

## Resetting the demo data

```bash
cd backend
.venv/bin/python -m app.reset_demo
```

This deletes every row and loads the synthetic semester again, including the demo accounts and chats.

## Entity-relationship diagram

```mermaid
erDiagram
    users {
        int id PK
        string email UK
        string password_hash
        string full_name
        string role "admin | teacher | student"
        int student_id FK "only for student accounts"
    }
    classes {
        int id PK
        string code UK
        string name
        string department
    }
    academic_terms {
        int id PK
        string name
        date start_date
        date end_date
        int total_weeks
        bool is_current
    }
    students {
        int id PK
        string student_code UK
        string full_name
        string email
        int class_id FK
        date enrollment_date
    }
    attendance_sessions {
        int id PK
        int class_id FK
        int term_id FK
        int week_number
        int session_number "1 to 10"
        date session_date
        int period
    }
    attendance_marks {
        int id PK
        int session_id FK
        int student_id FK
        string status "present | late | absent"
        int marked_by FK
    }
    weekly_attendance {
        int id PK
        int student_id FK
        int term_id FK
        int week_number
        float attendance_percent
        int classes_held
        int classes_attended
    }
    assignments {
        int id PK
        int class_id FK
        int term_id FK
        int week_number
        string title
        date due_date
    }
    assignment_submissions {
        int id PK
        int assignment_id FK
        int student_id FK
        bool submitted
        float score
    }
    test_scores {
        int id PK
        int student_id FK
        int term_id FK
        int week_number
        string test_name
        float score
    }
    weekly_risk_scores {
        int id PK
        int student_id FK
        int term_id FK
        int week_number
        int total_score
        string category
        string trend
        json explanation
    }
    risk_factors {
        int id PK
        int weekly_risk_score_id FK
        string factor_type
        int points
        float metric_value
    }
    interventions {
        int id PK
        int student_id FK
        int teacher_id FK
        string intervention_type
        date intervention_date
        string status
        date follow_up_date
    }
    intervention_followups {
        int id PK
        int intervention_id FK
        date followup_date
        string notes
    }
    notifications {
        int id PK
        int user_id FK
        int student_id FK
        string alert_type
        string title
        bool is_read
    }
    messages {
        int id PK
        int sender_id FK
        int recipient_id FK
        string body
        datetime read_at
        datetime created_at
    }
    notes {
        int id PK
        int author_id FK
        int class_id FK "NULL means every class"
        string title
        string subject
        text body
        bool pinned
        string file_name "original PDF name, or empty"
        string stored_name "random file name on disk"
        int file_size
    }
    online_classes {
        int id PK
        int host_id FK
        int class_id FK "NULL means every class"
        string title
        string subject
        text description
        datetime starts_at
        int duration_minutes
        string status "scheduled, live, ended, cancelled"
        string room_name UK "secret meeting name"
        datetime started_at
        datetime ended_at
    }
    online_class_joins {
        int id PK
        int online_class_id FK
        int user_id FK
        datetime joined_at
    }
    note_reads {
        int id PK
        int note_id FK
        int user_id FK
        datetime read_at
    }
    audit_logs {
        int id PK
        int user_id FK
        string action
        string entity_type
        string details
    }
    app_settings {
        int id PK
        string key UK
        json value
    }

    classes ||--o{ students : "has"
    students ||--o| users : "may have a login"
    classes ||--o{ attendance_sessions : "has lessons"
    academic_terms ||--o{ attendance_sessions : "in"
    attendance_sessions ||--o{ attendance_marks : "records"
    students ||--o{ attendance_marks : "is marked"
    users ||--o{ attendance_marks : "marked by"
    students ||--o{ weekly_attendance : "summarised as"
    classes ||--o{ assignments : "sets"
    assignments ||--o{ assignment_submissions : "receives"
    students ||--o{ assignment_submissions : "submits"
    students ||--o{ test_scores : "sits"
    students ||--o{ weekly_risk_scores : "scored weekly"
    weekly_risk_scores ||--o{ risk_factors : "explained by"
    students ||--o{ interventions : "receives support"
    users ||--o{ interventions : "records"
    interventions ||--o{ intervention_followups : "followed up"
    users ||--o{ notifications : "receives"
    students ||--o{ notifications : "about"
    users ||--o{ messages : "sends"
    users ||--o{ messages : "receives"
    users ||--o{ online_classes : "hosts"
    classes ||--o{ online_classes : "meets in"
    online_classes ||--o{ online_class_joins : "attended by"
    users ||--o{ online_class_joins : "joins"
    users ||--o{ notes : "writes"
    classes ||--o{ notes : "shared with"
    notes ||--o{ note_reads : "opened"
    users ||--o{ note_reads : "has read"
    users ||--o{ audit_logs : "performs"
```

### How the pieces fit

- A **student** is a learner record. A **user** is a login. Only some students have a login, and the link lives in `users.student_id`.
- The teacher marks each lesson in **attendance_marks**. The app adds those marks up into **weekly_attendance** (late counts as attended), and the risk engine reads the weekly numbers.
- **weekly_risk_scores** and **risk_factors** are calculated, never typed in. Changing attendance, assignments, tests, or settings rebuilds them.
- **messages** always connect one student user with one staff user.
- **online_classes** are live lessons. `room_name` is a random meeting name and is not shown in the class list. A row in **online_class_joins** means that person entered the room. Students only see classes for their own section.
- **notes** are written by staff for one class (or every class when `class_id` is empty). A row in **note_reads** means that student has opened the note, which is how the New badge works. If the note has a PDF, `file_name` is what the teacher uploaded and `stored_name` is the random name of the file on disk. The PDF is not stored inside MySQL.

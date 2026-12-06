from fastapi.testclient import TestClient

from app.main import app
from tests.test_api import _auth


def test_teacher_shares_note_and_student_reads_it():
    with TestClient(app) as client:
        teacher = _auth(client)
        rahul = _auth(client, "rahul@student.ewd.edu", "Student@123")

        seeded = client.get("/api/notes", headers=rahul).json()
        assert seeded["items"], "demo notes should be visible to the CS-A student"
        assert all(item["class_name"] in ("All classes", "Computer Science · Section A") for item in seeded["items"])
        assert seeded["items"][0]["pinned"] is True
        assert all(item["can_edit"] is False for item in seeded["items"])

        classes = client.get("/api/classes", headers=teacher).json()
        cs_a = next(item for item in classes if item["code"] == "CS-A")
        me_a = next(item for item in classes if item["code"] == "ME-A")

        created = client.post(
            "/api/notes",
            data={"title": "Graphs intro", "subject": "Data Structures", "body": "BFS uses a queue.", "class_id": str(cs_a["id"])},
            headers=teacher,
        )
        assert created.status_code == 201, created.text
        note = created.json()
        assert note["has_file"] is False
        hidden = client.post(
            "/api/notes",
            data={"title": "Gears", "subject": "Mechanics", "body": "Ratios.", "class_id": str(me_a["id"])},
            headers=teacher,
        ).json()

        before = client.get("/api/notes/unread", headers=rahul).json()["count"]
        visible = {item["id"]: item for item in client.get("/api/notes", headers=rahul).json()["items"]}
        assert visible[note["id"]]["is_new"] is True
        assert hidden["id"] not in visible

        assert client.post(f"/api/notes/{note['id']}/read", headers=rahul).status_code == 200
        assert client.get("/api/notes/unread", headers=rahul).json()["count"] == before - 1
        assert client.post(f"/api/notes/{hidden['id']}/read", headers=rahul).status_code == 404

        assert client.post("/api/notes", data={"title": "x", "subject": "y", "body": "z"}, headers=rahul).status_code == 403
        assert client.delete(f"/api/notes/{note['id']}", headers=rahul).status_code == 403

        meera = _auth(client, "meera@ewd.edu", "Teacher@123")
        assert client.delete(f"/api/notes/{note['id']}", headers=meera).status_code == 403
        assert client.post("/api/notes", data={"title": " ", "subject": "y", "body": "z"}, headers=teacher).status_code == 422
        assert client.post("/api/notes", data={"title": "No content", "subject": "y", "body": "  "}, headers=teacher).status_code == 422

        edited = client.put(
            f"/api/notes/{note['id']}",
            data={"title": "Graphs intro", "subject": "Data Structures", "body": "BFS uses a queue. DFS uses a stack.", "pinned": "true"},
            headers=teacher,
        )
        assert edited.status_code == 200 and edited.json()["class_name"] == "All classes"
        assert client.delete(f"/api/notes/{note['id']}", headers=teacher).status_code == 204


def test_teacher_uploads_a_pdf_and_only_that_class_can_open_it():
    from app.database.session import SessionLocal
    from app.models import Note
    from app.services.notes import UPLOAD_DIR

    pdf = b"%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n"
    with TestClient(app) as client:
        teacher = _auth(client)
        rahul = _auth(client, "rahul@student.ewd.edu", "Student@123")
        classes = client.get("/api/classes", headers=teacher).json()
        cs_a = next(item for item in classes if item["code"] == "CS-A")
        me_a = next(item for item in classes if item["code"] == "ME-A")

        created = client.post(
            "/api/notes",
            data={"title": "Printed trees handout", "subject": "Data Structures", "body": "Print this.", "class_id": str(cs_a["id"])},
            files={"file": ("../Unit 4 (trees).pdf", pdf, "application/pdf")},
            headers=teacher,
        )
        assert created.status_code == 201, created.text
        note = created.json()
        assert note["has_file"] is True
        assert note["file_name"] == "Unit 4 (trees).pdf"
        assert note["file_size"] == len(pdf)

        opened = client.get(f"/api/notes/{note['id']}/file", headers=rahul)
        assert opened.status_code == 200
        assert opened.content == pdf
        assert opened.headers["content-type"].startswith("application/pdf")
        assert "inline" in opened.headers["content-disposition"]

        hidden = client.post(
            "/api/notes",
            data={"title": "Gears drawing", "subject": "Mechanics", "body": "", "class_id": str(me_a["id"])},
            files={"file": ("gears.pdf", pdf, "application/pdf")},
            headers=teacher,
        )
        assert hidden.status_code == 201, hidden.text
        assert client.get(f"/api/notes/{hidden.json()['id']}/file", headers=rahul).status_code == 404

        rejected = client.post(
            "/api/notes",
            data={"title": "Not a pdf", "subject": "Data Structures", "body": "see file"},
            files={"file": ("notes.txt", b"hello", "text/plain")},
            headers=teacher,
        )
        assert rejected.status_code == 422

        too_big = b"%PDF" + b"0" * (10 * 1024 * 1024)
        oversized = client.post(
            "/api/notes",
            data={"title": "Too big", "subject": "Data Structures", "body": "see file"},
            files={"file": ("big.pdf", too_big, "application/pdf")},
            headers=teacher,
        )
        assert oversized.status_code == 422

        db = SessionLocal()
        try:
            stored = db.get(Note, note["id"]).stored_name
        finally:
            db.close()
        assert (UPLOAD_DIR / stored).is_file()
        assert client.delete(f"/api/notes/{note['id']}", headers=teacher).status_code == 204
        assert not (UPLOAD_DIR / stored).exists()
        assert client.delete(f"/api/notes/{hidden.json()['id']}", headers=teacher).status_code == 204

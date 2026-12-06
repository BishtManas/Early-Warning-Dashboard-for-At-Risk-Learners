from fastapi.testclient import TestClient

from app.main import app
from tests.test_api import _auth


def _walk_keys(value, found: set[str]) -> set[str]:
    if isinstance(value, dict):
        for key, item in value.items():
            found.add(key)
            _walk_keys(item, found)
    elif isinstance(value, list):
        for item in value:
            _walk_keys(item, found)
    return found


def test_student_cannot_reach_staff_data():
    with TestClient(app) as client:
        student = _auth(client, "rahul@student.ewd.edu", "Student@123")
        for path in ("/api/dashboard/summary", "/api/students", "/api/risk/analysis", "/api/meta", "/api/notifications"):
            assert client.get(path, headers=student).status_code == 403, path

        overview = client.get("/api/me/overview", headers=student)
        assert overview.status_code == 200, overview.text
        body = overview.json()
        assert body["student"]["full_name"] == "Rahul Sharma"
        keys = _walk_keys(body, set())
        assert not keys & {"risk_score", "total_score", "category", "trend", "score", "description"}
        assert len(body["series"]) == 14

        week = client.get("/api/me/attendance", params={"week": 6}, headers=student).json()
        assert len(week["sessions"]) == 10
        assert all(item["status"] in ("present", "late", "absent") for item in week["sessions"])

        teacher = _auth(client)
        assert client.get("/api/me/overview", headers=teacher).status_code == 403


def test_register_updates_weekly_attendance():
    with TestClient(app) as client:
        teacher = _auth(client)
        rahul = client.get("/api/students", params={"search": "Rahul Sharma"}, headers=teacher).json()["items"][0]
        register = client.get(
            "/api/attendance/register",
            params={"class_id": rahul["class_id"], "week": 14, "session_number": 1},
            headers=teacher,
        ).json()
        assert len(register["sessions"]) == 10
        before = next(row for row in register["students"] if row["id"] == rahul["id"])
        flipped = "absent" if before["status"] in ("present", "late") else "present"
        saved = client.put(
            "/api/attendance/register",
            json={
                "class_id": rahul["class_id"],
                "week": 14,
                "session_number": 1,
                "marks": [{"student_id": rahul["id"], "status": flipped}],
            },
            headers=teacher,
        )
        assert saved.status_code == 200, saved.text
        assert saved.json()["changed"] == 1
        after = client.get(
            "/api/attendance/register",
            params={"class_id": rahul["class_id"], "week": 14, "session_number": 1},
            headers=teacher,
        ).json()
        row = next(row for row in after["students"] if row["id"] == rahul["id"])
        assert row["status"] == flipped
        assert abs(row["week_attendance"] - before["week_attendance"]) == 10

        bad = client.put(
            "/api/attendance/register",
            json={"class_id": rahul["class_id"], "week": 14, "session_number": 1, "marks": [{"student_id": rahul["id"], "status": "asleep"}]},
            headers=teacher,
        )
        assert bad.status_code == 422


def test_chat_between_teacher_and_student():
    with TestClient(app) as client:
        teacher = _auth(client)
        student = _auth(client, "ananya@student.ewd.edu", "Student@123")
        other_student = _auth(client, "rahul@student.ewd.edu", "Student@123")

        contacts = client.get("/api/chat/contacts", headers=teacher).json()
        ananya = next(item for item in contacts if item["full_name"] == "Ananya Joshi")
        sent = client.post(f"/api/chat/messages/{ananya['id']}", json={"body": "  See you at 10?  "}, headers=teacher)
        assert sent.status_code == 201, sent.text
        assert sent.json()["body"] == "See you at 10?"

        assert client.get("/api/chat/unread", headers=student).json()["count"] >= 1
        teachers = client.get("/api/chat/contacts", headers=student).json()
        rohan = next(item for item in teachers if item["full_name"] == "Rohan Mehta")
        thread = client.get(f"/api/chat/messages/{rohan['id']}", headers=student).json()
        assert thread[-1]["body"] == "See you at 10?"
        assert client.get("/api/chat/unread", headers=student).json()["count"] == 0

        reply = client.post(f"/api/chat/messages/{rohan['id']}", json={"body": "Yes, thank you!"}, headers=student)
        newer = client.get(
            f"/api/chat/messages/{ananya['id']}", params={"after": sent.json()["id"]}, headers=teacher
        ).json()
        assert [item["id"] for item in newer] == [reply.json()["id"]]

        assert client.post(f"/api/chat/messages/{ananya['id']}", json={"body": "hi"}, headers=other_student).status_code == 403
        assert client.post(f"/api/chat/messages/{ananya['id']}", json={"body": "   "}, headers=teacher).status_code == 422

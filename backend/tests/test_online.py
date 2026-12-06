from datetime import timedelta

from fastapi.testclient import TestClient

from app.main import app
from app.models.entities import utcnow
from tests.test_api import _auth


def _soon() -> str:
    return (utcnow() + timedelta(hours=2)).isoformat() + "Z"


def test_only_the_right_class_can_join_a_live_room():
    with TestClient(app) as client:
        teacher = _auth(client)
        rahul = _auth(client, "rahul@student.ewd.edu", "Student@123")
        classes = client.get("/api/classes", headers=teacher).json()
        cs_a = next(item for item in classes if item["code"] == "CS-A")
        me_a = next(item for item in classes if item["code"] == "ME-A")

        created = client.post(
            "/api/online-classes",
            json={
                "title": "Graphs live",
                "subject": "Data Structures",
                "description": "BFS and DFS.",
                "class_id": cs_a["id"],
                "starts_at": _soon(),
                "duration_minutes": 45,
            },
            headers=teacher,
        )
        assert created.status_code == 201, created.text
        session = created.json()
        assert session["status"] == "scheduled"
        assert "room" not in session

        hidden = client.post(
            "/api/online-classes",
            json={
                "title": "Gears live",
                "subject": "Mechanics",
                "class_id": me_a["id"],
                "starts_at": _soon(),
                "duration_minutes": 30,
            },
            headers=teacher,
        ).json()

        visible = {item["id"]: item for item in client.get("/api/online-classes", headers=rahul).json()["items"]}
        assert session["id"] in visible
        assert hidden["id"] not in visible
        assert "room" not in visible[session["id"]]

        assert client.post("/api/online-classes", json={"title": "x", "subject": "y", "starts_at": _soon()}, headers=rahul).status_code == 403
        assert client.post(f"/api/online-classes/{session['id']}/start", headers=rahul).status_code == 403
        assert client.post(f"/api/online-classes/{session['id']}/join", headers=rahul).status_code == 422

        started = client.post(f"/api/online-classes/{session['id']}/start", headers=teacher)
        assert started.status_code == 200 and started.json()["status"] == "live"
        assert client.get("/api/online-classes/live-count", headers=rahul).json()["count"] >= 1

        joined = client.post(f"/api/online-classes/{session['id']}/join", headers=rahul)
        assert joined.status_code == 200, joined.text
        ticket = joined.json()
        assert ticket["room"] and ticket["display_name"] == "Rahul Sharma"
        assert ticket["session"]["you_joined"] is True
        again = client.post(f"/api/online-classes/{session['id']}/join", headers=rahul).json()
        assert again["room"] == ticket["room"]

        detail = client.get(f"/api/online-classes/{session['id']}", headers=teacher).json()
        assert any(person["full_name"] == "Rahul Sharma" for person in detail["attendees"])
        student_view = client.get(f"/api/online-classes/{session['id']}", headers=rahul).json()
        assert student_view["attendees"] == []
        assert client.post(f"/api/online-classes/{hidden['id']}/join", headers=rahul).status_code == 404

        meera = _auth(client, "meera@ewd.edu", "Teacher@123")
        assert client.post(f"/api/online-classes/{session['id']}/end", headers=meera).status_code == 403
        assert client.post(f"/api/online-classes/{session['id']}/end", headers=teacher).json()["status"] == "ended"
        assert client.post(f"/api/online-classes/{session['id']}/join", headers=rahul).status_code == 422

        assert client.post("/api/online-classes", json={"title": " ", "subject": "y", "starts_at": _soon()}, headers=teacher).status_code == 422
        assert client.post(f"/api/online-classes/{hidden['id']}/cancel", headers=teacher).status_code == 204
        assert hidden["id"] not in {item["id"] for item in client.get("/api/online-classes", headers=teacher).json()["items"]}

        from app.database.session import SessionLocal
        from app.models import OnlineClass

        db = SessionLocal()
        try:
            for item_id in (session["id"], hidden["id"]):
                row = db.get(OnlineClass, item_id)
                if row is not None:
                    db.delete(row)
            db.commit()
        finally:
            db.close()

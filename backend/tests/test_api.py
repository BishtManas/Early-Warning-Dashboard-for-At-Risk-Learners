from fastapi.testclient import TestClient

from app.main import app


def _auth(client: TestClient, email: str = "teacher@ewd.edu", password: str = "Teacher@123") -> dict:
    response = client.post("/api/auth/login", json={"email": email, "password": password})
    assert response.status_code == 200, response.text
    token = response.json()["access_token"]
    return {"Authorization": f"Bearer {token}"}


def test_full_demo_flow():
    with TestClient(app) as client:
        headers = _auth(client)
        summary = client.get("/api/dashboard/summary", headers=headers)
        assert summary.status_code == 200, summary.text
        body = summary.json()
        total = next(item["value"] for item in body["kpis"] if item["key"] == "total")
        assert total >= 60
        counts = {item["category"]: item["count"] for item in body["distribution"]}
        assert counts["low"] >= 15
        assert counts["medium"] >= 8
        assert counts["high"] >= 5
        assert abs(sum(item["percent"] for item in body["distribution"]) - 100) < 1.5

        trends = client.get("/api/dashboard/trends", headers=headers).json()
        assert len(trends["performance_trend"]) == 14
        assert len(trends["attendance_trend"]) == 14
        assert trends["risk_movement"]

        found = client.get("/api/students", params={"search": "Rahul Sharma"}, headers=headers)
        assert found.status_code == 200
        rahul = found.json()["items"][0]
        assert rahul["student_code"] == "CS-A-001"
        profile = client.get(f"/api/students/{rahul['id']}", headers=headers).json()
        categories = [row["category"] for row in profile["history"]]
        assert categories[4] == "medium"
        assert categories[5] == "high"
        assert categories[-1] == "low"
        assert profile["student"]["reasons"]
        assert "screening" in profile["student"]["disclaimer"].lower()

        replay = client.get("/api/replay", params={"week": 5}, headers=headers).json()
        assert "week 5" in replay["spotlight"]["explanation"].lower()
        assert replay["spotlight"]["first_flag_week"] == 5
        assert replay["spotlight"]["first_high_week"] == 6
        early = client.get("/api/replay", params={"week": 4}, headers=headers).json()
        assert early["spotlight"]["student"]["category"] == "low"

        analysis = client.get("/api/risk/analysis", params={"sort": "highest_risk"}, headers=headers).json()
        scores = [item["score"] for item in analysis["students"]]
        assert scores == sorted(scores, reverse=True)

        interventions = client.get("/api/interventions", headers=headers).json()["items"]
        rahul_help = next(item for item in interventions if item["student_name"] == "Rahul Sharma")
        assert rahul_help["evaluation"]["evaluable"] is True
        assert rahul_help["evaluation"]["deltas"]["risk_score"] < 0
        assert "not prove" in rahul_help["evaluation"]["caveat"].lower()
        sneha = next(item for item in interventions if item["student_name"] == "Sneha Patil")
        assert sneha["evaluation"]["evaluable"] is False
        assert "not enough data" in sneha["evaluation"]["message"].lower()

        created = client.post(
            "/api/interventions",
            headers=headers,
            json={
                "student_id": rahul["id"],
                "intervention_type": "mentor_conversation",
                "intervention_date": "2026-11-02",
                "description": "A late check-in after the recorded recovery.",
                "mentor_name": "Rohan Mehta",
                "expected_improvement": "Keep the recent gains through finals.",
                "follow_up_date": "2026-12-20",
                "status": "planned",
            },
        )
        assert created.status_code == 200, created.text
        assert created.json()["evaluation"]["evaluable"] is False

        upload = client.post(
            "/api/data/import",
            headers=headers,
            files={
                "file": (
                    "students.csv",
                    "student_code,full_name,email,class_code,enrollment_date,week,attendance_percent,assignments_assigned,assignments_submitted,test_score\n"
                    "SAMPLE-001,Sample Student,sample.student@school.edu,CS-A,2026-08-03,1,93,2,2,84\n"
                    "SAMPLE-001,Sample Student,sample.student@school.edu,CS-A,2026-08-03,1,90,2,2,80\n"
                    "SAMPLE-001,Sample Student,sample.student@school.edu,CS-A,2026-08-03,2,150,2,2,80\n",
                    "text/csv",
                )
            },
        )
        assert upload.status_code == 200, upload.text
        imported = upload.json()
        assert imported["imported_rows"] == 1
        assert len(imported["errors"]) == 2

        report = client.get("/api/reports/high-risk", headers=headers)
        assert report.status_code == 200
        assert report.json()["rows"]
        csv_file = client.get("/api/reports/attendance", params={"export": "csv"}, headers=headers)
        assert csv_file.status_code == 200
        assert "Student" in csv_file.text
        pdf = client.get("/api/reports/class-risk", params={"export": "pdf"}, headers=headers)
        assert pdf.status_code == 200
        assert pdf.content.startswith(b"%PDF")

        notes = client.get("/api/notifications", headers=headers).json()
        assert notes["unread_count"] > 0
        assert notes["items"]

        forbidden = client.put(
            "/api/settings",
            headers=headers,
            json=client.get("/api/settings", headers=headers).json()["settings"],
        )
        assert forbidden.status_code == 403

        week_two = client.put(
            f"/api/students/{rahul['id']}/weeks/14",
            headers=headers,
            json={"week": 14, "attendance_percent": 40, "assignments_submitted": 0, "test_score": 30},
        )
        assert week_two.status_code == 200, week_two.text
        assert week_two.json()["student"]["category"] in {"medium", "high"}

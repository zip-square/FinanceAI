"""Operations intelligence tests: 24h turnaround, time boxing, hygiene, and worker privacy."""

from __future__ import annotations

from fastapi.testclient import TestClient


def test_turnaround_24h_calculations_and_sla_breaches(
    client: TestClient, admin_headers: dict[str, str]
) -> None:
    create_resp = client.post(
        "/api/v1/operations/turnaround",
        headers=admin_headers,
        json=[
            {
                "order_id": "ORD-FAST-1",
                "department": "Cutting",
                "order_created_at": "2026-10-20T08:00:00Z",
                "processing_started_at": "2026-10-20T08:00:00Z",
                "expected_completion_at": "2026-10-21T06:00:00Z",
                "actual_completion_at": "2026-10-21T02:00:00Z",
                "status": "completed",
                "sla_hours": 24.0,
            },
            {
                "order_id": "ORD-SLOW-2",
                "department": "Stitching",
                "order_created_at": "2026-10-20T08:00:00Z",
                "processing_started_at": "2026-10-20T08:00:00Z",
                "expected_completion_at": "2026-10-21T08:00:00Z",
                "actual_completion_at": "2026-10-21T14:00:00Z",
                "status": "delayed",
                "sla_hours": 24.0,
            },
        ],
    )
    assert create_resp.status_code == 201
    assert create_resp.json()["data"]["inserted_count"] == 2

    ta_resp = client.get("/api/v1/operations/turnaround", headers=admin_headers)
    assert ta_resp.status_code == 200
    ta = ta_resp.json()["data"]
    assert ta["total_orders"] == 2
    assert ta["within_24h_count"] == 1
    assert ta["delayed_orders_count"] == 1
    assert ta["sla_compliance_rate_pct"] == 50.0
    assert ta["average_turnaround_hours"] == 24.0
    assert ta["average_delay_hours"] == 6.0
    assert ta["delayed_orders"][0]["order_id"] == "ORD-SLOW-2"


def test_operations_overview_time_box_hygiene_and_worker_privacy(
    client: TestClient,
    admin_headers: dict[str, str],
    worker_headers: dict[str, str],
) -> None:
    # Add time-boxed task
    tb_resp = client.post(
        "/api/v1/operations/time-box",
        headers=admin_headers,
        json={
            "task_name": "Line B Machine Calibration",
            "assigned_team": "Maintenance",
            "start_time": "2026-10-21T08:00:00Z",
            "deadline": "2026-10-21T10:00:00Z",
            "estimated_duration_minutes": 120,
            "actual_duration_minutes": 150,
            "completion_status": "delayed",
        },
    )
    assert tb_resp.status_code == 201

    # Add hygiene inspection
    hyg_resp = client.post(
        "/api/v1/operations/hygiene",
        headers=admin_headers,
        json={
            "inspection_date": "2026-10-21",
            "factory_area": "Dyeing Floor",
            "cleanliness_status": "warning",
            "hygiene_score": 72.0,
            "hygiene_checklist": {"floor_dry": True, "ventilation_clear": False},
            "inspection_result": "Ventilation filter needs replacement",
            "corrective_action": "Replace exhaust filter within 24h",
            "responsible_team": "Facility Hygiene",
        },
    )
    assert hyg_resp.status_code == 201

    # Worker submits anonymous feedback with comment
    fb_resp = client.post(
        "/api/v1/operations/worker-feedback",
        headers=worker_headers,
        json={
            "feedback_date": "2026-10-21",
            "department": "Stitching",
            "satisfaction_score": 2.5,
            "feedback_category": "ergonomics",
            "comments": "Chairs on line 4 need cushions.",
            "is_anonymous": True,
        },
    )
    assert fb_resp.status_code == 201
    # Receipt redacts raw comment
    assert fb_resp.json()["data"]["comments"] is None

    # Operations overview aggregates metrics and hides raw individual feedback comments
    ops_resp = client.get("/api/v1/operations", headers=admin_headers)
    assert ops_resp.status_code == 200
    ops = ops_resp.json()["data"]
    assert ops["time_box_summary"]["delayed_tasks"] == 1
    assert ops["hygiene_summary"]["warning_count"] == 1
    assert ops["worker_satisfaction_summary"]["department_averages"]["Stitching"] == 2.5
    assert "Chairs on line 4" not in str(ops)
    assert any("Stitching" in b for b in ops["bottlenecks"])

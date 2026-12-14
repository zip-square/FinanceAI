# Garment Connect – Frontend Integration Guide

This document defines the REST API contract between the React frontend and the Garment Connect FastAPI backend.

## Base URL & Authentication

- **Configurable Base URL:** Set `VITE_API_BASE_URL` (e.g., `http://localhost:8000` for root `/health`, and `http://localhost:8000/api/v1` for all `/api/v1/*` endpoints).
- **Authentication:** Every endpoint under `/api/v1/*` requires a verified Supabase Auth user access token:
  - `Authorization: Bearer <supabase_access_token>`
- **Organisation Selection:** Include `X-Company-ID: <company_uuid>` when a user belongs to multiple companies (optional if the user has a single active organisation membership).
- **Important:** Do NOT configure or pass `GEMINI_API_KEY` or `SUPABASE_SERVICE_ROLE_KEY` in frontend code.

---

## Standard Error Format

All errors return JSON with `detail` (matching standard Axios error interceptors) and machine-readable `error_code`:

```json
{
  "success": false,
  "detail": "Insufficient permissions for this resource.",
  "error_code": "FORBIDDEN",
  "request_id": "c7a6a8d0-..."
}
```

Common status codes: `401` (invalid/expired JWT), `403` (missing org access or role permission), `409` (duplicate file/record), `422` (validation error), `429` (rate limit), `502`/`503` (upstream AI/DB issue).

---

## 1. Health Check

- **Method:** `GET`
- **URL:** `/health`
- **Authentication:** Public (no token required)
- **Headers:** None required
- **Request Body:** None
- **Response Structure:** `{ status, service, version, environment, timestamp, database: { status, configured, detail }, ai: { status, configured, detail } }`
- **Possible Errors:** `500`
- **Example Request:**
  ```http
  GET /health HTTP/1.1
  ```
- **Example Response (`200 OK`):**
  ```json
  {
    "status": "healthy",
    "service": "Garment Connect Intelligence API",
    "version": "1.0.0",
    "environment": "development",
    "timestamp": "2026-12-14T07:00:00Z",
    "database": { "status": "connected", "configured": true, "detail": "Connected to Supabase PostgreSQL." },
    "ai": { "status": "configured", "configured": true, "detail": "Model configured: gemini-2.5-flash" }
  }
  ```

---

## 2. Dashboard Metrics

- **Method:** `GET`
- **URL:** `/api/v1/dashboard`
- **Authentication:** Required (`owner`, `admin`, `manager`, `analyst`, `viewer`)
- **Headers:** `Authorization: Bearer <token>`, optional `X-Company-ID: <uuid>`
- **Request Body:** None
- **Response Structure:** `{ success, data: { company_id, company_name, financial_overview, cross_border_overview, operations_overview, recent_alerts, recent_reports_count, generated_at } }`
- **Possible Errors:** `401`, `403`
- **Example Request:**
  ```http
  GET /api/v1/dashboard HTTP/1.1
  Authorization: Bearer <token>
  X-Company-ID: 11111111-1111-1111-1111-111111111111
  ```
- **Example Response (`200 OK`):**
  ```json
  {
    "success": true,
    "data": {
      "company_id": "11111111-1111-1111-1111-111111111111",
      "company_name": "LoomCraft Textiles Pvt Ltd",
      "financial_overview": { "total_incoming": 162000.0, "total_outgoing": 267888.0, "net_cash_flow": -105888.0, "transaction_count": 12, "delayed_transactions_count": 4, "weekly_count": 3 },
      "cross_border_overview": { "total_movements": 9, "total_volume": 204950.0, "top_destination": "Vietnam" },
      "operations_overview": { "total_orders": 5, "sla_compliance_rate_pct": 60.0, "delayed_orders_count": 2, "hygiene_compliance_rate_pct": 80.0, "worker_satisfaction_avg": 3.78 },
      "recent_alerts": ["[HIGH] Negative Net Cash Flow: Total outgoing exceeded total incoming."],
      "recent_reports_count": 1,
      "generated_at": "2026-12-14T07:00:00Z"
    }
  }
  ```

---

## 3. Upload Financial / Cross-Border / Operations Dataset

- **Method:** `POST`
- **URL:** `/api/v1/financial/upload`
- **Authentication:** Required (`owner`, `admin`, `manager`, `analyst`)
- **Headers:** `Authorization: Bearer <token>`, `Content-Type: multipart/form-data`, optional `X-Company-ID`
- **Request Body (`multipart/form-data`):**
  - `file`: `.csv` or `.xlsx` file (max 10 MB)
  - `dataset_type`: `"financial_transactions"` | `"cross_border_movements"` | `"operations_data"`
  - `is_sample_data`: `boolean` (default `false`)
- **Response Structure:** `{ success, data: { dataset_id, dataset_type, filename, quality_report, financial_metrics, cross_border_summary, uploaded_at }, message }`
- **Possible Errors:** `401`, `403`, `409` (duplicate file SHA-256), `422` (unsupported extension, empty file, missing required columns)
- **Example Request:**
  ```bash
  curl -X POST http://localhost:8000/api/v1/financial/upload \
    -H "Authorization: Bearer <token>" \
    -F "dataset_type=financial_transactions" \
    -F "file=@financial_transactions.csv"
  ```
- **Example Response (`200 OK`):**
  ```json
  {
    "success": true,
    "message": "Dataset processed successfully.",
    "data": {
      "dataset_id": "a9d4f7b2-...",
      "dataset_type": "financial_transactions",
      "filename": "financial_transactions.csv",
      "quality_report": {
        "total_rows_read": 12,
        "valid_rows_count": 12,
        "invalid_rows_count": 0,
        "duplicate_rows_in_file": 0,
        "duplicate_rows_in_db": 0,
        "missing_value_counts": {},
        "invalid_rows": []
      }
    }
  }
  ```

---

## 4. Weekly Financial Summary

- **Method:** `GET`
- **URL:** `/api/v1/financial/weekly?start_date=YYYY-MM-DD&end_date=YYYY-MM-DD&page=1&page_size=20`
- **Authentication:** Required (`owner`, `admin`, `manager`, `analyst`, `viewer`)
- **Headers:** `Authorization: Bearer <token>`, optional `X-Company-ID`
- **Request Body:** None (Query params: `start_date`, `end_date`, `page`, `page_size`)
- **Response Structure:** `{ success, data: { company_id, weeks: [...], overall_metrics: {...}, pagination: {...} } }`
- **Possible Errors:** `401`, `403`, `422`
- **Example Request:** `GET /api/v1/financial/weekly?page=1&page_size=10`
- **Example Response (`200 OK`):**
  ```json
  {
    "success": true,
    "data": {
      "company_id": "11111111-1111-1111-1111-111111111111",
      "weeks": [
        { "week_start": "2026-10-05", "week_end": "2026-10-11", "week_label": "2026-W41", "total_incoming": 48500.0, "total_outgoing": 30588.0, "net_cash_flow": 17912.0, "transaction_count": 4, "delayed_count": 1, "delayed_amount": 9800.0 }
      ],
      "overall_metrics": { "total_incoming": 162000.0, "total_outgoing": 267888.0, "net_cash_flow": -105888.0 },
      "pagination": { "page": 1, "page_size": 10, "total_items": 3, "total_pages": 1 }
    }
  }
  ```

---

## 5. Financial AI Analysis

- **Method:** `POST`
- **URL:** `/api/v1/financial/analyze`
- **Authentication:** Required (`owner`, `admin`, `manager`, `analyst`)
- **Headers:** `Authorization: Bearer <token>`, `Content-Type: application/json`
- **Request Body:** `{ question, start_date?, end_date?, include_cross_border?, save_report? }`
- **Response Structure:** `{ success, data: { company_id, calculated_metrics, cross_border_summary, ai_interpretation: { executive_summary, supporting_metrics, identified_patterns, potential_risks, recommended_actions, missing_information, confidence }, report_id, analyzed_at } }`
- **Possible Errors:** `401`, `403`, `429`, `502`, `503`
- **Example Request:**
  ```json
  {
    "question": "Identify supplier payment delays and cash-flow risks.",
    "include_cross_border": true,
    "save_report": true
  }
  ```
- **Example Response (`200 OK`):**
  ```json
  {
    "success": true,
    "data": {
      "company_id": "11111111-1111-1111-1111-111111111111",
      "ai_interpretation": {
        "executive_summary": "Outgoing payments exceeded incoming invoices due to a 167,500 USD machinery outlay; Coimbatore Yarn Co shows recurring settlement delays.",
        "supporting_metrics": ["Delayed transactions: 4", "Total incoming: 162000.0"],
        "identified_patterns": ["100% delay rate on Coimbatore Yarn Co payments"],
        "potential_risks": ["Yarn supply disruption"],
        "recommended_actions": ["Review AP scheduling for yarn suppliers"],
        "missing_information": ["Contractual payment terms"],
        "confidence": "medium"
      },
      "report_id": "f4c9..."
    }
  }
  ```

---

## 6. Cross-Border Movements

- **Method:** `GET`
- **URL:** `/api/v1/financial/cross-border?start_date=YYYY-MM-DD&end_date=YYYY-MM-DD`
- **Authentication:** Required (`owner`, `admin`, `manager`, `analyst`, `viewer`)
- **Headers:** `Authorization: Bearer <token>`
- **Request Body:** None
- **Response Structure:** `{ success, data: { company_id, total_movements, total_volume, base_currency_volume, top_destination_countries, weekly_international_changes, unusual_variations, exchange_rate_differences, insights, missing_information } }`
- **Possible Errors:** `401`, `403`
- **Example Request:** `GET /api/v1/financial/cross-border`
- **Example Response (`200 OK`):**
  ```json
  {
    "success": true,
    "data": {
      "company_id": "11111111-1111-1111-1111-111111111111",
      "total_movements": 9,
      "total_volume": 204950.0,
      "top_destination_countries": [{ "country": "Vietnam", "total_amount": 120850.0, "transaction_count": 3, "share_pct": 58.62 }],
      "insights": ["Top destination country: Vietnam (58.62% of volume across 3 transfers)."]
    }
  }
  ```

---

## 7. General Gemini AI Analysis

- **Method:** `POST`
- **URL:** `/api/v1/ai/analyze`
- **Authentication:** Required (`owner`, `admin`, `manager`, `analyst`)
- **Headers:** `Authorization: Bearer <token>`, `Content-Type: application/json`
- **Request Body:** `{ module: "financial"|"operations"|"cross_border"|"research"|"general", prompt, start_date?, end_date?, save_report? }`
- **Response Structure:** `{ success, data: { module, summary, key_insights, supporting_facts, assumptions, recommended_actions, missing_information, confidence, model_used, token_usage, report_id, context_summary } }`
- **Possible Errors:** `401`, `403`, `422`, `429`, `502`
- **Example Request:**
  ```json
  { "module": "operations", "prompt": "Summarize stitching turnaround delays." }
  ```
- **Example Response (`200 OK`):**
  ```json
  {
    "success": true,
    "data": {
      "module": "operations",
      "summary": "Stitching orders account for the majority of 24h SLA breaches.",
      "key_insights": ["2 of 5 orders exceeded deadline in Stitching."],
      "confidence": "medium",
      "model_used": "gemini-2.5-flash"
    }
  }
  ```

---

## 8. Operations Metrics Overview

- **Method:** `GET`
- **URL:** `/api/v1/operations?start_date=YYYY-MM-DD&end_date=YYYY-MM-DD`
- **Authentication:** Required (`owner`, `admin`, `manager`, `analyst`, `viewer`, `worker`)
- **Headers:** `Authorization: Bearer <token>`
- **Request Body:** None
- **Response Structure:** `{ success, data: { company_id, turnaround_summary, time_box_summary, hygiene_summary, worker_satisfaction_summary, bottlenecks, generated_at } }`
- **Possible Errors:** `401`, `403`
- **Example Request:** `GET /api/v1/operations`
- **Example Response (`200 OK`):**
  ```json
  {
    "success": true,
    "data": {
      "company_id": "11111111-1111-1111-1111-111111111111",
      "turnaround_summary": { "total_orders": 5, "sla_compliance_rate_pct": 60.0 },
      "hygiene_summary": { "total_inspections": 2, "compliance_rate_pct": 50.0 },
      "worker_satisfaction_summary": { "total_responses": 4, "average_satisfaction_score": 3.8, "department_averages": { "Cutting": 4.4 } },
      "bottlenecks": ["2 order(s) exceeded deadline or 24-hour SLA (SLA compliance 60.0%)."]
    }
  }
  ```

---

## 9. Submit Worker Feedback

- **Method:** `POST`
- **URL:** `/api/v1/operations/worker-feedback`
- **Authentication:** Required (`owner`, `admin`, `manager`, `worker`)
- **Headers:** `Authorization: Bearer <token>`, `Content-Type: application/json`
- **Request Body:** `{ feedback_date, department, satisfaction_score (1.0-5.0), feedback_category, comments?, follow_up_status?, is_anonymous? }`
- **Response Structure:** `{ success, data: { id, feedback_date, department, satisfaction_score, feedback_category, follow_up_status, comments: null }, message }`
- **Possible Errors:** `401`, `403`, `422`
- **Example Request:**
  ```json
  {
    "feedback_date": "2026-10-22",
    "department": "Stitching",
    "satisfaction_score": 4.2,
    "feedback_category": "workplace_safety",
    "is_anonymous": true
  }
  ```
- **Example Response (`201 Created`):**
  ```json
  {
    "success": true,
    "message": "Worker feedback recorded securely.",
    "data": {
      "id": "8e11...",
      "feedback_date": "2026-10-22",
      "department": "Stitching",
      "satisfaction_score": 4.2,
      "feedback_category": "workplace_safety",
      "follow_up_status": "open",
      "comments": null
    }
  }
  ```

---

## 10. Turnaround Analysis

- **Method:** `GET`
- **URL:** `/api/v1/operations/turnaround?start_date=YYYY-MM-DD&end_date=YYYY-MM-DD`
- **Authentication:** Required (`owner`, `admin`, `manager`, `analyst`, `viewer`, `worker`)
- **Headers:** `Authorization: Bearer <token>`
- **Request Body:** None
- **Response Structure:** `{ success, data: { company_id, total_orders, completed_orders, within_24h_count, sla_compliance_rate_pct, delayed_orders_count, average_turnaround_hours, average_delay_hours, department_breakdown, delayed_orders, records } }`
- **Possible Errors:** `401`, `403`
- **Example Request:** `GET /api/v1/operations/turnaround`
- **Example Response (`200 OK`):**
  ```json
  {
    "success": true,
    "data": {
      "total_orders": 2,
      "within_24h_count": 1,
      "sla_compliance_rate_pct": 50.0,
      "delayed_orders_count": 1,
      "average_turnaround_hours": 24.0,
      "average_delay_hours": 6.0
    }
  }
  ```

---

## 11. Management Decision Support

- **Method:** `POST`
- **URL:** `/api/v1/decision-support`
- **Authentication:** Required (`owner`, `admin`, `manager`, `analyst`)
- **Headers:** `Authorization: Bearer <token>`, `Content-Type: application/json`
- **Request Body:** `{ query, domain_hint?, start_date?, end_date?, save_report? }`
- **Response Structure:** `{ summary, findings, evidence, recommendations: [{ problem, supporting_evidence, suggested_action, expected_outcome, priority, risks_and_limitations }], risks, missing_information, confidence, domain_analyzed, report_id, management_authority_note, generated_at }`
- **Possible Errors:** `401`, `403`, `422`, `429`, `502`
- **Example Request:**
  ```json
  {
    "query": "Why are our supplier payments getting delayed, and what actions should management take?",
    "domain_hint": "auto",
    "save_report": true
  }
  ```
- **Example Response (`200 OK`):**
  ```json
  {
    "summary": "Supplier payment delays are concentrated in yarn procurement.",
    "findings": ["Coimbatore Yarn Co shows a 100% delay rate across 3 payments."],
    "evidence": ["SYNTH-FIN-003, SYNTH-FIN-006, and SYNTH-FIN-011 settled 5 days after expected_date."],
    "recommendations": [
      {
        "problem": "Recurring yarn supplier payment delays",
        "supporting_evidence": ["3 delayed outgoing payments totaling 43,800 USD"],
        "suggested_action": "Automate invoice verification 48h prior to due date",
        "expected_outcome": "Reduce late supplier payments by 50%",
        "priority": "high",
        "risks_and_limitations": ["Assumes sufficient working capital buffer"]
      }
    ],
    "risks": ["Potential raw yarn delivery hold"],
    "missing_information": ["Bank clearing lag timestamps"],
    "confidence": "high"
  }
  ```

---

## 12. Research Updates

- **Method:** `GET`
- **URL:** `/api/v1/research/updates?category=sustainability`
- **Authentication:** Required (`owner`, `admin`, `manager`, `analyst`, `viewer`)
- **Headers:** `Authorization: Bearer <token>`
- **Request Body:** None
- **Response Structure:** `{ success, data: { updates: [...], total, data_notice, missing_information } }`
- **Possible Errors:** `401`, `403`
- **Example Request:** `GET /api/v1/research/updates`
- **Example Response (`200 OK`):**
  ```json
  {
    "success": true,
    "data": {
      "updates": [],
      "total": 0,
      "data_notice": "No research updates found. Live news or publications are never fabricated.",
      "missing_information": ["No verified research updates available."]
    }
  }
  ```

---

## 13. Grant Opportunities

- **Method:** `GET`
- **URL:** `/api/v1/grants?sector=garment_textile&country=India`
- **Authentication:** Required (`owner`, `admin`, `manager`, `analyst`, `viewer`)
- **Headers:** `Authorization: Bearer <token>`
- **Request Body:** None
- **Response Structure:** `{ success, data: { grants: [...], total, explanation, data_notice } }`
- **Possible Errors:** `401`, `403`
- **Example Request:** `GET /api/v1/grants`
- **Example Response (`200 OK`):**
  ```json
  {
    "success": true,
    "data": {
      "grants": [],
      "total": 0,
      "explanation": "No verified grant opportunities are currently available in the repository. Garment Connect does not invent grant programs or deadlines.",
      "data_notice": "Verified grant data source required."
    }
  }
  ```

---

## 14. Economic Indicators

- **Method:** `GET`
- **URL:** `/api/v1/economic-indicators?country=India`
- **Authentication:** Required (`owner`, `admin`, `manager`, `analyst`, `viewer`)
- **Headers:** `Authorization: Bearer <token>`
- **Request Body:** None
- **Response Structure:** `{ success, data: { indicators: [...], total, data_notice, missing_information } }`
- **Possible Errors:** `401`, `403`
- **Example Request:** `GET /api/v1/economic-indicators`
- **Example Response (`200 OK`):**
  ```json
  {
    "success": true,
    "data": {
      "indicators": [],
      "total": 0,
      "data_notice": "No economic indicator records found. Live indicators are not fabricated.",
      "missing_information": ["No verified economic indicators have been imported yet."]
    }
  }
  ```

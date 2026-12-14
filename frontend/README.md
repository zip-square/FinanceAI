# FinTechPulse — Company Financial & Technology Intelligence Platform (Frontend)

Enterprise-grade React + Vite frontend application built for the **Company Financial & Technology Intelligence Platform** internship project.

> **Scope Notice:** This repository contains **only the frontend application** using local demonstration data and mock authentication. Backend services (FastAPI, PostgreSQL, Supabase, real JWT auth, and Google Gemini API) will be connected by the backend team.

---

## Tech Stack

- **React 18 + Vite**
- **Tailwind CSS** (Dark Navy `#0B1220` / `#111D32` / `#16243A` + Light Mode `#F8FAFC`)
- **React Router DOM** (Protected & Role-based UI routes)
- **Recharts** (Line, Bar, Area, Pie charts)
- **Lucide React** (Icons)
- **Axios** (API client + modular service layer)

---

## Installation & Running Locally

```bash
# 1. Install dependencies
npm install

# 2. (Optional) Copy environment template
cp .env.example .env

# 3. Start development server
npm run dev

# 4. Build for production
npm run build
```

---

## Demonstration Login Credentials

On the `/login` screen, you can click any **Quick-fill Demonstration Role** button or use:

| Role | Email | Password | User Management Access |
| :--- | :--- | :--- | :--- |
| **Admin** | `admin@fintechpulse.io` | `Admin@123` | Yes |
| **Manager** | `manager@fintechpulse.io` | `Manager@123` | Yes |
| **Analyst** | `analyst@fintechpulse.io` | `Analyst@123` | No (`403 Access Denied`) |
| **Viewer** | `viewer@fintechpulse.io` | `Viewer@123` | No (`403 Access Denied`) |

---

## Backend Integration Points (For Teammates)

All API calls are isolated inside `src/services/`. To switch from local mock data to live FastAPI endpoints:

1. Set `VITE_API_BASE_URL=http://localhost:8000/api/v1` and `VITE_USE_MOCK_API=false` in `.env`.
2. `src/services/apiClient.js` automatically attaches `Authorization: Bearer <token>` from `localStorage.getItem('fintechpulse_token')`.

### Expected Endpoints by Service Module

- **`src/services/authService.js`**
  - `POST /auth/login` -> `{ accessToken, user }`
  - `POST /auth/register` -> `{ accessToken, user }`
  - `POST /auth/forgot-password` -> `{ message }`
  - `POST /auth/reset-password` -> `{ message }`
- **`src/services/companyService.js`**
  - `GET /companies` -> Array of company profiles
  - `GET /companies/:id` -> Single company profile
  - `GET /companies/overview` -> `{ companies, revenueTimeline, recentUpdates }`
- **`src/services/stockService.js`**
  - `GET /stocks/quotes` -> Latest quotes
  - `GET /stocks/:ticker/history?range=1D|1W|1M|1Y` -> Historical price series
- **`src/services/newsService.js`**
  - `GET /news?category=&q=` -> `{ items, categories }`
- **`src/services/userService.js`**
  - `GET /users`, `GET /users/:id`, `POST /users`, `PUT /users/:id`, `DELETE /users/:id`
- **`src/services/reportService.js`**
  - `GET /reports/technology-growth`
  - `GET /reports/templates`
  - `GET /reports/:reportId/export`
- **AI Insights (`src/pages/dashboard/AIInsights.jsx`)**
  - Currently uses static mock responses in `AI_INSIGHTS_MOCK`. Connect a `POST /ai/insights` or `POST /ai/chat` endpoint backed by Google Gemini when ready.

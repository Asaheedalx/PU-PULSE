# PU-Pulse — Offline-Capable Electoral Support & INEC Guidance Platform

**PU-Pulse** (Polling Unit Pulse) is a role-gated, offline-resilient electoral support platform aligned with the **INEC Regulations and Guidelines for the Conduct of Elections (2026)**. It serves three distinct audiences—**Voters**, **Ad-Hoc Staff Trainees**, and **Election Day Officials (PO, SPO, RATECH, and INEC ICT)**—without leaking internal operational tools to the public.

## Core Capabilities

1. **Voter Education & Ad-Hoc Staff Training (`/field` — Online Interactive AI)**
   - Role-separated, email-authenticated chat assistants powered by Gemini (`gemini-3.5-flash-lite`) and **strictly grounded** in official INEC manuals uploaded by INEC ICT.
   - Adapts tone and framing by role: citizens receive clear voting guidance (hours, PVC/downloadable copy rules, BVAS facial fallback, spoilt ballot replacement), while trainees receive official PO/APO procedural duties.
   - Strict abstention guardrail: if a rule is not in the uploaded manual, PU-Pulse refuses to invent electoral law.

2. **Election Day Polling Unit Companion (`/field` — 100% Offline + 2G SMS)**
   - Gated behind a **Polling Unit Access Code** (issued by the Ward RATECH) plus cascading **State → LGA → Ward → Polling Unit** selection.
   - Runs **100% offline** in zero-network areas using browser-cached neural embeddings (`all-MiniLM-L6-v2` via `@huggingface/transformers`) and deterministic INEC troubleshooting rules.
   - Generates **HMAC-SHA256 signed 160-character 2G SMS packets** containing the PU ID, channel (`RATECH` or `SPO`), urgency, issue code, and a 55-character plain-text officer note.

3. **Ward Support Desk (`/dashboard` — RATECH & SPO)**
   - **RATECH Desk:** Receives verified BVAS/technical alerts and issues Ward-scoped PU Access Codes.
   - **SPO Desk:** Supervises the entire Ward with visibility into both SPO operational alerts and Ward RATECH technical alerts.
   - **Two-Way Resolution:** Officers can resolve alerts via **Quick SMS Reply** (remote fix) or **1-Click Site Visit Completed**, with timestamps logged to MongoDB.
   - Includes a **Hard-to-Reach Priority Units** view and a **Simulate Incoming SMS (Demo)** tool for live demonstrations.

4. **INEC Operations Portal (`/admin` — National, State & LGA ICT)**
   - Hierarchical command overview: National ICT sees **State-by-State** metrics, State ICT sees **LGA-by-LGA**, and LGA ICT sees **Ward-by-Ward**.
   - Tracks **No-Network / 2G Polling Units** to support future telecom and logistics planning.
   - Supports uploading official INEC manuals (`.pdf`, `.txt`, `.md`, `.json`) and Polling Unit registers (`.csv`), with a plain-English Operational Activity Log.

## Tech Stack
- **Frontend:** Next.js (App Router), React, Tailwind CSS, Lucide Icons, PWA (`manifest.json` + Service Worker).
- **Backend & Database:** Next.js API Routes (`/v1/*`), MongoDB (Mongoose), `unpdf` for PDF extraction.
- **Hybrid AI:** Gemini API (online grounded RAG) + `@huggingface/transformers` (offline browser neural search) + deterministic triage & HMAC-SHA256 SMS signing.

## Quick Start

> **No Docker?** You do **not** need Docker to run this project. Docker is only used in `docker-compose.yml` as an optional shortcut for a local MongoDB instance. Pick whichever option below fits your machine.

### Prerequisites
- **Node.js 20+** and **npm**

---

### Option 1: Frontend Standalone / Demo Mode (No Docker, No MongoDB)
Fastest way to run the app locally using built-in synthetic data (900 polling units, offline triage, SMS packets, Track 2C/2D dashboards, and 1-click Demo logins):

```bash
cd frontend
npm install
npm run dev
```

*(Optional)* To also enable live Next.js `/v1/*` MongoDB persistence and Gemini AI chat without running the separate Express backend, create `frontend/.env.local` from `.env.example` and add your `MONGODB_URI` (e.g. MongoDB Atlas) and `GEMINI_API_KEY`.

---

### Option 2: Full Stack Without Docker — Using MongoDB Atlas (Recommended)
If you don't have Docker and want both `frontend/` and `backend/` running with a real database:

1. **Get a free MongoDB connection string** from [MongoDB Atlas](https://www.mongodb.com/cloud/atlas) (M0 free tier) and whitelist your IP (`0.0.0.0/0` for dev).
2. **Create the root `.env` file** from the template:
   ```bash
   cp .env.example .env
   ```
   Update `.env` with your Atlas URI and a 16+ character `JWT_SECRET`:
   ```env
   MONGODB_URI=mongodb+srv://<username>:<password>@<cluster>.mongodb.net/po_pulse?retryWrites=true&w=majority
   JWT_SECRET=replace_with_a_long_random_secret_string
   ```
3. **Create `frontend/.env.local`** pointing to the local Express backend (and optionally the same `MONGODB_URI` + `GEMINI_API_KEY`):
   ```env
   NEXT_PUBLIC_API_URL=http://localhost:4000
   MONGODB_URI=mongodb+srv://<username>:<password>@<cluster>.mongodb.net/po_pulse?retryWrites=true&w=majority
   GEMINI_API_KEY=your_gemini_api_key_here
   ```
4. **Seed and start the Express backend** (Terminal 1):
   ```bash
   cd backend
   npm install
   npm run seed:admin
   npm run seed:synthetic
   npm run dev
   ```
5. **Start the Next.js frontend** (Terminal 2):
   ```bash
   cd frontend
   npm install
   npm run dev
   ```

---

### Option 3: Full Stack Without Docker — Local MongoDB Community Edition
If you prefer a local database with no cloud account:

1. **Install and start MongoDB locally:**
   - **macOS (Homebrew):**
     ```bash
     brew tap mongodb/brew
     brew install mongodb-community
     brew services start mongodb-community
     ```
   - **Windows:** Install [MongoDB Community Server](https://www.mongodb.com/try/download/community) (install as a Windows Service so it starts automatically).
   - **Ubuntu / Debian:**
     ```bash
     sudo apt-get install -y mongodb-org
     sudo systemctl start mongod
     ```
2. **Configure `.env`** at the repo root (`cp .env.example .env`) and set:
   ```env
   MONGODB_URI=mongodb://127.0.0.1:27017/po_pulse
   JWT_SECRET=replace_with_a_long_random_secret_string
   ```
3. Follow **steps 3–5 from Option 2** above to seed and run `backend/` (port `4000`) and `frontend/` (port `8000`).

---

### Option 4: Full Stack With Docker (Optional)
If you do have Docker installed, you can spin up MongoDB on port `27018` in one command:

```bash
cp .env.example .env
docker compose up -d
```
Then follow **steps 3–5 from Option 2** to seed and start `backend/` and `frontend/`.

---

### App URLs
Once running, open in your browser:
- **Workspace Hub:** `http://localhost:8000`
- **Public / Field App & Voter Guide (PWA):** `http://localhost:8000/field`
- **Election Day Officer Companion:** `http://localhost:8000/election-day`
- **Ward Support Desk (RATECH & SPO):** `http://localhost:8000/dashboard`
- **PU-Pulse Operations & Admin Portal:** `http://localhost:8000/admin` (Demo: `admin@pupulse.demo` / `Admin2027!`)
- **Training Sign-In:** `http://localhost:8000/login`

## Disclaimer
PU-Pulse is an independent prototype built for the **#AI4Elections Hackathon (2026)** using synthetic operational datasets and publicly available electoral guidelines. It is not an official INEC portal and is not approved for operational electoral deployment.
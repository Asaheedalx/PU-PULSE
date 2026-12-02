# PU-Pulse — Offline-Capable Electoral Support & INEC Guidance Platform

**PU-Pulse** (Polling Unit Pulse) is a role-gated, offline-resilient electoral support platform aligned with the **INEC Regulations and Guidelines for the Conduct of Elections (2026)**. It serves three distinct audiences—**Voters**, **Ad-Hoc Staff Trainees**, and **Election Day Officials (PO, SPO, RATECH, and INEC ICT)**—without leaking internal operational tools to the public.

## Core Capabilities

1. **PU-Pulse Guide — Voter Education & Ad-Hoc Staff Training (`/guide` — Online Interactive AI)**
   - Role-separated, email-authenticated chat assistants powered by Gemini (`gemini-3.5-flash-lite`) and **strictly grounded** in official INEC manuals uploaded by INEC ICT.
   - Adapts tone and framing by role: citizens receive clear voting guidance (hours, PVC/downloadable copy rules, BVAS facial fallback, spoilt ballot replacement), while trainees receive official PO/APO procedural duties.
   - Strict abstention guardrail: if a rule is not in the uploaded manual, PU-Pulse refuses to invent electoral law.

2. **PU-Pulse Officer — Election Day Polling Unit Companion (`/officer` — 100% Offline + 2G SMS)**
   - Gated behind a **Polling Unit Access Code** (issued by the Ward RATECH) plus cascading **State → LGA → Ward → Polling Unit** selection.
   - Runs **100% offline** in zero-network areas using browser-cached neural embeddings (`all-MiniLM-L6-v2` via `@huggingface/transformers`) and deterministic INEC troubleshooting rules.
   - Generates **HMAC-SHA256 signed 160-character 2G SMS packets** containing the PU ID, channel (`RATECH` or `SPO`), urgency, issue code, and a 55-character plain-text officer note.

3. **PU-Pulse Ward — Ward Support Desk (`/ward` — RATECH & SPO)**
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

```bash
# 1. Install dependencies
npm install

# 2. Copy the environment template and fill in your keys
cp .env.example .env.local

# 3. Run development server
npm run dev
```

Open in your browser:
- **PU-Pulse Guide (Voter & Training PWA):** `http://localhost:8000/guide`
- **PU-Pulse Officer (Offline Election-Day PWA):** `http://localhost:8000/officer`
- **PU-Pulse Ward (RATECH & SPO):** `http://localhost:8000/ward`
- **PU-Pulse Operations Portal:** `http://localhost:8000/admin` (Demo: `admin@pupulse.demo` / `Admin2027!`)

## Disclaimer
PU-Pulse is an independent prototype built for the **#AI4Elections Hackathon (2026)** using synthetic operational datasets and publicly available electoral guidelines. It is not an official INEC portal and is not approved for operational electoral deployment.
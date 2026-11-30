# PU-Pulse System Architecture

## 1. Architectural Philosophy: "Sync-Then-Disconnect"
Nigeria's electoral environment presents a stark connectivity divide: urban Polling Units (PUs) often have 4G coverage, while over 40% of rural PUs operate on 2G-only or zero internet coverage on Election Day. **PU-Pulse** (Polling Unit Pulse) is architected around a **Sync-Then-Disconnect** model:

1. **Pre-Election / Online Phase:** Voters and Ad-Hoc Staff Trainees interact with a cloud-grounded conversational AI (`/v1/ask`) strictly bound to official INEC manuals uploaded by National ICT.
2. **RAC Pre-Configuration:** Election Day Presiding Officers (POs) load the PWA once on Wi-Fi/4G at the Registration Area Centre (RAC), caching their Ward's Polling Units, the INEC quick-reference guide, and the browser-side neural model.
3. **Election Day / Offline Phase:** At the Polling Unit, PU-Pulse operates **100% offline**—performing local triage and generating **HMAC-SHA256 signed 160-character 2G SMS packets** that transmit over basic GSM signal to the Ward Support Desk.

---

## 2. High-Level System Topology

```text
+------------------------------------------------------------------------------+
|                     INEC COMMAND LAYER (/admin)                              |
|  Roles: National ICT Director | State ICT Officer | LGA ICT Officer          |
|  - Ingests Official INEC Manuals (.pdf, .txt, .md, .json) -> MongoDB         |
|  - Ingests Polling Unit Registers (.csv) -> MongoDB                          |
|  - Hierarchical Analytics: State -> LGA -> Ward (Alerts, Response, No-Net)   |
|  - Plain-English Operational Activity Log                                    |
+--------------------------------------+---------------------------------------+
                                       | HTTPS / Mongoose ODM
                                       v
+------------------------------------------------------------------------------+
|                     BACKEND API & DATA LAYER (Next.js /v1/*)                 |
|  - MongoDB Atlas / Local: PollingUnits, InecManual, Alerts, Users, AuditLogs |
|  - /v1/ask: Gemini 3.5 Flash-Lite RAG (Role-aware, temp=0.0, strict manual)  |
|  - /v1/sms/ingest: HMAC-SHA256 Verifier, Packet Decoder & Alert Persistence  |
|  - /v1/logistics/predict: Multi-factor Hard-to-Reach PU Delay Risk Engine    |
|  - /v1/manual: Automatic PDF/Text Chunker (unpdf) + Live Sync Endpoint       |
+-------------------+--------------------------------------+-------------------+
                    | HTTPS (Online)                       ^ 2G GSM SMS (Offline)
                    v                                      | (HMAC-SHA256 Signed)
+--------------------------------------+   +-----------------------------------+
|     WARD SUPPORT DESK (/dashboard)   |   |    FIELD & PUBLIC APP (/field)    |
|  Roles: RATECH | SPO                 |   |  Progressive Web App (PWA)        |
|  - RATECH: BVAS/Tech alerts + issues |   |  1. Voter Guide (Online, Email)   |
|    Ward-scoped PU Access Codes       |   |  2. Ad-Hoc Training (Online)      |
|  - SPO: Ward-wide oversight (SPO +   |   |  3. Election Day Officer (Offline)|
|    RATECH alerts)                    |   |     - PU Access Code Gate         |
|  - 2-Way Resolution: Quick SMS Reply |   |     - Local ONNX Neural Matcher   |
|    or 1-Click Site Visit Completed   |   |     - Deterministic Triage Engine |
|  - Hard-to-Reach Priority Units View |   |     - Local SMS Outbox & Sync     |
+--------------------------------------+   +-----------------------------------+
```

---

## 3. Role-Gated Portals & Access Control

PU-Pulse enforces strict separation of concerns so citizens never encounter internal INEC operational tools:

| Portal | Route | Target Users | Authentication | Offline Support |
| :--- | :--- | :--- | :--- | :--- |
| **Voter Guide** | `/field` | Nigerian Citizens | Email Sign-In / Sign-Up | Online-Only (Conversational AI) |
| **Ad-Hoc Training** | `/field` | Prospective POs & APOs | Email Sign-In / Sign-Up | Online-Only (Conversational AI) |
| **Election Day Officer** | `/field?mode=election` | Assigned Presiding Officers | PU Access Code + State/LGA/Ward/PU | **100% Offline + 2G SMS** |
| **Ward Support Desk** | `/dashboard` | RATECH & SPO | Ward Access Code | Online (SMS Gateway Connected) |
| **INEC Operations Portal** | `/admin` | National, State & LGA ICT | Official Email + Password | Online (Command & Ingestion) |

---

## 4. Core API Endpoints (`/v1/*`)

| Endpoint | Method | Purpose |
| :--- | :--- | :--- |
| `/v1/ask` | `POST` | Multi-turn conversational Q&A grounded in MongoDB INEC manuals (role-aware). |
| `/v1/manual` | `GET`, `POST` | Serves live INEC manual sections; parses uploaded `.pdf`/`.txt`/`.md`/`.json` files via `unpdf`. |
| `/v1/polling-units` | `GET`, `POST` | Returns Polling Unit directory; ingests Polling Unit `.csv` registers. |
| `/v1/sms/ingest` | `POST` | Verifies HMAC-SHA256 signature on incoming 2G SMS packets, decodes fields, and stores alerts. |
| `/v1/alerts` | `GET` | Retrieves verified field alerts for `/dashboard` and `/admin` analytics. |
| `/v1/alerts/[id]/claim` | `PATCH` | Logs officer resolution (SMS Reply or Site Visit Completed) with UTC timestamp. |
| `/v1/field/activate` | `POST` | Validates PU or Ward Access Codes against MongoDB. |
| `/v1/logistics/predict` | `GET` | Runs the weighted delay-risk model to rank hard-to-reach Polling Units. |
| `/v1/auth/login`, `/register` | `POST` | Email/password authentication for Voters, Trainees, and INEC ICT Admins. |
| `/v1/admin/users`, `/audit-logs` | `GET`, `POST` | Manages State/LGA ICT sub-admins and retrieves operational activity logs. |

---

## 5. 2G SMS Packet Protocol (GSM-7 160-Character Spec)

To guarantee delivery over congested 2G networks without multi-part SMS fragmentation, every Election Day alert is strictly capped at **160 characters** and formatted as an 8-field pipe-delimited packet:

```text
POP|<PU_ID>|<CHANNEL>|<SEV>|<ISSUE_CODE>|<OFFICER_NOTE_55>|<TS36>|<HMAC8>
```

### Field Specification
1. **`POP`**: Protocol prefix identifying a PU-Pulse packet.
2. **`PU_ID`**: Unique Polling Unit identifier (e.g., `SIM-00856`).
3. **`CHANNEL`**: Target desk (`RATECH` for BVAS/hardware; `SPO` for materials/conduct/security).
4. **`SEV`**: Single-character severity code (`C` = Critical, `H` = High, `M` = Medium, `L` = Low).
5. **`ISSUE_CODE`**: Standardized triage code (e.g., `BVAS_HANG_LAG`, `BVAS_PWR_CRIT`, `MAT_SHORTAGE`).
6. **`OFFICER_NOTE_55`**: Sanitized plain-text note from the PO (pipes stripped, whitespace collapsed, capped at 55 chars).
7. **`TS36`**: Base-36 encoded Unix timestamp (compact 6–7 character representation).
8. **`HMAC8`**: First 8 uppercase hex characters of `HMAC-SHA256(secret, body)`.

### Example Packet & Acknowledgement
- **Outbound (PO -> Gateway):** `POP|SIM-00856|RATECH|H|BVAS_HANG_LAG|BVAS froze 10mins soft reboot failed|T8K2M1|804B9D8F`
- **Verification:** `/v1/sms/ingest` recomputes `HMAC-SHA256` over the first 7 fields. Any tampered or spoofed SMS is rejected immediately.
- **Return ACK (Gateway -> PO):** `ACK|SIM-00856|RATECH_DISPATCHED|T8K2M1`

---

## 6. Offline Persistence & PWA Strategy
- **Service Worker (`public/sw.js`) & Manifest (`public/manifest.json`):** Enables "Add to Home Screen" installation on Android/iOS and caches static app shells for zero-network boot.
- **Client-Side Storage (`localStorage`):**
  - `pupulse_cached_pus_v1`: Cached Polling Unit metadata for offline location locking.
  - `pupulse_cached_manual_v1`: Synced INEC manual sections for offline reference.
  - `pupulse_offline_outbox_v1`: Stores generated SMS alerts locally until connectivity returns for background sync.
  - `pupulse_field_session_v1`: Persists active role/PU session across browser refreshes.

---

## 7. Production Scaling Strategy (900 -> 176,846 Polling Units)
- **Hackathon Prototype:** Uses 900 synthetic Polling Units (`synthetic_polling_units_900.csv`) to uphold ethical AI and data-privacy standards.
- **National Production Deployment:**
  - National HQ imports the full 176,846-PU register via an asynchronous background worker into indexed MongoDB collections (`state`, `lga`, `ward`).
  - Field Apps never download the national register; during RAC activation, each phone fetches and caches **only the 10–20 Polling Units in its assigned Ward** (< 15 KB payload).
  - Telecom integration connects `/v1/sms/ingest` directly to a dedicated Nigerian SMS shortcode / SMPP aggregator (e.g., Termii / Africa's Talking).
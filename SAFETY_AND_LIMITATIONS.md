# Safety, Privacy and Limitations Statement

## 1. Compliance with #AI4Elections Hackathon Rules
- [x] No live or institutional electoral system accessed, probed, or tested
- [x] Only synthetic starter data and publicly available official INEC guidelines used
- [x] Strictly nonpartisan; zero political persuasion, campaigning, or microtargeting
- [x] Mandatory human oversight (`human_review_required: true`) for all consequential decisions
- [x] Independent prototype; does not claim INEC endorsement or operational approval

## 2. Risk Register
| Risk | Who Could Be Harmed | Likelihood | Impact | Mitigation | Residual |
|---|---|---|---|---|---|
| False positive (legitimate sheet flagged) | Polling officials / public trust | Medium | Medium | Always display benign explanations + `human_review_required: true`; never allege fraud | Low |
| False negative (missed rural delay) | Voters facing long queues | Medium | High | High-recall weighting on rural/distance/incomplete kits + manual officer escalation | Medium |
| LLM hallucination of electoral law | Voters / ad-hoc trainees | Medium | High | Online `/v1/ask` runs at `temperature: 0.0` strictly grounded in uploaded INEC manuals with explicit abstention | Low |
| Bias against language/group | Non-English / Pidgin speakers | Medium | Medium | Supports Nigerian Pidgin phrasing + manual RATECH/SPO override buttons on low confidence | Medium |
| Privacy breach / re-identification | Voters / ad-hoc staff | Low | High | Zero voter register, PVC, or biometric data collected; Election Day SMS transmits only synthetic `pu_id` and issue codes | Low |
| Spoofed 2G SMS alerts | Ward supervisors (false dispatch) | Medium | High | HMAC-SHA256 signature verification on every 160-character SMS packet | Low |
| Over-reliance by officials | SPOs / RATECHs / POs | Medium | High | Explicit advisory framing, `0.65` offline abstention threshold, and mandatory human confirmation before dispatch | Low |

## 3. Privacy and Data Protection (NDPA 2023 Alignment)
- **Zero Restricted Electoral Data:** PU-Pulse never collects, processes, or stores voter registers, PVC numbers, VINs, or biometric data.
- **Election Day Field App:** Transmits only synthetic Polling Unit IDs (`SIM-#####`), standardized issue codes, short operational notes, and timestamps. Local browser cache/outbox can be cleared by the user at any time.
- **Online Demo Accounts:** The optional Email/Name sign-up on the Voter and Trainee portals is used strictly for demo session persistence; evaluators and users can also use 1-click Demo Sign-In without entering any personal information.

## 4. Known Limitations
- **In-Memory Rate Limiting:** Prototype authentication endpoints (`/v1/auth/login`, `/v1/auth/forgot-password`, `/v1/auth/reset-password`) use an in-memory window limiter (`src/lib/rate-limit.ts`); production deployment requires a distributed store (e.g., Redis/Upstash) or edge WAF rate limiting.
- **Synthetic Benchmark Ceiling:** High Track 2D accuracy on `results_synthetic.csv` reflects clean arithmetic anomalies and will not automatically generalize to noisy handwritten forms or poor-lighting scans.
- **Offline Conversational Depth:** Offline Election Day mode uses a browser-cached ONNX embedding model (`all-MiniLM-L6-v2`) plus deterministic rules to guarantee zero-latency reliability; it does not run free-form generative chat offline.
- **SMS Key Management:** The prototype uses an environment HMAC secret (`POPULSE_SMS_SECRET`); production deployment requires per-device key provisioning and hardware-backed SMPP gateway integration.
- **Voice Input Removed:** Native browser speech-to-text produced word-repetition errors on Nigerian English accents and was intentionally removed in favor of reliable text input.
- **Scanned PDFs:** Image-only scanned PDFs require OCR to `.txt` before upload in `/admin`.

## 5. Conditions for Further Testing
Before any real-world pilot: formal written INEC institutional approval, independent cybersecurity and cryptographic audit, legal/NDPA 2023 compliance review, expanded Hausa/Yoruba/Igbo language coverage, and consented field usability trials with ad-hoc staff.

## 6. Non-Deployment Statement
"This prototype is not approved for operational electoral deployment." Signed: **Saheed Adepoju**, **2026-11-30**.
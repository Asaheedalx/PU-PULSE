# PU-Pulse Model Card

## 1. Model Details
- **System Name:** PU-Pulse Hybrid Electoral Intelligence Engine
- **Version:** 1.0 (2026 INEC Guidelines Aligned)
- **Architecture Type:** Hybrid Cloud-Edge AI (Cloud Grounded RAG + Browser ONNX Semantic Embeddings + Deterministic Rule/Risk Engines)
- **Primary Languages:** English and Nigerian Pidgin (input understanding)
- **License / Deployment Context:** Open prototype designed for civic-tech and electoral operations support in Nigeria.

---

## 2. Intended Use & Out-of-Scope Uses

### Intended Uses
1. **Voter Education:** Answering citizen questions about voting hours, PVC/downloadable copy eligibility, BVAS accreditation, priority queues, and spoilt ballot replacement strictly from official INEC guidelines.
2. **Ad-Hoc Staff Refresher Training:** Helping prospective POs and APOs I–III review polling unit setup, ballot endorsement, and close-of-poll procedures.
3. **Election Day Field Triage:** Assisting assigned Presiding Officers in diagnosing BVAS hardware faults, material shortages, or conduct disputes offline and routing verified 2G SMS alerts to RATECH or SPO.
4. **Logistics & Audit Decision Support:** Highlighting hard-to-reach Polling Units prior to deployment and surfacing statistical anomalies with benign explanations for human review.

### Out-of-Scope Uses (Strictly Prohibited)
- **Not a Result Collation or Voting System:** PU-Pulse never records, transmits, or tallies election votes (which remain strictly within INEC's BVAS and IReV).
- **Not an Autonomous Legal Authority:** PU-Pulse does not issue binding legal rulings or override human INEC officials.
- **Not a Fraud Accusation Tool:** Statistical anomaly flags are strictly human-review prompts, never automated accusations of malpractice.

---

## 3. Component-by-Component Intelligence Breakdown

| Component | Model / Algorithm | Execution Environment | Key Parameters & Guardrails |
| :--- | :--- | :--- | :--- |
| **1. Conversational RAG Assistant** | `gemini-3.5-flash-lite` | Server (`/v1/ask`) | `temperature: 0.0`, `maxOutputTokens: 1000`, 6-turn chat history, strict manual-only system prompt. |
| **2. Offline Neural Matcher** | `Xenova/all-MiniLM-L6-v2` (ONNX `q8` quantized) | Browser (`src/lib/neural-triage.ts`) | Computes normalized embeddings locally via `@huggingface/transformers` (`useBrowserCache: true`) and ranks cosine similarity against offline guide items for English and Nigerian Pidgin. |
| **3. Deterministic Field Triage** | Weighted Signal & Rule Engine | Browser (`src/lib/offline-guide.ts`) | Phrase-weight scoring (`>= 1.5` match threshold), `0.65` abstention floor, automatic `HIGH -> CRITICAL` escalation for PUs with `>= 1,000` voters and `none` network. |
| **4. Logistics Delay Predictor** | Trained Logistic Regression (`StandardScaler` + Sigmoid) | Server (`src/lib/logistics-ml.ts`) | Loads trained parameters (`scaler_mean`, `scaler_scale`, `coefficients`, `intercept`) from `data/logistics_model_weights.json` across 6 standardized PU features, computes sigmoid delay probability, ranks top feature drivers, and assigns `HIGH` / `MEDIUM` / `LOW` risk tiers. |
| **5. Result Anomaly Explainer** | Deterministic Audit Rules | Server (`track2-engines.ts`) | Detects over-voting (`accredited > registered`), sum mismatch, duplicate adjacent PU rows, and round-number patterns; pairs every flag with 2+ benign explanations. |

---

## 4. Reference Data & Grounding
- **Official Electoral Guidelines:** Grounded in user-uploaded official INEC documents stored in MongoDB, including:
  - *INEC Regulations and Guidelines for the Conduct of Elections, 2026* (Electoral Act 2026)
  - *INEC Standard Election Day Voting Procedures*
  - *INEC Electronic Transmission & Collation of Results Guide*
- **Operational Dataset:** 900 synthetic Polling Units (`polling_units_synthetic.csv`), synthetic logistics dispatch records, and synthetic result sheets. Zero real voter PII or live biometric data is used.

---

## 5. Safety, Fairness & Human-in-the-Loop (HITL) Guardrails
1. **Strict Manual Grounding & Abstention:** The online LLM is explicitly instructed to answer *only* from the uploaded INEC manual. When asked about topics outside the uploaded text, it abstains rather than hallucinating electoral law.
2. **Offline Confidence Abstention (`< 0.65`):** If an Election Day officer's offline report is ambiguous or below the `0.65` confidence threshold, PU-Pulse abstains (`needs_review`) and prompts the human officer to manually select **RATECH** or **SPO**.
3. **Mandatory Human Review (`human_review_required: true`):** Every triage output, SMS decode, logistics prediction, and anomaly flag carries `human_review_required: true`. No automated dispatch or enforcement occurs without a human officer's action.
4. **Benign-First Anomaly Framing:** Every statistical anomaly presented to supervisors includes plausible non-malicious causes (e.g., manual transcription error under low light, under-voting) to prevent false alarms.
5. **Role Isolation:** Online Voter and Trainee sessions never fall back to the offline field triage model, preventing internal escalation codes (`RATECH`, `SPO`, `Urgency`) from leaking to citizens.

---

## 6. Known Limitations
- **Scanned Image PDFs:** The server-side PDF parser (`unpdf`) extracts selectable text only. Image-only scanned PDFs require an OCR pass (e.g., Google Docs / Tesseract -> `.txt`) prior to upload in `/admin`.
- **Offline Conversational Depth:** In zero-network mode, PU-Pulse provides structured INEC troubleshooting steps rather than open-ended conversation, trading conversational flexibility for 100% deterministic reliability and zero latency.
- **Browser Model Warmup:** The local ONNX embedding model requires a one-time download (~23 MB) while online before it is cached by the browser for offline use.
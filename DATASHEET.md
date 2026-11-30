# Datasheet — PU-Pulse Evaluation & Reference Data

## Motivation
Created for the **#AI4Elections Hackathon (2026)** organised by Rise Networks to build and benchmark responsible electoral AI tools without accessing live voter registers or institutional infrastructure.

## Composition
PU-Pulse uses two strictly authorised, non-sensitive data categories:

### 1. Synthetic Operational Datasets (Rise Networks AI Labs — CC BY 4.0)
All records are 100% synthetic. No personal or voter-identifying data is present.
- `polling_units_synthetic.csv` (**900 rows**): `pu_id`, `zone`, `state`, `lga`, `ward`, `settlement`, `registered_voters`, `accessible_venue`, `has_grid_power`, `network_coverage`, `distance_to_lga_hq_km`.
- `logistics_deliveries_synthetic.csv` (**300 rows**): `pu_id`, `lga`, `distance_km`, `settlement`, `vehicle`, `dispatch_hour`, `transit_hours`, `materials_complete`.
- `results_synthetic.csv` (**900 rows**): `pu_id`, `registered_voters`, `accredited_voters`, `votes_A..E`, `rejected_votes` (~5% injected inconsistencies).
- `anomaly_labels_HELD_OUT.csv` (**900 rows**): Ground-truth `anomaly_type` column used strictly for held-out evaluation, never for training.

### 2. Public Official Electoral Reference Documents (INEC Public Portal)
Used strictly for RAG grounding in Voter Education, Ad-Hoc Training, and Officer Reference:
- *INEC Regulations and Guidelines for the Conduct of Elections, 2026* (publicly released 30 April 2026; OCR-converted to `.txt` for indexing).
- *INEC General Election Voting Procedures* (public citizen guide PDF).
- *INEC Electronic Transmission & Collation of Results* (public procedural guide PDF).

## Collection Process
- Synthetic datasets were obtained directly from the official `#AI4Elections-Hackathon` repository (`data/synthetic/`). States and zones reflect real Nigerian geography; LGAs, wards, and `SIM-#####` IDs are fictional.
- Public INEC guidelines were downloaded directly from `inecnigeria.org`.

## Preprocessing
- **CSV Data:** Trimmed whitespace and parsed booleans/numbers via `csv-parse/sync` (`src/lib/data-loader.ts`) and Python's `csv.DictReader` (`scripts/evaluate_track2.py`). No records were dropped.
- **INEC Manuals:** Extracted via `unpdf` (for selectable-text PDFs) or plain text upload, split into ~500-character sentence chunks in `/v1/manual`, and stored in MongoDB for live sync to Field Apps.

## Uses
- **Intended:** Prototyping offline field triage, 2G SMS escalation, logistics delay risk ranking (Track 2C), result-sheet consistency checking with benign explanations (Track 2D), and grounded voter/trainee Q&A.
- **Must NOT be used for:** Drawing conclusions about real Nigerian states/LGAs, alleging electoral fraud, declaring election results, or predicting real election outcomes.

## Distribution & Licensing
- **Source Code:** MIT License.
- **Synthetic Data & Documentation:** CC BY 4.0 (per `#AI4Elections-Hackathon` repository terms).

## Known Limitations and Biases
- Synthetic distributions are simplified (e.g., clean arithmetic mismatches in `results_synthetic.csv`). Real-world field reports include noisier handwriting, regional dialects, and unmodeled weather/security disruptions.
- Scanned image-only PDFs require external OCR conversion to `.txt` before ingestion.
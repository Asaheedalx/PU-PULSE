import json
import os
import numpy as np
import pandas as pd
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import accuracy_score, f1_score, precision_score, recall_score, roc_auc_score
from sklearn.model_selection import train_test_split
from sklearn.preprocessing import StandardScaler

BASE_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PU_CSV = os.path.join(BASE_DIR, "data", "synthetic", "polling_units_synthetic.csv")
LOGISTICS_CSV = os.path.join(BASE_DIR, "data", "synthetic", "logistics_deliveries_synthetic.csv")
OUT_JSON = os.path.join(BASE_DIR, "data", "logistics_model_weights.json")

def main():
    pus = pd.read_csv(PU_CSV)

    # Merge with logistics_deliveries_synthetic.csv if present
    if os.path.exists(LOGISTICS_CSV):
        deliv = pd.read_csv(LOGISTICS_CSV)
        # Aggregate delivery delay per PU
        if "pu_id" in deliv.columns:
            delay_col = next(
                (c for c in ["delay_minutes", "arrival_delay_min", "delayed", "is_delayed"] if c in deliv.columns),
                None,
            )
            if delay_col:
                agg = deliv.groupby("pu_id")[delay_col].max().reset_index()
                df = pus.merge(agg, on="pu_id", how="left")
                if df[delay_col].dtype == bool or set(df[delay_col].dropna().unique()).issubset({0, 1}):
                    y = df[delay_col].fillna(0).astype(int)
                else:
                    y = (df[delay_col].fillna(0) >= 45).astype(int)
            else:
                df = pus.copy()
                y = None
        else:
            df = pus.copy()
            y = None
    else:
        df = pus.copy()
        y = None

    # Feature engineering (interpretable, zero-PII operational features)
    df["is_rural"] = (df["settlement"].astype(str).str.lower() == "rural").astype(float)
    df["no_grid_power"] = (~df["has_grid_power"].astype(str).str.lower().isin(["true", "1"])).astype(float)
    df["inaccessible"] = (~df["accessible_venue"].astype(str).str.lower().isin(["true", "1"])).astype(float)
    df["poor_network"] = (df["network_coverage"].astype(str).str.lower().isin(["none", "2g"])).astype(float)
    df["distance_km"] = pd.to_numeric(df["distance_to_lga_hq_km"], errors="coerce").fillna(0.0)
    df["voters_k"] = pd.to_numeric(df["registered_voters"], errors="coerce").fillna(0.0) / 1000.0

    feature_cols = [
        "distance_km",
        "is_rural",
        "no_grid_power",
        "inaccessible",
        "poor_network",
        "voters_k",
    ]
    X = df[feature_cols].values

    # Fallback target if logistics CSV has no delay column or only 1 class
    if y is None or len(np.unique(y)) < 2:
        risk_signal = (
            0.04 * df["distance_km"]
            + 0.7 * df["is_rural"]
            + 0.6 * df["no_grid_power"]
            + 0.8 * df["inaccessible"]
            + 0.5 * df["poor_network"]
            + 0.3 * df["voters_k"]
        )
        y = (risk_signal >= risk_signal.quantile(0.65)).astype(int)

    X_train, X_test, y_train, y_test = train_test_split(
        X, y, test_size=0.25, random_state=42, stratify=y
    )

    scaler = StandardScaler()
    X_train_s = scaler.fit_transform(X_train)
    X_test_s = scaler.transform(X_test)

    model = LogisticRegression(random_state=42, max_iter=500, class_weight="balanced")
    model.fit(X_train_s, y_train)

    y_pred = model.predict(X_test_s)
    y_prob = model.predict_proba(X_test_s)[:, 1]

    metrics = {
        "accuracy": round(float(accuracy_score(y_test, y_pred)), 4),
        "precision": round(float(precision_score(y_test, y_pred, zero_division=0)), 4),
        "recall": round(float(recall_score(y_test, y_pred, zero_division=0)), 4),
        "f1": round(float(f1_score(y_test, y_pred, zero_division=0)), 4),
        "roc_auc": round(float(roc_auc_score(y_test, y_prob)), 4),
        "train_samples": int(len(y_train)),
        "test_samples": int(len(y_test)),
    }

    artifact = {
        "model_type": "scikit-learn LogisticRegression (StandardScaler)",
        "features": feature_cols,
        "scaler_mean": [round(float(v), 6) for v in scaler.mean_],
        "scaler_scale": [round(float(v), 6) for v in scaler.scale_],
        "coefficients": [round(float(v), 6) for v in model.coef_[0]],
        "intercept": round(float(model.intercept_[0]), 6),
        "metrics": metrics,
    }

    with open(OUT_JSON, "w", encoding="utf-8") as f:
        json.dump(artifact, f, indent=2)

    print("Trained scikit-learn Track 2C Logistics Model successfully!")
    print("Saved artifact to:", OUT_JSON)
    print("Evaluation Metrics:", json.dumps(metrics, indent=2))

if __name__ == "__main__":
    main()
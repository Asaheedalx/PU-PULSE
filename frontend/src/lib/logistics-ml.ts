import fs from 'fs';
import path from 'path';
import { PollingUnit } from './types';

interface LogisticsModelArtifact {
  model_type: string;
  features: string[];
  scaler_mean: number[];
  scaler_scale: number[];
  coefficients: number[];
  intercept: number;
  metrics: {
    accuracy: number;
    precision: number;
    recall: number;
    f1: number;
    roc_auc: number;
    train_samples: number;
    test_samples: number;
  };
}

let cachedArtifact: LogisticsModelArtifact | null = null;

export function loadLogisticsArtifact(): LogisticsModelArtifact | null {
  if (cachedArtifact) return cachedArtifact;
  const filePath = path.join(process.cwd(), 'data', 'logistics_model_weights.json');
  if (!fs.existsSync(filePath)) return null;
  cachedArtifact = JSON.parse(fs.readFileSync(filePath, 'utf-8'));
  return cachedArtifact;
}

export function scorePuLogisticsRisk(pu: PollingUnit) {
  const artifact = loadLogisticsArtifact();
  if (!artifact) {
    return {
      risk_probability: 0.5,
      risk_tier: 'MEDIUM' as const,
      top_drivers: ['Model artifact not found'],
      model_type: 'fallback',
    };
  }

  const rawFeatures = [
    Number(pu.distance_to_lga_hq_km) || 0,
    pu.settlement?.toLowerCase() === 'rural' ? 1 : 0,
    pu.has_grid_power ? 0 : 1,
    pu.accessible_venue ? 0 : 1,
    ['none', '2g'].includes((pu.network_coverage || '').toLowerCase()) ? 1 : 0,
    (Number(pu.registered_voters) || 0) / 1000,
  ];

  const labels = [
    `Distance to LGA HQ (${pu.distance_to_lga_hq_km} km)`,
    'Rural settlement',
    'No grid power',
    'Inaccessible venue',
    `Limited network (${pu.network_coverage})`,
    `Voter load (${pu.registered_voters} voters)`,
  ];

  let logit = artifact.intercept;
  const contributions: Array<{ label: string; impact: number }> = [];

  for (let i = 0; i < rawFeatures.length; i++) {
    const z = (rawFeatures[i] - artifact.scaler_mean[i]) / (artifact.scaler_scale[i] || 1);
    const impact = z * artifact.coefficients[i];
    logit += impact;
    if (impact > 0.15) {
      contributions.push({ label: labels[i], impact });
    }
  }

  const prob = 1 / (1 + Math.exp(-logit));
  const risk_tier: 'HIGH' | 'MEDIUM' | 'LOW' =
    prob >= 0.7 ? 'HIGH' : prob >= 0.4 ? 'MEDIUM' : 'LOW';

  contributions.sort((a, b) => b.impact - a.impact);

  return {
    risk_probability: Number(prob.toFixed(4)),
    risk_tier,
    top_drivers:
      contributions.length > 0
        ? contributions.slice(0, 3).map((c) => c.label)
        : ['Standard baseline logistics profile'],
    model_type: artifact.model_type,
  };
}
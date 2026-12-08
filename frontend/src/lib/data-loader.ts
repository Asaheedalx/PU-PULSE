import fs from 'fs';
import path from 'path';
import { parse } from 'csv-parse/sync';
import { PollingUnit, LogisticsDelivery } from './types';

let cachedPUs: PollingUnit[] | null = null;
let cachedLogistics: LogisticsDelivery[] | null = null;

function toBool(val: string): boolean {
  return String(val).trim().toLowerCase() === 'true';
}

function resolveDataFile(filename: string): string {
  const localPath = path.join(process.cwd(), 'data', 'synthetic', filename);
  if (fs.existsSync(localPath)) return localPath;
  return path.join(process.cwd(), '..', 'data', 'synthetic', filename);
}

export function getPollingUnits(): PollingUnit[] {
  if (cachedPUs) return cachedPUs;

  const filePath = resolveDataFile('polling_units_synthetic.csv');
  const raw = fs.readFileSync(filePath, 'utf-8');
  const records = parse(raw, {
  columns: true,
  skip_empty_lines: true,
  trim: true,
}) as Record<string, string>[];

  cachedPUs = records.map((r: Record<string, string>) => ({
    pu_id: r.pu_id,
    zone: r.zone,
    state: r.state,
    lga: r.lga,
    ward: r.ward,
    settlement: r.settlement === 'rural' ? 'rural' : 'urban',
    registered_voters: Number(r.registered_voters) || 0,
    accessible_venue: toBool(r.accessible_venue),
    has_grid_power: toBool(r.has_grid_power),
    network_coverage: (r.network_coverage as PollingUnit['network_coverage']) || 'none',
    distance_to_lga_hq_km: Number(r.distance_to_lga_hq_km) || 0,
  }));

  return cachedPUs;
}

export function getPollingUnitById(puId: string): PollingUnit | null {
  const units = getPollingUnits();
  return units.find((u) => u.pu_id.toUpperCase() === puId.trim().toUpperCase()) || null;
}

export function getLogisticsDeliveries(): LogisticsDelivery[] {
  if (cachedLogistics) return cachedLogistics;

  const filePath = resolveDataFile('logistics_deliveries_synthetic.csv');
  const raw = fs.readFileSync(filePath, 'utf-8');
  const records = parse(raw, {
  columns: true,
  skip_empty_lines: true,
  trim: true,
}) as Record<string, string>[];

  cachedLogistics = records.map((r: Record<string, string>) => ({
    pu_id: r.pu_id,
    lga: r.lga,
    distance_km: Number(r.distance_km) || 0,
    settlement: r.settlement === 'rural' ? 'rural' : 'urban',
    vehicle: (r.vehicle as LogisticsDelivery['vehicle']) || 'bus',
    dispatch_hour: Number(r.dispatch_hour) || 6,
    transit_hours: Number(r.transit_hours) || 0,
    materials_complete: toBool(r.materials_complete),
  }));

  return cachedLogistics;
}

export interface SyntheticResultRow {
  pu_id: string;
  registered_voters: number;
  accredited_voters: number;
  votes_A: number;
  votes_B: number;
  votes_C: number;
  votes_D: number;
  votes_E: number;
  rejected_votes: number;
}

let cachedResults: SyntheticResultRow[] | null = null;

export function getSyntheticResults(): SyntheticResultRow[] {
  if (cachedResults) return cachedResults;

  const filePath = resolveDataFile('results_synthetic.csv');
  const raw = fs.readFileSync(filePath, 'utf-8');
  const records = parse(raw, {
    columns: true,
    skip_empty_lines: true,
    trim: true,
  }) as Record<string, string>[];

  cachedResults = records.map((r) => ({
    pu_id: r.pu_id,
    registered_voters: Number(r.registered_voters) || 0,
    accredited_voters: Number(r.accredited_voters) || 0,
    votes_A: Number(r.votes_A) || 0,
    votes_B: Number(r.votes_B) || 0,
    votes_C: Number(r.votes_C) || 0,
    votes_D: Number(r.votes_D) || 0,
    votes_E: Number(r.votes_E) || 0,
    rejected_votes: Number(r.rejected_votes) || 0,
  }));

  return cachedResults;
}
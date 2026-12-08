import fs from 'fs';
import path from 'path';
import { parse } from 'csv-parse/sync';
import { connectDatabase, disconnectDatabase } from '../config/db';
import { PollingUnitModel } from '../models/PollingUnit';
import { LogisticsDeliveryModel } from '../models/LogisticsDelivery';
import { ElectionResultModel } from '../models/ElectionResult';

function toBool(val: string): boolean {
  return String(val).trim().toLowerCase() === 'true';
}

function readCsv(filename: string): Record<string, string>[] {
  const filePath = path.resolve(__dirname, '../../../data/synthetic', filename);
  const raw = fs.readFileSync(filePath, 'utf-8');
  return parse(raw, {
    columns: true,
    skip_empty_lines: true,
    trim: true,
  }) as Record<string, string>[];
}

async function seedSyntheticData() {
  await connectDatabase();

  const puRows = readCsv('polling_units_synthetic.csv');
  await PollingUnitModel.bulkWrite(
    puRows.map((r) => ({
      updateOne: {
        filter: { pu_id: r.pu_id.toUpperCase() },
        update: {
          $set: {
            pu_id: r.pu_id.toUpperCase(),
            zone: r.zone,
            state: r.state,
            lga: r.lga,
            ward: r.ward,
            settlement: r.settlement === 'rural' ? 'rural' : 'urban',
            registered_voters: Number(r.registered_voters) || 0,
            accessible_venue: toBool(r.accessible_venue),
            has_grid_power: toBool(r.has_grid_power),
            network_coverage: (r.network_coverage as 'none' | '2G' | '3G' | '4G') || 'none',
            distance_to_lga_hq_km: Number(r.distance_to_lga_hq_km) || 0,
          },
        },
        upsert: true,
      },
    }))
  );
  console.log(`✅ Seeded ${puRows.length} polling units`);

  const logRows = readCsv('logistics_deliveries_synthetic.csv');
  await LogisticsDeliveryModel.bulkWrite(
    logRows.map((r) => ({
      updateOne: {
        filter: { pu_id: r.pu_id.toUpperCase() },
        update: {
          $set: {
            pu_id: r.pu_id.toUpperCase(),
            lga: r.lga,
            distance_km: Number(r.distance_km) || 0,
            settlement: r.settlement === 'rural' ? 'rural' : 'urban',
            vehicle: (r.vehicle as 'van' | 'bus' | 'motorcycle' | 'boat') || 'bus',
            dispatch_hour: Number(r.dispatch_hour) || 6,
            transit_hours: Number(r.transit_hours) || 0,
            materials_complete: toBool(r.materials_complete),
          },
        },
        upsert: true,
      },
    }))
  );
  console.log(`✅ Seeded ${logRows.length} logistics deliveries`);

  const resRows = readCsv('results_synthetic.csv');
  await ElectionResultModel.bulkWrite(
    resRows.map((r, index) => ({
      updateOne: {
        filter: { pu_id: r.pu_id.toUpperCase() },
        update: {
          $set: {
            pu_id: r.pu_id.toUpperCase(),
            row_order: index,
            registered_voters: Number(r.registered_voters) || 0,
            accredited_voters: Number(r.accredited_voters) || 0,
            votes_A: Number(r.votes_A) || 0,
            votes_B: Number(r.votes_B) || 0,
            votes_C: Number(r.votes_C) || 0,
            votes_D: Number(r.votes_D) || 0,
            votes_E: Number(r.votes_E) || 0,
            rejected_votes: Number(r.rejected_votes) || 0,
          },
        },
        upsert: true,
      },
    }))
  );
  console.log(`✅ Seeded ${resRows.length} synthetic election results`);

  await disconnectDatabase();
}

seedSyntheticData().catch(async (err) => {
  console.error('❌ Failed to seed synthetic data:', err);
  await disconnectDatabase().catch(() => {});
  process.exit(1);
});


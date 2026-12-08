import mongoose, { Document, Schema } from 'mongoose';

export interface IPollingUnit extends Document {
  pu_id: string;
  zone: string;
  state: string;
  lga: string;
  ward: string;
  settlement: 'rural' | 'urban';
  registered_voters: number;
  accessible_venue: boolean;
  has_grid_power: boolean;
  network_coverage: 'none' | '2G' | '3G' | '4G';
  distance_to_lga_hq_km: number;
}

const pollingUnitSchema = new Schema<IPollingUnit>(
  {
    pu_id: { type: String, required: true, unique: true, uppercase: true, index: true },
    zone: { type: String, required: true },
    state: { type: String, required: true },
    lga: { type: String, required: true },
    ward: { type: String, required: true, index: true },
    settlement: { type: String, enum: ['rural', 'urban'], default: 'rural' },
    registered_voters: { type: Number, default: 0 },
    accessible_venue: { type: Boolean, default: false },
    has_grid_power: { type: Boolean, default: false },
    network_coverage: { type: String, enum: ['none', '2G', '3G', '4G'], default: 'none' },
    distance_to_lga_hq_km: { type: Number, default: 0 },
  },
  { timestamps: false }
);

export const PollingUnitModel = mongoose.model<IPollingUnit>('PollingUnit', pollingUnitSchema);


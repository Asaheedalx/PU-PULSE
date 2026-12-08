import mongoose, { Document, Schema } from 'mongoose';

export interface ILogisticsDelivery extends Document {
  pu_id: string;
  lga: string;
  distance_km: number;
  settlement: 'rural' | 'urban';
  vehicle: 'van' | 'bus' | 'motorcycle' | 'boat';
  dispatch_hour: number;
  transit_hours: number;
  materials_complete: boolean;
}

const logisticsDeliverySchema = new Schema<ILogisticsDelivery>(
  {
    pu_id: { type: String, required: true, unique: true, uppercase: true, index: true },
    lga: { type: String, required: true },
    distance_km: { type: Number, default: 0 },
    settlement: { type: String, enum: ['rural', 'urban'], default: 'rural' },
    vehicle: { type: String, enum: ['van', 'bus', 'motorcycle', 'boat'], default: 'bus' },
    dispatch_hour: { type: Number, default: 6 },
    transit_hours: { type: Number, default: 0 },
    materials_complete: { type: Boolean, default: true },
  },
  { timestamps: false }
);

export const LogisticsDeliveryModel = mongoose.model<ILogisticsDelivery>(
  'LogisticsDelivery',
  logisticsDeliverySchema
);


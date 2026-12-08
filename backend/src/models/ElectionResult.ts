import mongoose, { Document, Schema } from 'mongoose';

export interface IElectionResult extends Document {
  pu_id: string;
  row_order: number;
  registered_voters: number;
  accredited_voters: number;
  votes_A: number;
  votes_B: number;
  votes_C: number;
  votes_D: number;
  votes_E: number;
  rejected_votes: number;
}

const electionResultSchema = new Schema<IElectionResult>(
  {
    pu_id: { type: String, required: true, unique: true, uppercase: true, index: true },
    row_order: { type: Number, required: true, index: true },
    registered_voters: { type: Number, default: 0 },
    accredited_voters: { type: Number, default: 0 },
    votes_A: { type: Number, default: 0 },
    votes_B: { type: Number, default: 0 },
    votes_C: { type: Number, default: 0 },
    votes_D: { type: Number, default: 0 },
    votes_E: { type: Number, default: 0 },
    rejected_votes: { type: Number, default: 0 },
  },
  { timestamps: false }
);

export const ElectionResultModel = mongoose.model<IElectionResult>(
  'ElectionResult',
  electionResultSchema
);


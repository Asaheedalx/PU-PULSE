export interface PollingUnit {
  pu_id: string;
  zone: string;
  state: string;
  lga: string;
  ward: string;
  settlement: 'urban' | 'rural';
  registered_voters: number;
  accessible_venue: boolean;
  has_grid_power: boolean;
  network_coverage: 'none' | '2G' | '3G' | '4G';
  distance_to_lga_hq_km: number;
}

export interface LogisticsDelivery {
  pu_id: string;
  lga: string;
  distance_km: number;
  settlement: 'urban' | 'rural';
  vehicle: 'truck' | 'bus' | 'boat' | 'motorcycle';
  dispatch_hour: number;
  transit_hours: number;
  materials_complete: boolean;
}

export type CommandChannel = 'RATECH' | 'SPO' | 'SELF_RESOLVE' | 'NEEDS_REVIEW';
export type SeverityLevel = 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';

export interface Track2ApiResponse {
  id: string;
  label: string;
  confidence: number;
  explanation: string;
  human_review_required: boolean;
  // PU-PULSE operational metadata
  routing?: {
    channel: CommandChannel;
    severity: SeverityLevel;
    issue_code: string;
    sms_payload: string;
    sms_length: number;
    benign_explanations: string[];
    pu_context?: PollingUnit | null;
  };
  timestamp_utc: string;
}
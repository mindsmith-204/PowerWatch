export type IncidentStatus = 'Reported' | 'Under investigation' | 'Resolved';
export type VoltageStatus = 'normal' | 'low' | 'high';
export type ScoreLabel = 'Good' | 'Fair' | 'At risk' | 'Critical';
export type VoltageSource = 'manual' | 'sensor';

export interface Settings {
  voltageNominal: number;
  voltageLow: number;
  voltageHigh: number;
  recurringThreshold: number;
  recurringWindowDays: number;
}

export interface Community {
  id: number;
  name: string;
  district: string;
  region: string;
  lat: number;
  lng: number;
  population: number;
  sensorDeviceId: string | null;
  hasSensor: boolean;
  sensorProfile: { deviceId: string; anomalyRate: number } | null;
}

export interface LatestSensor {
  id: number;
  voltage: number;
  measuredAt: string;
  deviceId: string | null;
  status: VoltageStatus;
  abnormal: boolean;
  deviationPct: number;
}

export interface CommunityInsight {
  id: number;
  name: string;
  district: string;
  region: string;
  lat: number;
  lng: number;
  population: number;
  sensorDeviceId: string | null;
  totalOutages: number;
  openOutages: number;
  recurringCount: number;
  recurring: boolean;
  avgDurationMinutes: number | null;
  resolvedOutages: number;
  voltageReadings: number;
  voltageAbnormal: number;
  voltageLow: number;
  voltageHigh: number;
  abnormalRate: number;
  avgVoltage: number | null;
  manualAbnormalCount: number;
  sensorAbnormalCount: number;
  latestSensor: LatestSensor | null;
  latestReadingAt: string | null;
  lastIncidentAt: string | null;
  reliabilityScore: number;
  scoreLabel: ScoreLabel;
}

export interface Outage {
  id: number;
  communityId: number;
  communityName: string;
  district: string | null;
  lat: number | null;
  lng: number | null;
  startedAt: string;
  reportedAt: string;
  isRestored: boolean;
  resolvedAt: string | null;
  status: IncidentStatus;
  description: string;
  reporterName: string | null;
  resolutionNote: string | null;
  investigationNote: string | null;
  durationMinutes: number | null;
  elapsedMinutes: number | null;
}

export interface VoltageLimits {
  nominal: number;
  low: number;
  high: number;
}

export interface VoltageReading {
  id: number;
  communityId: number;
  communityName: string;
  voltage: number;
  measuredAt: string;
  source: VoltageSource;
  deviceId: string | null;
  notes: string | null;
  createdAt: string;
  verified: boolean;
  verification: string;
  status: VoltageStatus;
  abnormal: boolean;
  deviationPct: number;
  limits: VoltageLimits;
}

export interface VoltageSummary {
  total: number;
  abnormal: number;
  low: number;
  high: number;
  normal: number;
  abnormalRate: number;
  sensorTotal: number;
  sensorAbnormal: number;
  manualTotal: number;
  manualAbnormal: number;
  avgVoltage: number | null;
}

export interface MapOutageHotspot {
  communityId: number;
  name: string;
  lat: number;
  lng: number;
  totalOutages: number;
  openOutages: number;
  recurring: boolean;
  recurringCount: number;
  avgDurationMinutes: number | null;
  reliabilityScore: number;
  scoreLabel: ScoreLabel;
  latestSensor: LatestSensor | null;
}

export interface MapManualVoltageReport {
  id: number;
  communityId: number;
  communityName: string;
  lat: number;
  lng: number;
  voltage: number;
  measuredAt: string;
  status: VoltageStatus;
  abnormal: boolean;
  deviationPct: number;
  source: 'manual';
  verified: false;
  verification: string;
}

export interface MapSensorMarker {
  communityId: number;
  name: string;
  lat: number;
  lng: number;
  deviceId: string | null;
  voltage: number;
  measuredAt: string;
  status: VoltageStatus;
  abnormal: boolean;
  deviationPct: number;
  source: 'sensor';
  verified: true;
}

export interface MapData {
  generatedAt: string;
  days: number;
  settings: Settings;
  pilot: {
    name: string;
    region: string;
    center: [number, number];
    zoom: number;
  };
  communities: CommunityInsight[];
  outageHotspots: MapOutageHotspot[];
  manualVoltageReports: MapManualVoltageReport[];
  sensorMarkers: MapSensorMarker[];
  stats: {
    communities: number;
    openIncidents: number;
    recurringCommunities: number;
    sensorStations: number;
    sensorMarkers: number;
    manualAbnormalReports: number;
    communitiesWithAbnormalities: number;
  };
}

export interface DashboardSummary {
  totalOutages: number;
  affectedCommunities: number;
  totalCommunities: number;
  openIncidents: number;
  reportedCount: number;
  investigatingCount: number;
  resolvedInPeriod: number;
  avgDurationMinutes: number | null;
  recurringCommunities: number;
  voltageReadings: number;
  voltageAbnormal: number;
  voltageAbnormalRate: number;
  lowVoltageCount: number;
  highVoltageCount: number;
  sensorReadings: number;
  sensorAbnormal: number;
  manualReadings: number;
  manualAbnormal: number;
  avgVoltage: number | null;
  avgReliabilityScore: number | null;
}

export interface DashboardData {
  generatedAt: string;
  days: number;
  settings: Settings;
  summary: DashboardSummary;
  dailyTrend: { date: string; reported: number; resolved: number }[];
  statusBreakdown: { status: IncidentStatus; count: number }[];
  outagesByCommunity: {
    communityId: number;
    name: string;
    totalOutages: number;
    openOutages: number;
    recurring: boolean;
    avgDurationMinutes: number | null;
    reliabilityScore: number;
    scoreLabel: ScoreLabel;
  }[];
  recurringCommunities: {
    id: number;
    name: string;
    recurringCount: number;
    totalOutages: number;
    openOutages: number;
    avgDurationMinutes: number | null;
    abnormalRate: number;
    voltageAbnormal: number;
    reliabilityScore: number;
    scoreLabel: ScoreLabel;
    latestSensor: LatestSensor | null;
  }[];
  recentIncidents: Outage[];
  voltageSnapshot: VoltageReading[];
}

export interface OutagesResponse {
  items: Outage[];
  total: number;
  counts: { All: number; Reported: number; 'Under investigation': number; Resolved: number };
  limit: number;
  now: string;
}

export interface VoltageResponse {
  items: VoltageReading[];
  total: number;
  limit: number;
  summary: VoltageSummary;
  settings: Settings;
  days: number;
  now: string;
}

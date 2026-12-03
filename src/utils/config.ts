import type { CompostSystem, AppSettings } from '@/types';

// 9-probe systems (Pivots, Batches)
const PROBES_9 = ['1', '2', '3', '4', '5', '6', '7', '8', '9'];

// 5-probe systems (Cylinders)
const PROBES_5 = ['1', '2', '3', '4', '5'];

// 3-probe systems (Carbon Cube)
const PROBES_3 = ['1', '2', '3'];

export const COMPOST_SYSTEMS: CompostSystem[] = [
  { id: 'pivot-1', name: 'Pivot #1', shortName: 'P1', sheetTab: 'Pivot #1', active: true, probeLabels: PROBES_9 },
  { id: 'pivot-2', name: 'Pivot #2', shortName: 'P2', sheetTab: 'Pivot #2', active: true, probeLabels: PROBES_9 },
  { id: 'pivot-3', name: 'Pivot #3', shortName: 'P3', sheetTab: 'Pivot #3', active: true, probeLabels: PROBES_9 },
  { id: 'pivot-4', name: 'Pivot #4', shortName: 'P4', sheetTab: 'Pivot #4', active: true, probeLabels: PROBES_9 },
  { id: 'carbon-cube-1', name: 'Carbon Cube Cycle 1', shortName: 'CC1', sheetTab: 'Carbon Cube Cycle 1 ', active: true, probeLabels: PROBES_3 },
  { id: 'cylinder-1', name: 'Cylinder #1', shortName: 'C1', sheetTab: 'Cylinder #1', active: true, probeLabels: PROBES_5 },
  { id: 'cylinder-2', name: 'Cylinder #2', shortName: 'C2', sheetTab: 'Cylinder #2', active: true, probeLabels: PROBES_5 },
  { id: 'cylinder-3', name: 'Cylinder #3', shortName: 'C3', sheetTab: 'Cylinder #3', active: true, probeLabels: PROBES_5 },
  { id: 'batch-1', name: 'Batch 1', shortName: 'B1', sheetTab: 'Batch 1', active: true, probeLabels: PROBES_9 },
  { id: 'batch-2', name: 'Batch 2', shortName: 'B2', sheetTab: 'Batch 2', active: true, probeLabels: PROBES_9 },
  { id: 'batch-3', name: 'Batch 3', shortName: 'B3', sheetTab: 'Batch 3', active: true, probeLabels: PROBES_9 },
];

// Kill cycle threshold: 131°F (55°C) for 3 consecutive days
export const KILL_TEMP_F = 131;
export const KILL_TEMP_C = 55;
export const KILL_DAYS_REQUIRED = 3;

/**
 * Soil Food Web turning guide — BETA TRIAL ONLY, shown on its own page
 * (/analyse/turning-beta) for piles built on/after TURN_TRIAL_FROM. It does
 * NOT replace the kill-cycle baseline
 * above (55°C × 3 days, all systems). From the SFW School "Time" table
 * (2023, v001): minimum time at/above a temperature before turning. Judged
 * on the AVERAGE probe temperature, counting only readings since the last
 * turn. Readings are daily, so hours become whole readings (12 h and "now"
 * both mean one reading). Hottest tier first.
 */
export const TURN_TIERS: { minF: number; minC: number; hours: number }[] = [
  { minF: 170, minC: 77,   hours: 0 },
  { minF: 166, minC: 74.4, hours: 12 },
  { minF: 160, minC: 71,   hours: 24 },
  { minF: 150, minC: 65.6, hours: 48 },
  { minF: KILL_TEMP_F, minC: KILL_TEMP_C, hours: 72 },
];

/** Beta trial start — only piles with a buildDate on/after this are in it */
export const TURN_TRIAL_FROM = '2026-11-27';

export const turnTierReadings =(hours: number) => Math.max(1, Math.ceil(hours / 24));

export interface TurningGuide {
  /** A turn has been logged; counting starts from the reading after it */
  sinceTurn: boolean;
  /** Daily readings with an average since the last turn (or since start) */
  readingsSinceTurn: number;
  /** Latest average probe temperature, °F */
  latestAvgF: number | null;
  /** Hottest tier whose time requirement has been met since the turn → OK to turn */
  ready: (typeof TURN_TIERS)[number] | null;
  /** Tier the latest average sits in (null = below 55°C) */
  band: (typeof TURN_TIERS)[number] | null;
  /** Consecutive readings at/above `band` ending with the latest one */
  streakAtBand: number;
  /** Readings that `band` needs in a row */
  needAtBand: number;
}

/**
 * SFW turning guide from a build's sheet entries (oldest first, °F).
 * Only readings after the most recent turn count.
 */
export function turningGuide(
  entries: { average: number | null; turn?: boolean }[],
): TurningGuide {
  let lastTurn = -1;
  entries.forEach((e, i) => { if (e.turn) lastTurn = i; });
  const avgs = entries.slice(lastTurn + 1).map(e => e.average).filter((v): v is number => v !== null);
  const latest = avgs.length ? avgs[avgs.length - 1] : null;
  const trailing = (minF: number) => {
    let n = 0;
    for (let i = avgs.length - 1; i >= 0 && avgs[i] >= minF; i--) n++;
    return n;
  };
  // Met at any point since the turn — a pile that held 66°C for 2 days and has
  // since dipped is still OK to turn.
  const metSomewhere = (minF: number, need: number) => {
    let run = 0;
    for (const v of avgs) { run = v >= minF ? run + 1 : 0; if (run >= need) return true; }
    return false;
  };
  const ready = TURN_TIERS.find(t => metSomewhere(t.minF, turnTierReadings(t.hours))) ?? null;
  const band = latest === null ? null : TURN_TIERS.find(t => latest >= t.minF) ?? null;
  return {
    sinceTurn: lastTurn >= 0,
    readingsSinceTurn: avgs.length,
    latestAvgF: latest,
    ready,
    band,
    streakAtBand: band ? trailing(band.minF) : 0,
    needAtBand: band ? turnTierReadings(band.hours) : 0,
  };
}

// Temperature colour thresholds (in °F)
export const TEMP_COLD_MAX = 100;
export const TEMP_WARM_MAX = 130;
export const TEMP_HOT_MAX = 160;

// Guardrail limits — readings outside this range trigger a confirmation
// before saving, to catch typos / mis-readings.
export const TEMP_UPPER_LIMIT_F = 200;
export const TEMP_ABSOLUTE_LOWER_F = 50;

/**
 * Lower limit for probe readings in °F. Fixed floor only — catches obvious
 * typos / mis-readings (negative numbers, single digits) without flagging
 * legitimately cool piles (fresh builds, finished/cooled piles, stalled
 * piles). The previous ambient-based lift produced false positives on warm
 * days when probes legitimately read at or below ambient.
 */
export function getTempLowerLimitF(_ambientMaxC?: number | null): number {
  return TEMP_ABSOLUTE_LOWER_F;
}

// Temperature unit conversion helpers
export function fToC(f: number): number {
  return (f - 32) * 5 / 9;
}
export function cToF(c: number): number {
  return c * 9 / 5 + 32;
}
/** Format a Fahrenheit value for display in the user's chosen unit. */
export function formatTempF(valueF: number, unit: 'F' | 'C'): string {
  if (unit === 'C') return `${Math.round(fToC(valueF))}°C`;
  return `${Math.round(valueF)}°F`;
}

// Default build types — user can add more via the app
export const DEFAULT_BUILD_TYPES = [
  'IBC Bioreactors (Johnson-Su Style) - Static',
  'IBC Bioreactors (Johnson-Su Style) - Non Static',
  'Circular Bioreactors (Central Airflow) – Static',
  'Compost Cylinders (Passive Systems) – Static',
  'Pallet Compost Bays (Turned Systems) – Non Static',
  'Mac Cube-Static',
];

// Default mulch types — user can add more via the app
export const DEFAULT_MULCH_TYPES = [
  'Fine',
  'Medium',
  'Chunky',
];

// Defaults for Maturation phase setup — user can add more via the app
export const DEFAULT_CONTAINER_TYPES = [
  'Volumatic bin',
  'Buckets',
  'Wooden bay',
  'IBC',
];

export const DEFAULT_PLACEMENTS = [
  'In-ground',
  'On-ground',
  'Above-ground',
];

export const DEFAULT_COVER_TYPES = [
  'Open',
  'Closed',
];

// Defaults for Grow-phase trials — user can add more via the app
export const DEFAULT_TRIAL_METHODS = [
  'As mulch',
  'Top dress',
  'Trench at side',
  'Plant directly in',
];

export const DEFAULT_TRIAL_CROPS = [
  'Broad bean',
  'Pumpkin',
  'Currants',
  'Potatoes',
  'Gooseberries',
  'Tagasaste',
  'Comfrey',
];

// Default settings
export const DEFAULT_SETTINGS: AppSettings = {
  entryMode: 'stepper',
  tempUnit: 'C',
  activeSystems: COMPOST_SYSTEMS.map(s => s.id),
  farmLatitude: -39.18598,
  farmLongitude: 174.078433,
  lastSyncTime: null,
  customBuildTypes: [],
  customMulchTypes: [],
  customContainerTypes: [],
  customPlacements: [],
  customCoverTypes: [],
  customTrialMethods: [],
  customTrialCrops: [],
};

// Spreadsheet ID
export const SPREADSHEET_ID = '1dY7TxghJegPDWUZF51QRmLhWUXVFBcdK5BYzOLsbNAo';

// Weather code mapping (WMO standard)
export const WMO_CODE_MAP: Record<number, string> = {
  0: 'Sunny', 1: 'Sunny',
  2: 'Cloudy', 3: 'Overcast',
  45: 'Fog', 48: 'Fog',
  51: 'Rain', 53: 'Rain', 55: 'Rain',
  56: 'Rain', 57: 'Rain',
  61: 'Rain', 63: 'Rain', 65: 'Rain',
  66: 'Rain', 67: 'Rain',
  71: 'Frost', 73: 'Frost', 75: 'Frost',
  77: 'Frost',
  80: 'Rain', 81: 'Rain', 82: 'Rain',
  85: 'Frost', 86: 'Frost',
  95: 'Storm', 96: 'Storm', 99: 'Storm',
};

export function getSystemById(id: string): CompostSystem | undefined {
  return COMPOST_SYSTEMS.find(s => s.id === id);
}

export function getTempColor(tempF: number): string {
  if (tempF < TEMP_COLD_MAX) return 'text-temp-cold bg-blue-50';
  if (tempF <= TEMP_WARM_MAX) return 'text-temp-warm bg-green-50';
  if (tempF <= TEMP_HOT_MAX) return 'text-temp-hot bg-amber-50';
  return 'text-temp-danger bg-red-50';
}

export function getTempBorderColor(tempF: number): string {
  if (tempF < TEMP_COLD_MAX) return 'border-blue-300';
  if (tempF <= TEMP_WARM_MAX) return 'border-green-300';
  if (tempF <= TEMP_HOT_MAX) return 'border-amber-300';
  return 'border-red-300';
}

// Get NZ timezone date string
export function getNZDate(): string {
  return new Date().toLocaleDateString('en-CA', { timeZone: 'Pacific/Auckland' });
}

export function getNZTime(): string {
  return new Date().toLocaleTimeString('en-GB', {
    timeZone: 'Pacific/Auckland',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function generateId(): string {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
}

// Which farm this device is working for. See docs/multi-farm-plan.md.
//
// Each farm has its own spreadsheet and Drive folder on the server. The device says which farm
// it is with an `X-Farm` header on every /.netlify/functions/ call (installFarmFetch), and keeps
// that farm's local data in its own IndexedDB database, so switching farms can't mix one farm's
// entries, builds or unsent sync queue into the other's.
//
// All of it is OFF until MULTI_FARM_LIVE is flipped, which happens once Kahu Glen's spreadsheet
// and Drive folder are set up on Netlify. Until then the app behaves exactly as before: no header
// (the server treats that as Eudaimonia and shows every farm's bins), the original database, and
// the "Which farm are you at?" chips only filter the bin lists. To try multi-farm on one device
// before launch, set localStorage `compost_multifarm` to `1` and reload.
//
// The farm keys and names must match netlify/functions/_lib/farms.ts. A farm's name is exactly
// what the collector app writes in Bin Tracker col O.

import type { CompostSystem } from '@/types';
import { COMPOST_SYSTEMS } from '@/utils/config';

export interface FarmConfig {
  key: string;
  name: string;
  /** The permanent systems this farm records on, besides builds made with Let's Build. */
  fixedSystems: CompostSystem[];
  /** Weather location for a device that hasn't set its own in Settings. */
  location?: { lat: number; lng: number };
}

export const FARMS: FarmConfig[] = [
  { key: 'eudaimonia', name: 'Eudaimonia', fixedSystems: COMPOST_SYSTEMS },
  { key: 'kahu-glen', name: 'Kahu Glen', fixedSystems: [] },
];

/** Flip to true when Kahu Glen's spreadsheet and Drive folder are configured on Netlify. */
export const MULTI_FARM_LIVE = false;

const DEFAULT_FARM_KEY = 'eudaimonia';
const FARM_STORAGE_KEY = 'compost_farm';
const LIVE_OVERRIDE_KEY = 'compost_multifarm';

function readStorage(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

/** Whether per-farm sheets, headers and databases are switched on for this device. */
export function multiFarmLive(): boolean {
  return MULTI_FARM_LIVE || readStorage(LIVE_OVERRIDE_KEY) === '1';
}

export function farmByKey(key: string | null | undefined): FarmConfig | undefined {
  return FARMS.find(f => f.key === key);
}

export function farmByName(name: string | null | undefined): FarmConfig | undefined {
  const n = (name || '').trim().toLowerCase();
  return FARMS.find(f => f.name.toLowerCase() === n);
}

/**
 * The farm this device works for. Before multi-farm is live it is always Eudaimonia, whose
 * spreadsheet every device still uses, whatever the bin-list chips say.
 */
export function currentFarm(): FarmConfig {
  if (!multiFarmLive()) return FARMS[0];
  return farmByKey(readStorage(FARM_STORAGE_KEY)) ?? farmByKey(DEFAULT_FARM_KEY)!;
}

/**
 * Switch this device to another farm. Reloads the app, because the local database, the fixed
 * systems and everything loaded from the server belong to the farm. Returns false when nothing
 * changed.
 */
export function switchFarm(key: string): boolean {
  if (!farmByKey(key) || key === currentFarm().key) return false;
  try {
    localStorage.setItem(FARM_STORAGE_KEY, key);
  } catch {
    return false; // can't remember the choice, so don't pretend to switch
  }
  window.location.reload();
  return true;
}

/** The fixed systems for this device's farm. Fixed for the page's life: switching reloads. */
export const FARM_SYSTEMS: CompostSystem[] = currentFarm().fixedSystems;

/** IndexedDB database for this device's farm. Eudaimonia keeps the original database. */
export function farmDbName(): string {
  const farm = currentFarm();
  return farm.key === DEFAULT_FARM_KEY ? 'compost-monitor' : `compost-monitor-${farm.key}`;
}

function isFunctionCall(input: RequestInfo | URL): boolean {
  const raw = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
  try {
    const url = new URL(raw, window.location.origin);
    return url.origin === window.location.origin && url.pathname.startsWith('/.netlify/functions/');
  } catch {
    return false;
  }
}

let fetchInstalled = false;

/**
 * Add `X-Farm` to every call to this app's Netlify functions, wherever in the app it's made.
 * Does nothing before multi-farm is live, so requests are byte-for-byte what they were.
 */
export function installFarmFetch(): void {
  if (fetchInstalled || !multiFarmLive()) return;
  fetchInstalled = true;
  const farmKey = currentFarm().key;
  const original = window.fetch.bind(window);
  window.fetch = (input: RequestInfo | URL, init?: RequestInit) => {
    if (!isFunctionCall(input)) return original(input, init);
    const headers = new Headers(init?.headers ?? (input instanceof Request ? input.headers : undefined));
    headers.set('X-Farm', farmKey);
    return original(input, { ...init, headers });
  };
}

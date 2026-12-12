// Which farm this device is working for. See docs/multi-farm-plan.md.
//
// Each farm has its own spreadsheet and Drive folder on the server. The device says which farm
// it is with an `X-Farm` header on every /.netlify/functions/ call (installFarmFetch), and keeps
// that farm's local data in its own IndexedDB database, so switching farms can't mix one farm's
// entries, builds or unsent sync queue into the other's.
//
// MULTI_FARM_LIVE switches all of it on (2026-12-12). With it off the app behaves as it did
// before multi-farm: no header (the server treats that as Eudaimonia and shows every farm's
// bins), the original database, and the "Which farm are you at?" chips only filter the bin
// lists. With it off, localStorage `compost_multifarm` = `1` turns it on for one device.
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
  /**
   * SHA-256 of this farm's sign-in password (scripts/hash-password.mjs makes one). The farm
   * password signs a device in to that farm only. Eudaimonia's is the staff password: it signs
   * in to Eudaimonia and can switch to any farm. Absent = no one can sign in to this farm yet.
   * Like the old single password, this only keeps casual visitors out: the hashes ship in the
   * app and the server doesn't check who is calling.
   */
  passwordHash?: string;
}

export const FARMS: FarmConfig[] = [
  {
    key: 'eudaimonia',
    name: 'Eudaimonia',
    fixedSystems: COMPOST_SYSTEMS,
    passwordHash: 'ec407bb3b370f28fe7f90a00bc3ab642e0434bae596019039e29aee8bb005d33',
  },
  {
    key: 'kahu-glen',
    name: 'Kahu Glen',
    fixedSystems: [],
    // Paraite Road, RD 3: the Paraite locality centre (same point as the collector app's
    // coordinates.json farm:3), close enough for weather.
    location: { lat: -39.044, lng: 174.154 },
    passwordHash: 'fe13b2411dea8cd2a14f07e12a731a9f605e303a870f5b0ed869a43d2156ac8a',
  },
];

/** On since 2026-12-12, when Kahu Glen's spreadsheet and Drive folder were set up on Netlify. */
export const MULTI_FARM_LIVE = true;

const DEFAULT_FARM_KEY = 'eudaimonia';
const FARM_STORAGE_KEY = 'compost_farm';
const LIVE_OVERRIDE_KEY = 'compost_multifarm';
/** Which farms this device may use: 'all' (staff), or one farm key (that farm's password). */
const ACCESS_STORAGE_KEY = 'compost_access';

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
  // A device signed in with a farm password stays on that farm whatever else is stored.
  const locked = farmByKey(readStorage(ACCESS_STORAGE_KEY));
  if (locked) return locked;
  return farmByKey(readStorage(FARM_STORAGE_KEY)) ?? farmByKey(DEFAULT_FARM_KEY)!;
}

/**
 * Whether this device may switch farms. Devices signed in before per-farm passwords existed
 * have no access record: they used the staff password, so they count as staff.
 */
export function canSwitchFarms(): boolean {
  const access = readStorage(ACCESS_STORAGE_KEY);
  return !access || access === 'all';
}

/**
 * The farm a password signs in to, or null. Before multi-farm is live only the staff
 * (Eudaimonia) password works: a Kahu Glen sign-in then would put readings in Eudaimonia's sheet.
 */
export function farmForPasswordHash(hash: string): FarmConfig | null {
  const farm = FARMS.find(f => f.passwordHash && f.passwordHash === hash);
  if (!farm) return null;
  if (!multiFarmLive() && farm.key !== DEFAULT_FARM_KEY) return null;
  return farm;
}

/**
 * Record a sign-in. The staff password keeps the farm the device was already on (it can
 * switch); a farm password locks the device to that farm. Returns true when the farm changed,
 * in which case the caller must reload so the database and request tagging follow it.
 */
export function signInToFarm(farm: FarmConfig): boolean {
  const staff = farm.key === DEFAULT_FARM_KEY;
  const before = currentFarm().key;
  try {
    localStorage.setItem(ACCESS_STORAGE_KEY, staff ? 'all' : farm.key);
    if (!staff) localStorage.setItem(FARM_STORAGE_KEY, farm.key);
  } catch {
    // Private mode etc.: the sign-in still works for this visit, on the current farm.
  }
  return currentFarm().key !== before;
}

/**
 * Switch this device to another farm. Reloads the app, because the local database, the fixed
 * systems and everything loaded from the server belong to the farm. Returns false when nothing
 * changed, including on a device locked to its farm by a farm password.
 */
export function switchFarm(key: string): boolean {
  if (!canSwitchFarms() || !farmByKey(key) || key === currentFarm().key) return false;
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

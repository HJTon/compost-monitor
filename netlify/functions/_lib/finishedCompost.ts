// Finished-compost tally: an estimate of how much compost the piles past hot composting hold.
//
// A pile's footprint doesn't change as it shrinks, so final volume = footprint x last recorded
// height. Footprint comes from Build Info dimensions (or width/length columns in the pile's own
// tab); height from the pile tab's Height column. Where either is missing we use the average of
// the same build type (else of all finished piles) and count that pile as estimated.
//
// Height clean-up, from the readings actually in the sheets (Dec 2026):
//  - 201-2000 is read as millimetres (610 -> 61 cm): a few readings were typed in mm.
//  - a last reading under 15 cm is skipped (Batch 2's 10 cm after 18 cm looks like a pile that
//    was being emptied, not one that shrank 80%); the reading before it is used.

type Row = string[];

export interface PileTabData {
  /** Heights in cm, oldest first, already cleaned. */
  heights: number[];
  /** Footprint in m² from the tab's own Width/Length columns, if it has them. */
  footprintM2: number | null;
}

export interface FinishedPile {
  pile: string;
  phase: 'maturation' | 'grow';
  buildType: string;
  footprintM2: number;
  heightCm: number;
  m3: number;
  footprintEstimated: boolean;
  heightEstimated: boolean;
}

export interface FinishedCompostTally {
  piles: number; // piles past hot composting
  inUse: number; // grow phase: finished compost in use
  maturing: number;
  m3: number; // estimated total volume
  measuredPiles: number; // piles with both footprint and height recorded
  measuredM3: number; // volume from those piles alone
  list: FinishedPile[];
}

const MIN_FINAL_CM = 15;

function cleanHeight(v: number): number | null {
  if (!Number.isFinite(v) || v <= 0) return null;
  if (v > 200 && v <= 2000) v = v / 10; // typed in millimetres
  return v >= 5 && v <= 200 ? v : null;
}

const isDate = (s: string) => /^\d{1,2}\/\d{1,2}\/\d{4}|^\d{4}-\d{2}-\d{2}/.test(s.trim());

/** Heights and any footprint from one pile tab. */
export function pileTabData(rows: Row[]): PileTabData {
  let hi = -1;
  for (let i = 0; i < Math.min(5, rows.length); i++) {
    const h = (rows[i] || []).map((c) => String(c ?? '').toLowerCase().trim());
    if (h.some((c) => c.startsWith('date')) && h.some((c) => c.includes('peak') || c.includes('averag'))) { hi = i; break; }
  }
  if (hi < 0) return { heights: [], footprintM2: null };
  const h = rows[hi].map((c) => String(c ?? '').toLowerCase().trim());
  const hc = h.findIndex((c) => c.includes('height'));
  const wc = h.findIndex((c) => c.includes('width'));
  const lc = h.findIndex((c) => c.includes('length') || c.includes('lenth'));
  const heights: number[] = [];
  let footprintM2: number | null = null;
  for (const r of rows.slice(hi + 1)) {
    const w = wc >= 0 ? parseFloat(r[wc]) : NaN;
    const l = lc >= 0 ? parseFloat(r[lc]) : NaN;
    if (w > 0 && l > 0 && w < 1000 && l < 1000) footprintM2 = (w * l) / 10000; // latest wins
    if (hc < 0 || !isDate(String(r[0] ?? ''))) continue; // the undated metadata row is the build height
    const v = cleanHeight(parseFloat(r[hc]));
    if (v !== null) heights.push(v);
  }
  return { heights, footprintM2 };
}

/** Footprint in m² from a Build Info dimensions JSON string. */
export function footprintFromDimensions(json: string | undefined): number | null {
  if (!json) return null;
  try {
    const d = JSON.parse(json) as { shape?: string; lengthCm?: number; widthCm?: number; diameterCm?: number };
    if (d.shape === 'cylinder' && d.diameterCm && d.diameterCm > 0) return (Math.PI * (d.diameterCm / 2) ** 2) / 10000;
    if (d.lengthCm && d.widthCm && d.lengthCm > 0 && d.widthCm > 0) return (d.lengthCm * d.widthCm) / 10000;
  } catch { /* invalid JSON: treat as missing */ }
  return null;
}

/** Last usable height: the newest reading, skipping a final one under MIN_FINAL_CM. */
function finalHeight(heights: number[]): number | null {
  for (let i = heights.length - 1; i >= 0; i--) if (heights[i] >= MIN_FINAL_CM) return heights[i];
  return null;
}

const avg = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);

export function tallyFinishedCompost(
  piles: { pile: string; phase: 'maturation' | 'grow'; buildType: string; dimensionsJson?: string; tab?: PileTabData }[],
): FinishedCompostTally {
  const base = piles.map((p) => ({
    ...p,
    fp: footprintFromDimensions(p.dimensionsJson) ?? p.tab?.footprintM2 ?? null,
    ht: finalHeight(p.tab?.heights ?? []),
  }));
  const byType = (key: 'fp' | 'ht', type: string) => avg(base.filter((b) => b.buildType === type && b[key] != null).map((b) => b[key] as number));
  const overall = (key: 'fp' | 'ht') => avg(base.filter((b) => b[key] != null).map((b) => b[key] as number));

  const list: FinishedPile[] = base.map((b) => {
    const fp = b.fp ?? (b.buildType ? byType('fp', b.buildType) : null) ?? overall('fp') ?? 1;
    const ht = b.ht ?? (b.buildType ? byType('ht', b.buildType) : null) ?? overall('ht') ?? 40;
    return {
      pile: b.pile, phase: b.phase, buildType: b.buildType,
      footprintM2: Math.round(fp * 1000) / 1000, heightCm: Math.round(ht),
      m3: Math.round(fp * (ht / 100) * 100) / 100,
      footprintEstimated: b.fp == null, heightEstimated: b.ht == null,
    };
  });
  const measured = list.filter((p) => !p.footprintEstimated && !p.heightEstimated);
  const sum = (xs: FinishedPile[]) => Math.round(xs.reduce((a, p) => a + p.m3, 0) * 10) / 10;
  return {
    piles: list.length,
    inUse: list.filter((p) => p.phase === 'grow').length,
    maturing: list.filter((p) => p.phase === 'maturation').length,
    m3: sum(list),
    measuredPiles: measured.length,
    measuredM3: sum(measured),
    list,
  };
}

/** Phase per system from the Build Phases tab (first row per system wins, blank = thermophilic). */
export function phasesFromTab(rows: Row[]): Map<string, string> {
  const m = new Map<string, string>();
  for (const r of rows.slice(1)) {
    const sys = String(r?.[0] ?? '').trim();
    if (!sys || m.has(sys)) continue;
    m.set(sys, String(r?.[1] ?? '').trim().toLowerCase() || 'thermophilic');
  }
  return m;
}

/** Build type + dimensions per system from the Build Info tab (first row per system wins). */
export function buildInfoFromTab(rows: Row[]): Map<string, { buildType: string; dimensionsJson?: string }> {
  const m = new Map<string, { buildType: string; dimensionsJson?: string }>();
  for (const r of rows.slice(1)) {
    const sys = String(r?.[0] ?? '').trim();
    if (!sys || m.has(sys)) continue;
    m.set(sys, { buildType: String(r?.[3] ?? '').trim(), dimensionsJson: String(r?.[6] ?? '').trim() || undefined });
  }
  return m;
}

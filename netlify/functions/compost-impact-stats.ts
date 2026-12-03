import { google } from 'googleapis';
import { type FinishedCompostTally, type FinishedPile, buildInfoFromTab, phasesFromTab, pileTabData, tallyFinishedCompost } from './_lib/finishedCompost';

// PUBLIC, read-only: headline monitoring figures for the /impact page and its embeddable
// counters. Totals only: how many piles have been monitored, how many daily check-ins and
// probe temperatures are logged, and how many piles reached the pathogen-kill threshold
// (peak >= 131°F / 55°C on 3 readings in a row, the same rule as Compare and Turning beta).
//
// Reads every build tab of every farm spreadsheet that is configured, in one batchGet per
// farm, and is CDN-cached for 10 minutes so the public page can't strain the Sheets quota.

const KILL_TEMP_F = 131;
const KILL_DAYS_REQUIRED = 3;
const FARM_SHEET_ENVS = ['COMPOST_SPREADSHEET_ID', 'COMPOST_SPREADSHEET_ID_KAHU_GLEN'];

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
};

type Row = string[];

function normaliseDate(raw: string): string | null {
  const v = (raw || '').trim();
  if (/^\d{4}-\d{2}-\d{2}/.test(v)) return v.slice(0, 10);
  const m = v.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/);
  return m ? `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}` : null;
}

const num = (v: string | undefined): number | null => {
  const n = parseFloat(String(v ?? '').trim());
  return Number.isFinite(n) && n > 0 && n < 250 ? n : null; // drop blanks and obvious typos
};

export interface BuildStats { readings: number; probes: number; killMet: boolean; maxPeakF: number | null; first: string | null; last: string | null }

/** Stats for one build tab, or null if the tab isn't a build sheet. */
export function buildStats(rows: Row[]): BuildStats | null {
  let hi = -1;
  for (let i = 0; i < Math.min(5, rows.length); i++) {
    const h = (rows[i] || []).map((c) => String(c ?? '').toLowerCase().trim());
    if (h.some((c) => c.startsWith('date')) && h.some((c) => c.includes('peak') || c.includes('averag'))) { hi = i; break; }
  }
  if (hi < 0) return null;
  const h = rows[hi].map((c) => String(c ?? '').toLowerCase().trim());
  const avgCol = h.findIndex((c) => c.includes('averag'));
  const peakCol = h.findIndex((c) => c.includes('peak'));
  const probeEnd = avgCol > 7 ? avgCol : peakCol > 7 ? peakCol : 16; // probes sit in H.. up to Average

  const entries: { date: string; peak: number; probes: number }[] = [];
  for (const r of rows.slice(hi + 1)) {
    const date = normaliseDate(r[0] ?? '');
    if (!date || date < '2020-01-01') continue; // a mistyped year (e.g. 1900) would skew "since"
    const probes: number[] = [];
    for (let c = 7; c < probeEnd; c++) { const v = num(r[c]); if (v !== null) probes.push(v); }
    if (!probes.length) continue;
    const peak = (peakCol >= 0 ? num(r[peakCol]) : null) ?? Math.max(...probes);
    entries.push({ date, peak, probes: probes.length });
  }
  if (!entries.length) return { readings: 0, probes: 0, killMet: false, maxPeakF: null, first: null, last: null };
  entries.sort((a, b) => a.date.localeCompare(b.date));
  let run = 0, longest = 0, maxPeak = 0, probes = 0;
  for (const e of entries) {
    run = e.peak >= KILL_TEMP_F ? run + 1 : 0;
    longest = Math.max(longest, run);
    maxPeak = Math.max(maxPeak, e.peak);
    probes += e.probes;
  }
  return {
    readings: entries.length, probes, killMet: longest >= KILL_DAYS_REQUIRED,
    maxPeakF: maxPeak, first: entries[0].date, last: entries[entries.length - 1].date,
  };
}

function sheetsClient() {
  const credentials = JSON.parse(process.env.GOOGLE_SERVICE_ACCOUNT_KEY || '{}');
  const auth = new google.auth.GoogleAuth({ credentials, scopes: ['https://www.googleapis.com/auth/spreadsheets.readonly'] });
  return google.sheets({ version: 'v4', auth });
}

function json(body: unknown, status: number, cache: Record<string, string> = { 'Cache-Control': 'no-store' }) {
  return new Response(JSON.stringify(body), { status, headers: { ...CORS, 'Content-Type': 'application/json', ...cache } });
}

export default async (request: Request) => {
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
  if (request.method !== 'GET') return json({ error: 'Method not allowed' }, 405);
  try {
    const sheets = sheetsClient();
    const ids = FARM_SHEET_ENVS.map((k) => process.env[k]).filter((v): v is string => !!v);
    if (!ids.length) return json({ error: 'Server misconfigured' }, 500);

    const tot = { piles: 0, readings: 0, probes: 0, killMet: 0, maxPeakF: 0, first: null as string | null, last: null as string | null };
    let farmsRead = 0;
    const finished: FinishedPile[] = [];
    for (const spreadsheetId of ids) {
      let valueRanges;
      let tabs: string[] = [];
      try {
        const meta = await sheets.spreadsheets.get({ spreadsheetId, fields: 'sheets.properties.title' });
        tabs = (meta.data.sheets ?? []).map((s) => s.properties?.title ?? '').filter(Boolean);
        if (!tabs.length) continue;
        const res = await sheets.spreadsheets.values.batchGet({ spreadsheetId, ranges: tabs.map((t) => `'${t.replace(/'/g, "''")}'!A1:AZ`) });
        valueRanges = res.data.valueRanges ?? [];
        farmsRead++;
      } catch (e) {
        // One farm's sheet being unreadable (not set up yet, not shared) shouldn't hide the others.
        console.error('compost-impact-stats: a farm sheet could not be read', e instanceof Error ? e.message : e);
        continue;
      }
      const byTab = new Map(tabs.map((t, i) => [t.trim(), (valueRanges[i]?.values as Row[]) ?? []]));
      // Finished compost (per farm, since two farms may each have a "Pile 1").
      const phases = phasesFromTab(byTab.get('Build Phases') ?? []);
      const info = buildInfoFromTab(byTab.get('Build Info') ?? []);
      const done = [...phases].filter(([, ph]) => ph === 'maturation' || ph === 'grow').map(([pile, ph]) => {
        const rows = byTab.get(pile) ?? [...byTab].find(([t]) => t.toLowerCase() === pile.toLowerCase())?.[1];
        return { pile, phase: ph as 'maturation' | 'grow', buildType: info.get(pile)?.buildType ?? '', dimensionsJson: info.get(pile)?.dimensionsJson, tab: rows ? pileTabData(rows) : undefined };
      });
      finished.push(...tallyFinishedCompost(done).list);

      for (const vr of valueRanges) {
        const s = buildStats((vr.values as Row[]) ?? []);
        if (!s || !s.readings) continue;
        tot.piles++;
        tot.readings += s.readings;
        tot.probes += s.probes;
        if (s.killMet) tot.killMet++;
        if (s.maxPeakF && s.maxPeakF > tot.maxPeakF) tot.maxPeakF = s.maxPeakF;
        if (s.first && (!tot.first || s.first < tot.first)) tot.first = s.first;
        if (s.last && (!tot.last || s.last > tot.last)) tot.last = s.last;
      }
    }
    if (!farmsRead) return json({ error: 'No farm sheets could be read' }, 500);
    const measured = finished.filter((p) => !p.footprintEstimated && !p.heightEstimated);
    const r1 = (n: number) => Math.round(n * 10) / 10;
    const finishedCompost: FinishedCompostTally = {
      piles: finished.length,
      inUse: finished.filter((p) => p.phase === 'grow').length,
      maturing: finished.filter((p) => p.phase === 'maturation').length,
      m3: r1(finished.reduce((a, p) => a + p.m3, 0)),
      measuredPiles: measured.length,
      measuredM3: r1(measured.reduce((a, p) => a + p.m3, 0)),
      list: finished,
    };
    return json({
      pilesMonitored: tot.piles,
      dailyReadings: tot.readings,
      probeReadings: tot.probes,
      pilesReachedKill: tot.killMet,
      killRule: { tempF: KILL_TEMP_F, tempC: 55, readingsInARow: KILL_DAYS_REQUIRED },
      hottestF: tot.maxPeakF || null,
      firstReading: tot.first,
      latestReading: tot.last,
      finishedCompost,
      generatedAt: new Date().toISOString(),
    }, 200, { 'Cache-Control': 'public, max-age=300', 'Netlify-CDN-Cache-Control': 'public, s-maxage=600, stale-while-revalidate=1800' });
  } catch (e) {
    console.error('compost-impact-stats failed:', e);
    return json({ error: 'Failed to build stats' }, 500);
  }
};

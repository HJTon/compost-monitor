import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { FlaskConical } from 'lucide-react';
import { Header } from '@/components/Header';
import { useCompost } from '@/contexts/CompostContext';
import {
  KILL_TEMP_F, KILL_DAYS_REQUIRED, TURN_TIERS, TURN_TRIAL_FROM,
  turnTierReadings, turningGuide, fToC,
} from '@/utils/config';
import type { TurningGuide } from '@/utils/config';
import type { CompostSystem } from '@/types';

/**
 * BETA — Soil Food Web turning guide (Caroline, 2026-11-27).
 *
 * A separate test page: only piles built on/after TURN_TRIAL_FROM appear here.
 * Nothing on this page changes the kill-cycle baseline (55°C × 3 days, peak)
 * that every other page uses for all systems.
 */

interface SheetEntry {
  date: string;
  average: number | null;
  peak: number | null;
  turn?: boolean;
}

interface BuildResult {
  guide: TurningGuide;
  lastTurnDate: string | null;
  turns: number;
  baselineMet: boolean;
  readings: number;
}

const days = (n: number) => `${n} day${n !== 1 ? 's' : ''}`;

function formatIsoDate(iso: string): string {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString('en-NZ', { day: 'numeric', month: 'short', year: 'numeric' });
}

function analyse(entries: SheetEntry[]): BuildResult {
  let run = 0, longest = 0, turns = 0;
  let lastTurnDate: string | null = null;
  for (const e of entries) {
    run = e.peak !== null && e.peak >= KILL_TEMP_F ? run + 1 : 0;
    longest = Math.max(longest, run);
    if (e.turn) { turns++; lastTurnDate = e.date; }
  }
  return {
    guide: turningGuide(entries),
    lastTurnDate,
    turns,
    baselineMet: longest >= KILL_DAYS_REQUIRED,
    readings: entries.length,
  };
}

function GuideCard({ system, result, useCelsius }: {
  system: CompostSystem; result?: BuildResult | 'error'; useCelsius: boolean;
}) {
  const navigate = useNavigate();
  const tierTemp = (t: { minF: number; minC: number }) => useCelsius ? `${t.minC}°C` : `${t.minF}°F`;
  const base = TURN_TIERS[TURN_TIERS.length - 1];

  let tone = 'border-gray-100';
  let msg = 'Loading…';
  let sub = '';
  if (result === 'error') {
    msg = 'Could not load readings';
  } else if (result) {
    const g = result.guide;
    const avgTxt = g.latestAvgF === null ? '—'
      : useCelsius ? `${fToC(g.latestAvgF).toFixed(1)}°C` : `${Math.round(g.latestAvgF)}°F`;
    tone = 'border-amber-200 bg-amber-50/40';
    if (g.ready) {
      tone = 'border-green-200 bg-green-50/60';
      msg = g.ready.hours === 0
        ? `OK to turn: average reached ${tierTemp(g.ready)}`
        : `OK to turn: average held ${tierTemp(g.ready)}+ for ${days(turnTierReadings(g.ready.hours))}`;
    } else if (g.latestAvgF === null) {
      tone = 'border-gray-100';
      msg = g.sinceTurn ? 'No average reading since the last turn yet' : 'No average readings yet';
    } else if (!g.band) {
      if (g.sinceTurn) tone = 'border-red-200 bg-red-50/60';
      msg = g.sinceTurn
        ? `Average ${avgTxt}: not back to ${tierTemp(base)} since the last turn (should be within 24 hours)`
        : `Average ${avgTxt}: below ${tierTemp(base)}, turning clock not started`;
    } else {
      msg = `Average ${avgTxt}: ${g.streakAtBand} of ${days(g.needAtBand)} at ${tierTemp(g.band)}+ before turning`;
    }
    sub = [
      result.lastTurnDate ? `Last turn ${result.lastTurnDate} · ${result.turns} turn${result.turns !== 1 ? 's' : ''}` : 'No turn logged yet',
      `${days(g.readingsSinceTurn)} of readings ${g.sinceTurn ? 'since that turn' : 'so far'}`,
      `Baseline kill cycle (55°C × 3 days): ${result.baselineMet ? 'met' : 'not yet'}`,
    ].join(' · ');
  }

  return (
    <button
      onClick={() => navigate(`/analyse/${system.id}`)}
      className={`w-full text-left bg-white rounded-xl p-4 shadow-sm border ${tone} active:scale-[0.99] transition-transform`}
    >
      <div className="flex items-baseline justify-between gap-2">
        <div className="font-semibold text-gray-900">{system.name}</div>
        <div className="text-xs text-gray-400 shrink-0">
          Built {system.buildDate ? formatIsoDate(system.buildDate) : '—'}
        </div>
      </div>
      <div className="mt-1 text-sm font-medium text-gray-800">{msg}</div>
      {sub && <div className="mt-1 text-xs text-gray-500 leading-snug">{sub}</div>}
    </button>
  );
}

export function TurningBetaPage() {
  const navigate = useNavigate();
  const { allSystems, settings } = useCompost();
  const [useCelsius, setUseCelsius] = useState(true);
  const [results, setResults] = useState<Record<string, BuildResult | 'error'>>({});

  // Only piles built on/after the trial start date — never historical builds.
  const builds = useMemo(
    () => allSystems
      .filter(s => !!s.buildDate && s.buildDate >= TURN_TRIAL_FROM && settings.activeSystems.includes(s.id))
      .sort((a, b) => (b.buildDate || '').localeCompare(a.buildDate || '')),
    [allSystems, settings.activeSystems],
  );

  useEffect(() => {
    const ac = new AbortController();
    for (const s of builds) {
      fetch(`/.netlify/functions/compost-sheets-history?tab=${encodeURIComponent(s.sheetTab)}&limit=365`, { signal: ac.signal })
        .then(r => (r.ok ? r.json() : Promise.reject(new Error(`HTTP ${r.status}`))))
        .then((data: { entries?: SheetEntry[] }) => {
          setResults(prev => ({ ...prev, [s.id]: analyse(data.entries || []) }));
        })
        .catch(err => {
          if (ac.signal.aborted) return;
          console.warn('[TurningBeta] history failed for', s.name, err);
          setResults(prev => ({ ...prev, [s.id]: 'error' }));
        });
    }
    return () => ac.abort();
  }, [builds]);

  const tierTemp = (t: { minF: number; minC: number }) => useCelsius ? `${t.minC}°C` : `${t.minF}°F`;

  return (
    <div className="min-h-screen bg-green-50/50 pb-8">
      <Header title="Turning guide (beta)" showBack onBack={() => navigate('/analyse')} />

      <div className="p-4 space-y-3">
        <div className="bg-white rounded-xl p-4 shadow-sm border border-amber-200">
          <div className="flex items-center gap-2 text-amber-700 text-xs font-semibold uppercase tracking-wide">
            <FlaskConical size={14} /> Beta trial · Soil Food Web turning guide
          </div>
          <p className="mt-2 text-sm text-gray-700 leading-snug">
            Minimum time the <strong>average</strong> pile temperature must hold before turning,
            counted from the last logged turn:
          </p>
          <ul className="mt-2 text-sm text-gray-700 space-y-0.5">
            {TURN_TIERS.slice().reverse().map(t => (
              <li key={t.minF}>
                {tierTemp(t)}+ → {t.hours === 0 ? 'now' : `${t.hours} h`}
                <span className="text-gray-400"> ({days(turnTierReadings(t.hours))} of daily readings)</span>
              </li>
            ))}
          </ul>
          <p className="mt-2 text-xs text-gray-500 leading-snug">
            Only piles built from {formatIsoDate(TURN_TRIAL_FROM)} are shown. The kill-cycle baseline
            (55°C for 3 days) used everywhere else in the app is not changed by this page.
          </p>
          <button
            onClick={() => setUseCelsius(c => !c)}
            className="mt-2 text-xs text-green-700 underline"
          >
            Show in {useCelsius ? '°F' : '°C'}
          </button>
        </div>

        {builds.length === 0 ? (
          <div className="bg-white rounded-xl p-4 shadow-sm border border-gray-100 text-sm text-gray-500">
            No piles built since {formatIsoDate(TURN_TRIAL_FROM)} yet. New builds appear here once
            their build date is set.
          </div>
        ) : (
          builds.map(s => (
            <GuideCard key={s.id} system={s} result={results[s.id]} useCelsius={useCelsius} />
          ))
        )}
      </div>
    </div>
  );
}

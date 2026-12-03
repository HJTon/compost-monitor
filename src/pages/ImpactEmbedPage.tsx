import { useEffect, useRef, useState } from 'react';
import { CountUp } from '@/components/ImpactParts';
import {
  type ImpactStats, type NetworkImpact, fetchImpactStats, fetchNetworkImpact, fmt1, fmtDate, fmtInt, fmtTonnesRange, ourCo2e, sinceLabel,
} from '@/utils/impactReport';
import { CAR_KG_CO2E_PER_KM } from '@/utils/funUnits';

// Embeddable live counters for other websites, e.g.
//   <iframe src="https://compostmonitor.netlify.app/impact/embed" width="100%" height="420" style="border:0" title="Green Loop impact"></iframe>
// Add this after the iframe so it grows to fit (the counters post their height to the host page):
//   <script>addEventListener('message',function(e){if(e.origin==='https://compostmonitor.netlify.app'&&e.data&&e.data.type==='green-loop-impact-height'){document.getElementById('green-loop-impact').style.height=e.data.height+'px'}})</script>
// with id="green-loop-impact" on the iframe.
// ?theme=green gives a green background with white text (default: white card).
// Refreshes itself every 15 minutes, so a page left open stays current.

const REFRESH_MS = 15 * 60 * 1000;

interface Counter { key: string; label: string; to: number; format: (n: number) => string; source: string }

export function ImpactEmbedPage() {
  const green = new URLSearchParams(location.search).get('theme') === 'green';
  const [net, setNet] = useState<NetworkImpact | null>(null);
  const [stats, setStats] = useState<ImpactStats | null>(null);
  const [failed, setFailed] = useState(false);
  const content = useRef<HTMLDivElement>(null);

  // Tell the host page how tall we are, so its iframe can fit us with no scrollbar.
  useEffect(() => {
    const el = content.current;
    if (!el || window.parent === window) return;
    const post = () => window.parent.postMessage({ type: 'green-loop-impact-height', height: Math.ceil(el.getBoundingClientRect().height) }, '*');
    const ro = new ResizeObserver(post);
    ro.observe(el);
    post();
    return () => ro.disconnect();
  }, [net]);

  useEffect(() => {
    let ac = new AbortController();
    const load = () => {
      fetchNetworkImpact(ac.signal).then((r) => { if (r.status === 'ok') setNet(r.report); else setFailed(true); });
      fetchImpactStats(ac.signal).then((s) => { if (s) setStats(s); });
    };
    load();
    const id = setInterval(() => { ac.abort(); ac = new AbortController(); load(); }, REFRESH_MS);
    return () => { clearInterval(id); ac.abort(); };
  }, []);

  const shell = green ? 'bg-green-primary text-white' : 'bg-white text-gray-800';
  const muted = green ? 'text-white/70' : 'text-gray-500';
  const faint = green ? 'text-white/50' : 'text-gray-400';
  const big = green ? 'text-white' : 'text-green-primary';
  const box = green ? 'bg-white/10' : 'bg-green-50';

  if (!net) {
    return (
      <div className={`min-h-screen p-4 font-sans ${shell}`}>
        <p className={`text-sm ${muted}`}>{failed ? 'Green Loop impact figures are unavailable right now.' : 'Loading Green Loop impact…'}</p>
      </div>
    );
  }

  const t = net.totals;
  const since = sinceLabel(net.firstCollection);
  const lo = t.co2eVsLandfillKg;
  const hi = ourCo2e(t);
  const counters: Counter[] = [
    { key: 'waste', label: 'Food waste kept out of landfill', to: t.kg, format: (k) => `${fmt1(k / 1000)} t`, source: `${since} · collection records` },
    { key: 'co2', label: 'Emissions avoided (CO₂e)', to: 1, format: (p) => fmtTonnesRange(lo * p, hi * p), source: `${since} · MfE emission factors` },
    { key: 'km', label: 'Petrol-car kilometres that equals', to: 1, format: (p) => `${fmtInt(Math.round((lo * p) / CAR_KG_CO2E_PER_KM / 1000) * 1000)}–${fmtInt(Math.round((hi * p) / CAR_KG_CO2E_PER_KM / 1000) * 1000)} km`, source: `at ${CAR_KG_CO2E_PER_KM} kg CO₂e per km` },
    { key: 'biz', label: 'Taranaki businesses taking part', to: net.network.businesses, format: fmtInt, source: `${fmtInt(t.pickups)} collections · ${since.toLowerCase()}` },
  ];
  if (stats && stats.pilesMonitored > 0) {
    counters.push(
      { key: 'kill', label: `Compost piles that reached ${stats.killRule.tempC}°C for ${stats.killRule.readingsInARow} readings in a row`, to: stats.pilesReachedKill, format: (x) => `${fmtInt(x)} of ${fmtInt(stats.pilesMonitored)}`, source: `${sinceLabel(stats.firstReading)} · probe readings` },
      { key: 'probes', label: 'Compost temperatures logged', to: stats.probeReadings, format: fmtInt, source: `${fmtInt(stats.dailyReadings)} pile check-ins` },
    );
    const fc = stats.finishedCompost;
    if (fc && fc.piles > 0) {
      counters.push({ key: 'compost', label: 'Finished compost made (estimate)', to: fc.m3, format: (v) => `≈ ${fmt1(v)} m³`, source: `${fc.piles} piles · ${fc.inUse} in use` });
    }
  }

  return (
    <div className={`min-h-screen font-sans ${shell}`}>
      <div ref={content} className="p-4">
      <div className="flex items-baseline justify-between gap-2 flex-wrap">
        <h1 className="font-bold text-base">Green Loop impact</h1>
        <span className={`text-[11px] ${muted}`}>
          <span className="inline-block w-1.5 h-1.5 rounded-full bg-green-400 mr-1 align-middle animate-pulse-slow" />
          Live · updated {net.latestCollection ? fmtDate(net.latestCollection) : ''}
        </span>
      </div>
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 mt-3">
        {counters.map((c) => (
          <div key={c.key} className={`rounded-xl p-3 ${box}`}>
            <p className={`text-2xl font-bold leading-tight ${big}`}><CountUp to={c.to} format={c.format} /></p>
            <p className="text-xs font-medium mt-1 leading-snug">{c.label}</p>
            <p className={`text-[10px] uppercase tracking-wide mt-1 ${faint}`}>{c.source}</p>
          </div>
        ))}
      </div>
      <p className={`text-[11px] mt-3 ${muted}`}>
        Emissions are a range: the lower figure uses NZ government factors, the higher adds our bokashi estimate.{' '}
        <a href="/impact" target="_blank" rel="noopener noreferrer" className="underline font-semibold">See the full impact report →</a>
      </p>
      </div>
    </div>
  );
}

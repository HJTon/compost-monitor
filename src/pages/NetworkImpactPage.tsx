import { useEffect, useMemo, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { BarChart, CountUp, FunPerspective, Logo, Tile } from '@/components/ImpactParts';
import {
  type ImpactStats, type NetworkImpact, DEFAULT_COMPOSTING_FACTOR, MONTH_LONG, SDG_TAGS, SDG_TITLE,
  fetchImpactStats, fetchNetworkImpact, fmt1, fmtDate, fmtInt, fmtMass, fmtTonnesRange, groupByYear, ourCo2e, sinceLabel,
} from '@/utils/impactReport';

// Public page: Green Loop's impact across every business it collects from.
// Totals only (the endpoint never returns business names), so it is safe to share widely.

type State = { status: 'loading' } | { status: 'error' } | { status: 'ok'; report: NetworkImpact };

const YEAR_START_KEY = 'impact-year-start:green-loop';
const readStart = () => { try { const v = Number(localStorage.getItem(YEAR_START_KEY)); return v >= 1 && v <= 12 ? v : 1; } catch { return 1; } };

const joinNames = (n: string[]) => (n.length <= 1 ? n[0] ?? '' : `${n.slice(0, -1).join(', ')} and ${n[n.length - 1]}`);

export function NetworkImpactPage() {
  const [state, setState] = useState<State>({ status: 'loading' });
  const [start, setStart] = useState(readStart);
  const [stats, setStats] = useState<ImpactStats | null>(null);

  useEffect(() => {
    const ac = new AbortController();
    fetchNetworkImpact(ac.signal).then((r) => { if (!ac.signal.aborted) setState(r); });
    fetchImpactStats(ac.signal).then((s) => { if (!ac.signal.aborted) setStats(s); });
    return () => ac.abort();
  }, []);

  const report = state.status === 'ok' ? state.report : null;
  const factor = report?.methodology.factors.compostingKgCo2ePerKg ?? DEFAULT_COMPOSTING_FACTOR;
  const years = useMemo(() => (report ? groupByYear(report.months, start, factor) : []), [report, start, factor]);

  const header = (title: React.ReactNode, sub?: React.ReactNode) => (
    <div className="bg-green-primary text-white px-4 pt-4 pb-6">
      <div className="max-w-3xl mx-auto flex items-center gap-4">
        <Logo className="w-16 h-16 sm:w-20 sm:h-20 ring-2 ring-white/40" />
        <div className="min-w-0">
          <p className="text-white/80 text-xs font-medium">Green Loop &middot; Sustainable Taranaki</p>
          <h1 className="font-bold text-2xl leading-tight">{title}</h1>
          {sub}
        </div>
      </div>
    </div>
  );

  if (state.status === 'loading') {
    return (
      <div className="min-h-screen bg-green-50/50">
        {header('Our impact')}
        <div className="flex justify-center py-16 text-green-primary"><Loader2 className="animate-spin" size={28} /></div>
      </div>
    );
  }
  if (state.status === 'error' || !report) {
    return (
      <div className="min-h-screen bg-green-50/50">
        {header('Our impact')}
        <div className="max-w-3xl mx-auto px-4 py-8">
          <p className="font-semibold text-gray-800">Couldn&apos;t load the figures</p>
          <p className="text-sm text-gray-600 mt-1">Something went wrong reaching the server. Please try again in a minute.</p>
          <button onClick={() => location.reload()} className="mt-4 bg-green-primary text-white font-semibold rounded-lg px-4 py-2 text-sm">Retry</button>
        </div>
      </div>
    );
  }

  const t = report.totals;
  const n = report.network;
  const f = report.methodology.factors;
  const range = report.firstCollection && report.latestCollection
    ? `${fmtDate(report.firstCollection)} – ${fmtDate(report.latestCollection)}` : '';
  const since = sinceLabel(report.firstCollection);
  const th = 'px-2 py-2 text-right font-medium first:text-left whitespace-nowrap';
  const td = 'px-2 py-1.5 text-right first:text-left tabular-nums whitespace-nowrap';

  return (
    <div className="min-h-screen bg-green-50/50 pb-10">
      {header('Our impact', (
        <>
          <p className="text-white/90 text-sm mt-0.5">Food waste kept out of landfill by {fmtInt(n.businesses)} Taranaki businesses</p>
          {range && <p className="text-white/60 text-xs mt-1">{range}</p>}
        </>
      ))}

      <div className="max-w-3xl mx-auto px-4 -mt-3 space-y-5">
        <div className="grid grid-cols-2 gap-3">
          <Tile
            label="Organic waste diverted from landfill"
            value={<CountUp to={t.kg} format={(k) => `${fmt1(k / 1000)} t`} />}
            sub={`${fmtInt(t.kg)} kg`}
            source={`${since} · collection records`}
          />
          <Tile
            label="Businesses taking part"
            value={<CountUp to={n.businesses} format={fmtInt} />}
            sub={`${fmtInt(t.pickups)} collections`}
            source={`${since} · collection records`}
          />
          <div className="col-span-2">
            <Tile
              accent
              label="Emissions avoided (CO₂e) compared with the red bin"
              value={<CountUp to={1} format={(p) => fmtTonnesRange(t.co2eVsLandfillKg * p, ourCo2e(t) * p)} />}
              sub={`At least ${fmtMass(t.co2eVsLandfillKg)} using the NZ Ministry for the Environment's official factors; up to ${fmtMass(ourCo2e(t))} counting the methane our four-week bokashi ferment keeps out of composting (Green Loop's own estimate).`}
              source={`${since} · MfE emission factors`}
            />
          </div>
          <Tile
            label="Volume collected"
            value={<CountUp to={t.litres} format={(l) => `${fmtInt(l)} L`} />}
            sub={`${fmtInt(t.bins)} wheelie bins, ${fmtInt(t.buckets)} buckets`}
            source={`${since} · collection records`}
          />
          <Tile
            label="Compost piles built"
            value={<CountUp to={n.piles} format={fmtInt} />}
            sub={n.farms.length ? `at ${joinNames(n.farms)}` : undefined}
            source={`${since} · farm bin records`}
          />
        </div>

        {stats && stats.pilesMonitored > 0 && (
          <section>
            <h2 className="font-semibold text-gray-800 px-1">Monitoring the compost</h2>
            <p className="text-xs text-gray-500 px-1 mb-2">
              Every pile is temperature-checked with probes in the Compost Monitor app, so we can show it got hot enough to kill weed seeds and pathogens.
            </p>
            <div className="grid grid-cols-2 gap-3">
              <Tile
                label={`Piles that reached ${stats.killRule.tempC}°C for ${stats.killRule.readingsInARow} readings in a row`}
                value={<CountUp to={stats.pilesReachedKill} format={(x) => `${fmtInt(x)} of ${fmtInt(stats.pilesMonitored)}`} />}
                sub="Piles still heating up aren't counted until they get there."
                source={`${sinceLabel(stats.firstReading)} · probe readings`}
              />
              <Tile
                label="Probe temperatures logged"
                value={<CountUp to={stats.probeReadings} format={fmtInt} />}
                sub={`across ${fmtInt(stats.dailyReadings)} pile check-ins`}
                source={`${sinceLabel(stats.firstReading)} · Compost Monitor`}
              />
              {stats.finishedCompost && stats.finishedCompost.piles > 0 && (
                <div className="col-span-2">
                  <Tile
                    accent
                    label="Finished compost made (estimate)"
                    value={<CountUp to={stats.finishedCompost.m3} format={(v) => `≈ ${fmt1(v)} m³`} />}
                    sub={`From ${fmtInt(stats.finishedCompost.piles)} piles past hot composting: ${fmtInt(stats.finishedCompost.inUse)} in use, ${fmtInt(stats.finishedCompost.maturing)} still maturing. About ${fmtInt(stats.finishedCompost.m3 * 1000 / 120)} wheelie bins' worth. ${fmt1(stats.finishedCompost.measuredM3)} m³ is from ${fmtInt(stats.finishedCompost.measuredPiles)} fully measured piles; the rest is estimated from similar builds.`}
                    source="pile footprint × last measured height"
                  />
                </div>
              )}
            </div>
          </section>
        )}

        <FunPerspective kg={t.kg} co2eKg={[t.co2eVsLandfillKg, ourCo2e(t)]} kgPerFullBin={report.methodology.kgPerFullBin} who="Green Loop's impact" />

        <section className="bg-white rounded-2xl border border-gray-200 p-4">
          <div className="flex items-center justify-between gap-2 flex-wrap mb-2">
            <h2 className="font-semibold text-gray-800">By year</h2>
            <label className="text-xs text-gray-500 flex items-center gap-1.5">
              Year starts in
              <select
                value={start}
                onChange={(e) => { const m = Number(e.target.value); setStart(m); try { localStorage.setItem(YEAR_START_KEY, String(m)); } catch { /* not remembered */ } }}
                className="border border-gray-300 rounded-md px-1.5 py-1 text-xs text-gray-800 bg-white"
              >
                {MONTH_LONG.map((m, i) => <option key={m} value={i + 1}>{m}</option>)}
              </select>
            </label>
          </div>
          <div className="overflow-x-auto -mx-1">
            <table className="w-full text-xs">
              <thead><tr className="text-gray-500 border-b border-gray-200">
                <th className={th}>Year</th><th className={th}>Collections</th><th className={th}>Litres</th><th className={th}>Kg diverted</th><th className={th}>CO&#8322;e avoided (kg)*</th>
              </tr></thead>
              <tbody>
                {years.map((g) => (
                  <tr key={g.startYear} className="border-b border-gray-100 last:border-0">
                    <td className={`${td} font-medium text-gray-800`}>{g.label}</td><td className={td}>{fmtInt(g.pickups)}</td><td className={td}>{fmtInt(g.litres)}</td><td className={td}>{fmtInt(g.kg)}</td><td className={td}>{fmtInt(g.co2eOurKg)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section className="bg-white rounded-2xl border border-gray-200 p-4">
          <h2 className="font-semibold text-gray-800 mb-2">Kg diverted each month</h2>
          <BarChart months={report.months} />
        </section>

        <section className="bg-white rounded-2xl border border-gray-200 p-4">
          <h2 className="font-semibold text-gray-800">Where it goes</h2>
          <p className="text-sm text-gray-700 mt-1">
            Green Loop collects food waste from local businesses in an electric van charged from solar panels, ferments it in bokashi for four weeks,
            then builds it into compost piles{n.farms.length ? ` at ${joinNames(n.farms)}` : ''}, where the finished compost builds soil for growing food.
          </p>
          <p className="text-[11px] text-gray-500 mt-3 mb-1">{SDG_TITLE}</p>
          <div className="flex flex-wrap gap-1.5">
            {SDG_TAGS.map((tag) => <span key={tag} className="text-[11px] bg-green-50 text-green-dark border border-green-primary/20 rounded-full px-2 py-0.5">{tag}</span>)}
          </div>
        </section>

        <section className="text-xs text-gray-500 space-y-2 px-1">
          <h2 className="font-semibold text-gray-700 text-sm">How these numbers are worked out</h2>
          <p>These figures are the sum of every Green Loop business&apos;s own impact report, worked out the same way.</p>
          <p>
            Weight is estimated from volume at about {fmt1(report.methodology.kgPerFullBin)} kg per full {report.methodology.litresPerBin} L bin; it is not weighed.
            {' '}{fmt1(t.measuredSharePct)}% of litres come from measured collections; the rest are estimated from the number of containers collected and the average bin fullness.
          </p>
          <p>
            <b>Emissions avoided compared with the red bin:</b> what this waste would have emitted in landfill (with gas recovery, {f.foodWasteLandfillGasRecoveryKgCo2ePerKg} kg CO&#8322;e/kg),
            plus {f.redBinLandfillKm} km of trucking to Bonny Glen landfill, minus the emissions from our composting.
          </p>
          {f.bokashiCompostingKgCo2ePerKg != null && (
            <p>
              <b>* Bokashi:</b> because the waste ferments in bokashi before composting, we count only the nitrous oxide part of the composting factor ({f.bokashiCompostingKgCo2ePerKg} kg CO&#8322;e/kg).
              This is Green Loop&apos;s own estimate. With the standard composting factor the saving is <b>{fmtMass(t.co2eVsLandfillKg)}</b>.
            </p>
          )}
          <ul className="list-disc pl-4 space-y-0.5">
            {report.methodology.sources.filter((s) => !s.url.includes('food-scraps-bin')).map((s) => (
              <li key={s.url}><a href={s.url} target="_blank" rel="noopener noreferrer" className="underline text-green-dark">{s.label}</a></li>
            ))}
          </ul>
          <p className="text-[11px] text-gray-400">Figures update automatically as new collections are recorded.</p>
        </section>
      </div>
    </div>
  );
}

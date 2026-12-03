import { useEffect, useRef, useState } from 'react';
import { RefreshCw, X } from 'lucide-react';
import { fmtInt, fmtKg, fmtMass, fmtMonth } from '@/utils/impactReport';
import { EMISSION_UNITS, type FunUnit, funValue, weightUnits } from '@/utils/funUnits';

// Pieces shared by the business impact report (/impact/:code) and the whole-of-Green-Loop page (/impact).

export function Logo({ className = '' }: { className?: string }) {
  return (
    <div className={`rounded-full bg-white overflow-hidden shrink-0 ${className}`}>
      <img src="/green-loop-logo.jpg" alt="Green Loop" className="w-full h-full object-cover scale-[1.24]" />
    </div>
  );
}

/** The "*" next to the headline CO2e figure: opens a small card with the conservative official figure. */
export function ConservativeNote({ official, ours }: { official: number; ours: number }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent | KeyboardEvent) => {
      if (e instanceof KeyboardEvent ? e.key === 'Escape' : !ref.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', close);
    document.addEventListener('keydown', close);
    return () => { document.removeEventListener('mousedown', close); document.removeEventListener('keydown', close); };
  }, [open]);
  return (
    <span ref={ref} className="inline-block align-top">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-label="About this figure"
        className="ml-0.5 text-green-primary text-xl font-bold leading-none hover:text-green-dark"
      >*</button>
      {open && (
        <span role="dialog" className="absolute z-20 left-3 right-3 sm:right-auto sm:w-96 top-[4.75rem] rounded-xl border border-gray-200 bg-white shadow-lg p-3 text-left text-xs font-normal text-gray-600 leading-snug">
          <button type="button" onClick={() => setOpen(false)} aria-label="Close" className="absolute top-2 right-2 text-gray-400 hover:text-gray-600"><X size={14} /></button>
          <span className="block font-semibold text-gray-800 pr-5">Conservative figure: {fmtMass(official)}</span>
          <span className="block mt-1">
            Our {fmtMass(ours)} reflects Green Loop&apos;s four-week bokashi pre-fermentation, which leaves very little methane when the waste is composted.
            Using the NZ Ministry for the Environment&apos;s standard composting factor instead, which assumes ordinary composting methane, the saving is {fmtMass(official)}.
            Use the conservative figure if your reporting requires official factors.
          </span>
        </span>
      )}
    </span>
  );
}

export function Tile({ label, value, sub, accent, note, source }: { label: string; value: React.ReactNode; sub?: string; accent?: boolean; note?: React.ReactNode; source?: string }) {
  return (
    <div className={`relative rounded-2xl border p-4 ${accent ? 'bg-white border-green-primary/30' : 'bg-white border-gray-200'}`}>
      <p className="text-xs text-gray-500">{label}</p>
      <p className="text-2xl font-bold text-green-primary mt-1 leading-tight">{value}{note}</p>
      {sub && <p className="text-xs text-gray-500 mt-1">{sub}</p>}
      {source && <p className="text-[10px] uppercase tracking-wide text-gray-400 mt-1.5">{source}</p>}
    </div>
  );
}

export function BarChart({ months }: { months: { month: string; kg: number }[] }) {
  const max = Math.max(1, ...months.map((m) => m.kg));
  return (
    <div className="overflow-x-auto">
      <div className="flex items-end gap-1 h-36 min-w-max pt-2">
        {months.map((m) => (
          <div key={m.month} className="flex flex-col items-center justify-end h-full w-8" title={`${fmtMonth(m.month)}: ${fmtKg(m.kg)}`}>
            <span className="text-[9px] text-gray-500 leading-none mb-0.5">{m.kg > 0 ? fmtInt(m.kg) : ''}</span>
            <div className="w-5 bg-green-primary rounded-t" style={{ height: `${Math.max(m.kg > 0 ? 2 : 0, (m.kg / max) * 100)}%` }} />
          </div>
        ))}
      </div>
      <div className="flex gap-1 min-w-max border-t border-gray-200 pt-1">
        {months.map((m) => (
          <span key={m.month} className="w-8 text-center text-[9px] text-gray-500 leading-tight">
            {fmtMonth(m.month).replace(' ', '\n').split('\n').map((p, i) => <span key={i} className="block">{i === 1 ? `'${p.slice(2)}` : p}</span>)}
          </span>
        ))}
      </div>
    </div>
  );
}

/** One fun-units card: a big number and a little button that cycles through the units. */
function FunCard({ title, kg, units, startAt, note }: { title: string; kg: number | [number, number]; units: FunUnit[]; startAt: string; note?: string }) {
  const [i, setI] = useState(() => Math.max(0, units.findIndex((u) => u.id === startAt)));
  const u = units[i];
  const v = funValue(kg, u);
  const next = () => setI((n) => (n + 1) % units.length);
  return (
    <div className="rounded-2xl border border-gray-200 bg-white p-4 flex flex-col">
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs text-gray-500">{title}</p>
        <button
          type="button"
          onClick={next}
          aria-label={`Show in different units (now ${u.name})`}
          className="inline-flex items-center gap-1 rounded-full border border-green-primary/40 text-green-dark text-[11px] font-semibold px-2 py-0.5 hover:bg-green-50 active:scale-95 transition"
        >
          <RefreshCw size={11} /> Change units
        </button>
      </div>
      <button type="button" onClick={next} className="text-left mt-2 flex items-center gap-3 group" aria-hidden tabIndex={-1}>
        <span key={u.id} className="text-4xl leading-none select-none animate-pop">{u.emoji}</span>
        <span className="min-w-0">
          <span className="block text-[11px] text-gray-500">{u.lead}</span>
          <span className="block text-2xl font-bold text-green-primary leading-tight tabular-nums">{v.value}</span>
          <span className="block text-sm font-semibold text-gray-700 leading-tight">{v.name}</span>
        </span>
      </button>
      <p className="text-[11px] text-gray-400 mt-auto pt-2">{u.basis}{note ? ` · ${note}` : ""}</p>
      <div className="flex gap-1 mt-1.5" aria-hidden>
        {units.map((x, n) => (
          <span key={x.id} onClick={() => setI(n)} className={`h-1.5 rounded-full cursor-pointer transition-all ${n === i ? 'w-4 bg-green-primary' : 'w-1.5 bg-gray-200'}`} />
        ))}
      </div>
    </div>
  );
}

/** "Put it in perspective": waste weight and emissions avoided in fun units. */
/** co2eKg is [official MfE figure, Green Loop bokashi estimate]: emissions are shown as a range. */
export function FunPerspective({ kg, co2eKg, kgPerFullBin, who }: { kg: number; co2eKg: [number, number]; kgPerFullBin: number; who: string }) {
  return (
    <section>
      <h2 className="font-semibold text-gray-800 px-1">Put it in perspective</h2>
      <p className="text-xs text-gray-500 px-1 mb-2">Tap <b>Change units</b> to see {who} in kiwi, sheep, blue whales and more.</p>
      <div className="grid sm:grid-cols-2 gap-3">
        <FunCard title="Food waste kept out of landfill" kg={kg} units={weightUnits(kgPerFullBin)} startAt="cars" />
        <FunCard title="Greenhouse gas emissions avoided" kg={co2eKg} units={EMISSION_UNITS} startAt="carkm" note="range: official factor to bokashi estimate" />
      </div>
      <p className="text-[11px] text-gray-400 px-1 mt-1.5">Comparisons are rough and rounded, for a sense of scale. The figures above are the ones to report.</p>
    </section>
  );
}

/** Counts up from 0 to `to` once when it scrolls into view (instantly if the reader prefers reduced motion). */
export function CountUp({ to, format, ms = 1400 }: { to: number; format: (n: number) => string; ms?: number }) {
  const ref = useRef<HTMLSpanElement>(null);
  const [n, setN] = useState(0);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) { setN(to); return; }
    let raf = 0;
    let done = 0;
    const run = () => {
      // Safety net: if the browser pauses animation frames (background tab, some embeds), still land on the real number.
      done = window.setTimeout(() => { cancelAnimationFrame(raf); setN(to); }, ms + 300);
      const t0 = performance.now();
      const step = (t: number) => {
        const p = Math.min(1, (t - t0) / ms);
        setN(to * (1 - Math.pow(1 - p, 3))); // ease-out
        if (p < 1) raf = requestAnimationFrame(step);
      };
      raf = requestAnimationFrame(step);
    };
    const io = new IntersectionObserver((es) => { if (es.some((e) => e.isIntersecting)) { io.disconnect(); run(); } });
    io.observe(el);
    return () => { io.disconnect(); cancelAnimationFrame(raf); clearTimeout(done); };
  }, [to, ms]);
  return <span ref={ref} className="tabular-nums">{format(n)}</span>;
}

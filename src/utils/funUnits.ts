// "Put it in perspective" units for the impact pages. Deliberately rough, round
// comparisons for storytelling; the reporting figures on the page stay in kg / tonnes.

export interface FunUnit {
  id: string;
  emoji: string;
  /** Plural name, e.g. "family cars". */
  name: string;
  /** Singular, used when the value rounds to exactly 1. */
  one: string;
  /** How many kg (of waste, or of CO2e) one of these is. */
  kgEach: number;
  /** Sentence lead-in, e.g. "as heavy as". */
  lead: string;
  /** Small print: where the conversion comes from. */
  basis: string;
}

/** Weight of waste diverted. The wheelie-bin unit is filled in from the report's own density. */
export function weightUnits(kgPerFullBin: number): FunUnit[] {
  return [
    { id: 't', emoji: '⚖️', name: 'tonnes', one: 'tonne', kgEach: 1000, lead: 'that is', basis: '1 tonne = 1,000 kg' },
    { id: 'kg', emoji: '🧮', name: 'kilograms', one: 'kilogram', kgEach: 1, lead: 'that is', basis: 'estimated from bin volumes, not weighed' },
    { id: 'bins', emoji: '🗑️', name: 'full wheelie bins', one: 'full wheelie bin', kgEach: kgPerFullBin, lead: 'enough to fill', basis: `a full 120 L bin ≈ ${kgPerFullBin} kg` },
    { id: 'kiwi', emoji: '🥝', name: 'kiwi (the birds)', one: 'kiwi (the bird)', kgEach: 2.5, lead: 'as heavy as', basis: 'an adult kiwi ≈ 2.5 kg' },
    { id: 'sheep', emoji: '🐑', name: 'sheep', one: 'sheep', kgEach: 70, lead: 'as heavy as', basis: 'a grown ewe ≈ 70 kg' },
    { id: 'cars', emoji: '🚗', name: 'family cars', one: 'family car', kgEach: 1500, lead: 'as heavy as', basis: 'a family car ≈ 1.5 tonnes' },
    { id: 'elephants', emoji: '🐘', name: 'elephants', one: 'elephant', kgEach: 6000, lead: 'as heavy as', basis: 'an African elephant ≈ 6 tonnes' },
    { id: 'humpback', emoji: '🐳', name: 'humpback whales', one: 'humpback whale', kgEach: 30000, lead: 'as heavy as', basis: 'an adult humpback whale ≈ 30 tonnes' },
    { id: 'whales', emoji: '🐋', name: 'blue whales', one: 'blue whale', kgEach: 150000, lead: 'as heavy as', basis: 'a big blue whale ≈ 150 tonnes' },
  ];
}

/** Petrol car emissions per km: a round, slightly high figure so the km count stays conservative. */
export const CAR_KG_CO2E_PER_KM = 0.25;
/** CO2 gas density at about 15 °C, kg per cubic metre. */
const CO2_KG_PER_M3 = 1.87;

const km = (n: number) => n * CAR_KG_CO2E_PER_KM;
/** Ministry of Transport: average light vehicle travel per year (2017, the latest published per-vehicle figure). */
const NZ_CAR_KM_PER_YEAR = 11700;

/** Emissions avoided (kg CO2e). */
export const EMISSION_UNITS: FunUnit[] = [
  { id: 't', emoji: '⚖️', name: 'tonnes CO₂e', one: 'tonne CO₂e', kgEach: 1000, lead: 'that is', basis: '1 tonne = 1,000 kg' },
  { id: 'kg', emoji: '🧮', name: 'kg CO₂e', one: 'kg CO₂e', kgEach: 1, lead: 'that is', basis: 'carbon dioxide equivalent: all greenhouse gases counted as CO₂' },
  { id: 'carkm', emoji: '🚗', name: 'km not driven', one: 'km not driven', kgEach: km(1), lead: 'the same as', basis: `an average petrol car ≈ ${CAR_KG_CO2E_PER_KM} kg CO₂e per km` },
  { id: 'caryears', emoji: '📅', name: 'years of an average NZ car’s driving', one: 'year of an average NZ car’s driving', kgEach: km(NZ_CAR_KM_PER_YEAR), lead: 'the same as', basis: 'an average NZ car drives ≈ 11,700 km a year (Ministry of Transport)' },
  { id: 'petrol', emoji: '⛽', name: 'litres of petrol not burned', one: 'litre of petrol not burned', kgEach: 2.33, lead: 'the same as', basis: 'burning 1 L of petrol ≈ 2.33 kg CO₂e' },
  { id: 'akl', emoji: '🛣️', name: 'return drives New Plymouth ⇄ Auckland', one: 'return drive New Plymouth ⇄ Auckland', kgEach: km(710), lead: 'the same as skipping', basis: `about 710 km return in a petrol car` },
  { id: 'nz', emoji: '🗺️', name: 'drives from Cape Reinga to Bluff', one: 'drive from Cape Reinga to Bluff', kgEach: km(2100), lead: 'the same as skipping', basis: 'the length of Aotearoa ≈ 2,100 km by road' },
  { id: 'world', emoji: '🌏', name: 'drives around the world', one: 'drive around the world', kgEach: km(40075), lead: 'the same as skipping', basis: 'the equator ≈ 40,075 km' },
  { id: 'balloons', emoji: '🎈', name: 'party balloons of CO₂', one: 'party balloon of CO₂', kgEach: 0.015 * CO2_KG_PER_M3, lead: 'enough gas to fill', basis: 'a 15 L party balloon, if it were all CO₂' },
  { id: 'pools', emoji: '🏊', name: 'Olympic pools of CO₂', one: 'Olympic pool of CO₂', kgEach: 2500 * CO2_KG_PER_M3, lead: 'enough gas to fill', basis: 'a 2,500 m³ Olympic pool, if it were all CO₂' },
];

const nf = (max: number) => new Intl.NumberFormat('en-NZ', { maximumFractionDigits: max });

/** 0.16 · 3.4 · 27 · 1,200: two significant figures under 1, whole numbers to 999, three significant figures above. */
export function fmtFun(n: number): string {
  if (n === 0) return '0';
  if (n < 0.01) return '< 0.01';
  if (n < 1) return nf(2).format(Number(n.toPrecision(2)));
  if (n < 10) return nf(1).format(n);
  if (n >= 1000) return nf(0).format(Number(n.toPrecision(3))); // 76,716 -> 76,700: rough, so look rough
  return nf(0).format(n);
}

/** A value, or a low–high range when kg is a pair (e.g. official vs Green Loop CO2e estimate). */
export function funValue(kg: number | [number, number], u: FunUnit): { value: string; name: string } {
  const [lo, hi] = Array.isArray(kg) ? [Math.min(...kg), Math.max(...kg)] : [kg, kg];
  const a = fmtFun(lo / u.kgEach);
  const b = fmtFun(hi / u.kgEach);
  const value = a === b ? a : `${a}–${b}`;
  return { value, name: value === '1' ? u.one : u.name };
}

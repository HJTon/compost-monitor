import { MapPin } from 'lucide-react';
import { FARMS, canSwitchFarms, multiFarmLive } from '@/utils/farms';

interface FarmPickerProps {
  /** Farms that have bins in the list, with their counts. */
  farms: { name: string; count: number }[];
  /** Total bins across every farm. */
  total: number;
  /** The chosen farm; empty = all farms. */
  value: string | undefined;
  onChange: (farm: string) => void;
}

/** "Which farm are you at?" chips. The choice is remembered on this device. */
export function FarmPicker({ farms, total, value, onChange }: FarmPickerProps) {
  // Once multi-farm is live, a chip switches the device to that farm, so offer every farm
  // (even one with no bins ready) and drop "All farms". Before that, keep a remembered farm
  // visible even when it has no bins ready right now.
  const live = multiFarmLive();
  // A device locked to its farm (signed in with that farm's password) only ever sees its own
  // bins, so there's nothing to choose.
  if (live && !canSwitchFarms()) return null;
  const options = live
    ? FARMS.map(f => ({ name: f.name, count: farms.find(x => x.name === f.name)?.count ?? 0 }))
    : value && !farms.some(f => f.name === value) ? [...farms, { name: value, count: 0 }] : farms;
  const chip = (active: boolean) =>
    `px-3 py-1.5 rounded-full text-sm font-medium border transition-colors ${
      active ? 'bg-green-primary text-white border-green-primary' : 'bg-white text-gray-600 border-gray-200 hover:border-gray-300'
    }`;

  return (
    <div className="px-4 py-3 border-b border-gray-100">
      <p className="flex items-center gap-1.5 text-xs font-medium text-gray-500 mb-2">
        <MapPin size={14} /> Which farm are you at?
      </p>
      <div className="flex flex-wrap gap-2">
        {options.map(f => (
          <button key={f.name} onClick={() => onChange(f.name)} className={chip(value === f.name)}>
            {f.name} <span className={value === f.name ? 'text-white/80' : 'text-gray-400'}>{f.count}</span>
          </button>
        ))}
        {!live && (
          <button onClick={() => onChange('')} className={chip(!value)}>
            All farms <span className={!value ? 'text-white/80' : 'text-gray-400'}>{total}</span>
          </button>
        )}
      </div>
    </div>
  );
}

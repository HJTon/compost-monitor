import { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { MapPin } from 'lucide-react';
import { canSwitchFarms, currentFarm, multiFarmLive } from '@/utils/farms';

// Which farm a device is on, made impossible to miss. Each farm can have its own colours
// (`[data-farm=…]` in index.css re-points the app's green), and staff, who can switch farms,
// see the farm's name at the top of every screen.

/** Whether to show the farm name: staff (they switch farms) or any farm other than Eudaimonia. */
function showFarmName(): boolean {
  return multiFarmLive() && (canSwitchFarms() || currentFarm().key !== 'eudaimonia');
}

/**
 * Applies this device's farm colours to the signed-in app. Rendered inside the password gate
 * only, so the public pages (impact, feedback, read-only views) keep the standard green.
 */
export function FarmTheme() {
  useEffect(() => {
    if (!multiFarmLive()) return;
    const root = document.documentElement;
    const meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
    const before = meta?.content;
    root.dataset.farm = currentFarm().key;
    // Phone status bar follows the farm colour too.
    if (meta) meta.content = getComputedStyle(root).getPropertyValue('--color-green-primary').trim() || meta.content;
    return () => {
      delete root.dataset.farm;
      if (meta && before) meta.content = before;
    };
  }, []);
  return null;
}

/** A thin strip naming the farm, for the top of the sticky page header. */
export function FarmStrip() {
  const navigate = useNavigate();
  if (!showFarmName()) return null;
  const staff = canSwitchFarms();
  return (
    <button
      type="button"
      onClick={() => { if (staff) navigate('/settings'); }}
      disabled={!staff}
      className="w-full bg-green-dark text-white/90 text-xs font-medium px-4 py-1 flex items-center justify-center gap-1.5"
      aria-label={staff ? `On ${currentFarm().name}. Change farm in Settings` : `On ${currentFarm().name}`}
    >
      <MapPin size={12} />
      {currentFarm().name}
      {staff && <span className="text-white/60">· change</span>}
    </button>
  );
}

/** A pill naming the farm, for the landing page (which has no page header). */
export function FarmPill() {
  const navigate = useNavigate();
  if (!showFarmName()) return null;
  const staff = canSwitchFarms();
  return (
    <button
      type="button"
      onClick={() => { if (staff) navigate('/settings'); }}
      disabled={!staff}
      className="self-center inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/15 border border-white/25 text-white text-sm font-medium"
    >
      <MapPin size={14} />
      {currentFarm().name}
    </button>
  );
}

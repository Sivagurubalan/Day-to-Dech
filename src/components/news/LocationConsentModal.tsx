import {useEffect, useState} from 'react';
import {Crosshair, MapPin, Search, ShieldCheck, X} from 'lucide-react';
import type {LocationSuggestion} from '../../shared';
import {useFocusStage, useSwipeBack} from '../MotionPrimitives';
import {Button} from '../ui';

interface LocationConsentModalProps {
  open: boolean;
  busy: boolean;
  errorText?: string | null;
  onClose: () => void;
  onAllowGps: () => void;
  onSelectManual: (place: LocationSuggestion) => void;
}

export function LocationConsentModal({
  open,
  busy,
  errorText,
  onClose,
  onAllowGps,
  onSelectManual,
}: LocationConsentModalProps) {
  const [query, setQuery] = useState('');
  const [suggestions, setSuggestions] = useState<LocationSuggestion[]>([]);
  const [searching, setSearching] = useState(false);
  useFocusStage('location-consent', open);
  const swipe = useSwipeBack(onClose);

  useEffect(() => {
    if (!open || query.trim().length < 2) {
      setSuggestions([]);
      return;
    }
    const timer = window.setTimeout(async () => {
      setSearching(true);
      try {
        const res = await fetch(`/api/location/search?q=${encodeURIComponent(query.trim())}`);
        if (res.ok) {
          const data = (await res.json()) as {suggestions?: LocationSuggestion[]};
          setSuggestions(data.suggestions ?? []);
        }
      } catch {
        setSuggestions([]);
      } finally {
        setSearching(false);
      }
    }, 320);
    return () => window.clearTimeout(timer);
  }, [query, open]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 backdrop-blur-xs transition-colors duration-200"
      style={{backgroundColor: `rgba(0, 0, 0, ${swipe.backdropOpacity})`}}
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Choose your news location"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        {...swipe.handlers}
        style={{
          transform: swipe.transform,
          transition: swipe.transition,
        }}
        className="dtd-morph-expand w-full max-w-lg rounded-2xl border border-[#E2E8F0] bg-[#FFFFFF] p-6 shadow-2xl dark:border-[#1E293B] dark:bg-[#121826]"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#EFF6FF] text-[#2563EB] dark:bg-[#3B82F6]/20 dark:text-[#3B82F6]">
              <MapPin className="h-5 w-5" />
            </div>
            <div>
              <h2 className="font-display text-lg font-bold text-[#0F172A] dark:text-[#F1F5F9]">
                Choose your news location
              </h2>
              <p className="text-xs text-[#475569] dark:text-[#94A3B8]">
                Optional — switch or revoke anytime in Location Settings.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close location request"
            className="dtd-tap flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg text-[#475569] hover:bg-[#F1F5F9] sm:h-8 sm:w-8 dark:text-[#94A3B8] dark:hover:bg-[#1E293B]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="mt-4 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3.5 text-xs leading-relaxed text-[#475569] dark:border-[#1E293B] dark:bg-[#090D16] dark:text-[#94A3B8]">
          <div className="mb-1 flex items-center gap-1.5 font-semibold text-[#0F172A] dark:text-[#F1F5F9]">
            <ShieldCheck className="h-3.5 w-3.5 text-[#16A34A] dark:text-[#22C55E]" />
            Why location access helps
          </div>
          We use your coordinates only after you approve to find geographically verified news within
          100 km, show live weather conditions, and plot stories on the News Map. You can always
          search Global News or select a city manually without enabling GPS.
        </div>

        {errorText ? (
          <div className="mt-3 rounded-lg border border-[#DC2626]/30 bg-[#FEF2F2] px-3 py-2 text-xs font-medium text-[#DC2626] dark:border-[#EF4444]/35 dark:bg-[#EF4444]/10 dark:text-[#FCA5A5]">
            {errorText}
          </div>
        ) : null}

        <div className="mt-4 flex flex-wrap gap-2">
          <Button tone="primary" size="md" disabled={busy} onClick={onAllowGps}>
            <Crosshair className="h-4 w-4" />
            {busy ? 'Requesting GPS…' : 'Allow GPS location'}
          </Button>
          <Button tone="ghost" size="md" onClick={onClose}>
            Not now
          </Button>
        </div>

        <div className="mt-5 border-t border-[#E2E8F0] pt-4 dark:border-[#1E293B]">
          <label className="text-xs font-semibold text-[#0F172A] dark:text-[#F1F5F9]">
            Or select a location manually
          </label>
          <div className="relative mt-2">
            <Search className="pointer-events-none absolute top-3 left-3 h-4 w-4 text-[#64748B]" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search city, district, state, or country (e.g., Chennai)"
              className="h-10 w-full rounded-lg border border-[#CBD5E1] bg-[#FFFFFF] pr-3 pl-9 text-sm text-[#0F172A] focus:border-[#2563EB] focus:outline-none dark:border-[#334155] dark:bg-[#090D16] dark:text-[#F1F5F9] dark:focus:border-[#3B82F6]"
            />
          </div>
          {searching ? (
            <p className="mt-2 text-xs text-[#475569] dark:text-[#94A3B8]">Searching places…</p>
          ) : null}
          {suggestions.length > 0 ? (
            <div className="mt-2 divide-y divide-[#E2E8F0] rounded-xl border border-[#E2E8F0] bg-[#FFFFFF] dark:divide-[#1E293B] dark:border-[#1E293B] dark:bg-[#090D16]">
              {suggestions.map((s) => (
                <button
                  key={`${s.label}-${s.latitude}`}
                  type="button"
                  onClick={() => {
                    onSelectManual(s);
                    setQuery('');
                    setSuggestions([]);
                  }}
                  className="flex w-full cursor-pointer items-center justify-between gap-2 px-3 py-2.5 text-left text-xs transition-colors hover:bg-[#EFF6FF] dark:hover:bg-[#3B82F6]/15"
                >
                  <span className="font-medium text-[#0F172A] dark:text-[#F1F5F9]">{s.label}</span>
                  <span className="font-mono-num shrink-0 text-[10px] text-[#64748B] dark:text-[#94A3B8]">
                    {s.latitude.toFixed(2)}, {s.longitude.toFixed(2)}
                  </span>
                </button>
              ))}
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}

export type GpsAccuracyTier = 'high' | 'good' | 'moderate' | 'coarse';

export interface GpsAccuracyClassification {
  tier: GpsAccuracyTier;
  label: string;
  detail: string;
  /** Progress fill 0..100 for precision meter */
  score: number;
  barClass: string;
  textClass: string;
}

export function classifyGpsAccuracy(meters?: number | null): GpsAccuracyClassification {
  if (typeof meters !== 'number' || !Number.isFinite(meters) || meters <= 0) {
    return {
      tier: 'coarse',
      label: 'No fix',
      detail: 'Enable GPS or enter your area manually.',
      score: 0,
      barClass: 'bg-[#CBD5E1] dark:bg-[#334155]',
      textClass: 'text-[#475569] dark:text-[#94A3B8]',
    };
  }
  if (meters <= 15) {
    return {
      tier: 'high',
      label: 'High precision',
      detail: 'Direct satellite/GNSS lock suitable for street-level pinpointing.',
      score: Math.min(100, Math.round(100 - (meters / 15) * 12)),
      barClass: 'bg-[#16A34A] dark:bg-[#22C55E]',
      textClass: 'text-[#16A34A] dark:text-[#22C55E]',
    };
  }
  if (meters <= 50) {
    return {
      tier: 'good',
      label: 'Good precision',
      detail: 'Strong GPS + Wi-Fi fix accurate to within a single block.',
      score: Math.round(86 - ((meters - 15) / 35) * 20),
      barClass: 'bg-[#2563EB] dark:bg-[#3B82F6]',
      textClass: 'text-[#2563EB] dark:text-[#3B82F6]',
    };
  }
  if (meters <= 150) {
    return {
      tier: 'moderate',
      label: 'Moderate precision',
      detail: 'Wi-Fi or tower triangulation. Step near a window or outdoors to refine.',
      score: Math.round(64 - ((meters - 50) / 100) * 24),
      barClass: 'bg-[#D97706] dark:bg-[#F59E0B]',
      textClass: 'text-[#D97706] dark:text-[#F59E0B]',
    };
  }
  return {
    tier: 'coarse',
    label: 'Coarse estimate',
    detail: 'Approximate network/IP fix. Refine outdoors for a tighter GPS radius.',
    score: Math.max(10, Math.round(38 - Math.min(meters - 150, 2000) / 70)),
    barClass: 'bg-[#DC2626] dark:bg-[#EF4444]',
    textClass: 'text-[#DC2626] dark:text-[#EF4444]',
  };
}

export function formatCoord(value?: number | null, digits = 6): string {
  if (typeof value !== 'number' || !Number.isFinite(value)) return '—';
  return value.toFixed(digits);
}

export function formatConfidenceArea(accuracyMeters?: number | null): string {
  if (typeof accuracyMeters !== 'number' || !Number.isFinite(accuracyMeters) || accuracyMeters <= 0) {
    return '—';
  }
  const areaSqM = Math.PI * accuracyMeters * accuracyMeters;
  if (areaSqM < 10_000) return `~${Math.round(areaSqM).toLocaleString()} m²`;
  if (areaSqM < 1_000_000) return `~${(areaSqM / 10_000).toFixed(2)} ha`;
  return `~${(areaSqM / 1_000_000).toFixed(2)} km²`;
}

/**
 * Great-circle Haversine distance in kilometers.
 */
export function haversineDistanceKm(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number,
): number {
  const R = 6371.0088;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

/**
 * Computes an OpenStreetMap embed URL framed around (lat, lon) with a bounding box
 * scaled honestly to the GPS uncertainty radius (minimum ~400m span).
 */
export function buildOsmEmbedUrl(
  lat: number,
  lon: number,
  accuracyMeters?: number | null,
): string {
  const safeAcc =
    typeof accuracyMeters === 'number' && Number.isFinite(accuracyMeters) && accuracyMeters > 0
      ? accuracyMeters
      : 100;
  // Frame at least 3x the accuracy radius (clamped 220m..8000m half-height)
  const halfMeters = Math.min(8000, Math.max(220, safeAcc * 3.2));
  const latDelta = halfMeters / 111_320;
  const cosLat = Math.max(0.2, Math.cos((lat * Math.PI) / 180));
  const lonDelta = (halfMeters * 1.4) / (111_320 * cosLat);

  const minLon = Math.max(-180, lon - lonDelta).toFixed(6);
  const maxLon = Math.min(180, lon + lonDelta).toFixed(6);
  const minLat = Math.max(-85, lat - latDelta).toFixed(6);
  const maxLat = Math.min(85, lat + latDelta).toFixed(6);

  return `https://www.openstreetmap.org/export/embed.html?bbox=${minLon}%2C${minLat}%2C${maxLon}%2C${maxLat}&layer=mapnik&marker=${lat.toFixed(6)}%2C${lon.toFixed(6)}`;
}

/**
 * Computes the visual SVG circle diameter ratio (0..1) representing the
 * accuracy radius relative to the embedded map frame height.
 */
export function getAccuracyCirclePercent(accuracyMeters?: number | null): number {
  const safeAcc =
    typeof accuracyMeters === 'number' && Number.isFinite(accuracyMeters) && accuracyMeters > 0
      ? accuracyMeters
      : 100;
  const halfMeters = Math.min(8000, Math.max(220, safeAcc * 3.2));
  return Math.max(12, Math.min(72, Math.round((safeAcc / halfMeters) * 100)));
}

export function buildGoogleMapsUrl(lat: number, lon: number): string {
  return `https://www.google.com/maps?q=${lat.toFixed(6)},${lon.toFixed(6)}`;
}

export function formatRelativeTime(iso?: string | null): string {
  if (!iso) return '';
  const ts = new Date(iso).getTime();
  if (!Number.isFinite(ts)) return '';
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 45) return 'just now';
  const mins = Math.floor(diffSec / 60);
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  if (days < 7) return `${days}d ago`;
  return new Date(ts).toLocaleDateString(undefined, {month: 'short', day: 'numeric'});
}

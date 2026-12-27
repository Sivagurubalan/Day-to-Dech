import {useEffect, useMemo, useRef, useState} from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import {
  Bookmark,
  ExternalLink,
  List,
  MapPin,
  Maximize2,
  Navigation,
  Sparkles,
  X,
} from 'lucide-react';
import {
  formatDistanceKm,
  formatRelativeTime,
  getNewsCategoryMeta,
  SMART_NEWS_CATEGORIES,
  type SmartNewsArticle,
  type SmartNewsCategoryKey,
} from '../../shared';
import {Badge, Button} from '../ui';

interface NewsMapProps {
  centerLat: number | null;
  centerLon: number | null;
  locationLabel: string;
  radiusKm: number;
  articles: SmartNewsArticle[];
  isDark: boolean;
  onToggleSave: (article: SmartNewsArticle) => void;
  onSelectArticle: (article: SmartNewsArticle) => void;
  onRequestLocation: () => void;
}

export function NewsMap({
  centerLat,
  centerLon,
  locationLabel,
  radiusKm,
  articles,
  isDark,
  onToggleSave,
  onSelectArticle,
  onRequestLocation,
}: NewsMapProps) {
  const mapElRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const tileRef = useRef<L.TileLayer | null>(null);
  const layerGroupRef = useRef<L.LayerGroup | null>(null);

  const [viewMode, setViewMode] = useState<'map' | 'list'>('map');
  const [catFilter, setCatFilter] = useState<'all' | SmartNewsCategoryKey>('all');
  const [selected, setSelected] = useState<SmartNewsArticle | null>(null);

  const hasCoords =
    typeof centerLat === 'number' &&
    Number.isFinite(centerLat) &&
    typeof centerLon === 'number' &&
    Number.isFinite(centerLon);

  const mappedArticles = useMemo(
    () =>
      articles.filter(
        (a) =>
          a.locationStatus === 'event_verified' &&
          typeof a.eventLat === 'number' &&
          typeof a.eventLon === 'number' &&
          (catFilter === 'all' || a.categoryKey === catFilter),
      ),
    [articles, catFilter],
  );

  // Initialize Leaflet map once
  useEffect(() => {
    if (viewMode !== 'map' || !mapElRef.current || mapRef.current) return;
    const initLat = hasCoords ? centerLat! : 13.0827;
    const initLon = hasCoords ? centerLon! : 80.2707;
    const map = L.map(mapElRef.current, {
      center: [initLat, initLon],
      zoom: hasCoords ? 8 : 5,
      zoomControl: true,
    });
    const tiles = L.tileLayer(
      isDark
        ? 'https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png'
        : 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',
      {
        maxZoom: 18,
        attribution: isDark
          ? '&copy; OpenStreetMap &copy; CARTO'
          : '&copy; OpenStreetMap contributors',
      },
    ).addTo(map);
    const group = L.layerGroup().addTo(map);

    mapRef.current = map;
    tileRef.current = tiles;
    layerGroupRef.current = group;

    return () => {
      map.remove();
      mapRef.current = null;
      tileRef.current = null;
      layerGroupRef.current = null;
    };
  }, [viewMode]);

  // Switch tile theme dynamically when Light/Dark changes
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !tileRef.current) return;
    tileRef.current.setUrl(
      isDark
        ? 'https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png'
        : 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',
    );
  }, [isDark]);

  // Re-render 100 km radius circle, user pin, and category-styled news markers
  useEffect(() => {
    const map = mapRef.current;
    const group = layerGroupRef.current;
    if (!map || !group || viewMode !== 'map') return;
    group.clearLayers();

    let radiusCircle: L.Circle | null = null;
    if (hasCoords) {
      radiusCircle = L.circle([centerLat!, centerLon!], {
        radius: radiusKm * 1000,
        color: isDark ? '#3B82F6' : '#2563EB',
        weight: 2,
        dashArray: '6 5',
        fillColor: isDark ? '#3B82F6' : '#2563EB',
        fillOpacity: 0.08,
      }).addTo(group);

      const userIcon = L.divIcon({
        className: 'dtd-user-pin',
        html: `<div style="width:16px;height:16px;border-radius:999px;background:#2563EB;border:3px solid #FFFFFF;box-shadow:0 0 0 4px rgba(37,99,235,0.28);"></div>`,
        iconSize: [16, 16],
        iconAnchor: [8, 8],
      });
      L.marker([centerLat!, centerLon!], {icon: userIcon})
        .bindTooltip(`Your location: ${locationLabel || 'Selected area'}`, {direction: 'top'})
        .addTo(group);
    }

    // Jitter overlapping pins slightly when multiple articles share the exact same city centroid
    const seenCoords = new Map<string, number>();
    for (const art of mappedArticles) {
      const baseLat = art.eventLat!;
      const baseLon = art.eventLon!;
      const key = `${baseLat.toFixed(3)},${baseLon.toFixed(3)}`;
      const dupIdx = seenCoords.get(key) ?? 0;
      seenCoords.set(key, dupIdx + 1);
      const angle = dupIdx * 1.15;
      const offset = dupIdx === 0 ? 0 : 0.028 * Math.ceil(dupIdx / 6);
      const lat = baseLat + Math.sin(angle) * offset;
      const lon = baseLon + Math.cos(angle) * offset;

      const meta = getNewsCategoryMeta(art.categoryKey);
      const isBreaking = art.newsStage === 'breaking';
      const markerIcon = L.divIcon({
        className: 'dtd-news-pin',
        html: `<div style="width:${isBreaking ? 18 : 14}px;height:${isBreaking ? 18 : 14}px;border-radius:999px;background:${meta.color};border:2.5px solid #FFFFFF;box-shadow:0 2px 8px rgba(15,23,42,0.35);"></div>`,
        iconSize: [isBreaking ? 18 : 14, isBreaking ? 18 : 14],
        iconAnchor: [isBreaking ? 9 : 7, isBreaking ? 9 : 7],
      });

      const marker = L.marker([lat, lon], {icon: markerIcon});
      marker.bindTooltip(
        `<div style="font-size:11px;font-weight:600;max-width:220px;white-space:normal;">${meta.shortLabel}: ${art.title.slice(0, 72)}</div>`,
        {direction: 'top', offset: [0, -8]},
      );
      marker.on('click', () => setSelected(art));
      marker.addTo(group);
    }

    if (radiusCircle) {
      map.fitBounds(radiusCircle.getBounds(), {padding: [18, 18], maxZoom: 10});
    } else if (mappedArticles.length > 0) {
      const bounds = L.latLngBounds(mappedArticles.map((a) => [a.eventLat!, a.eventLon!]));
      map.fitBounds(bounds, {padding: [32, 32], maxZoom: 9});
    }
  }, [hasCoords, centerLat, centerLon, radiusKm, locationLabel, mappedArticles, isDark, viewMode]);

  const handleFitRadius = () => {
    const map = mapRef.current;
    if (!map || !hasCoords) return;
    const c = L.circle([centerLat!, centerLon!], {radius: radiusKm * 1000});
    map.fitBounds(c.getBounds(), {padding: [18, 18], maxZoom: 10});
  };

  const activeCategories = useMemo(() => {
    const counts = new Map<SmartNewsCategoryKey, number>();
    for (const a of articles) {
      if (a.locationStatus === 'event_verified' && a.eventLat !== null) {
        counts.set(a.categoryKey, (counts.get(a.categoryKey) ?? 0) + 1);
      }
    }
    return SMART_NEWS_CATEGORIES.filter((c) => counts.has(c.key)).map((c) => ({
      ...c,
      count: counts.get(c.key) ?? 0,
    }));
  }, [articles]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2 text-xs text-[#475569] dark:text-[#94A3B8]">
          <MapPin className="h-4 w-4 text-[#2563EB] dark:text-[#3B82F6]" />
          <span className="font-semibold text-[#0F172A] dark:text-[#F1F5F9]">
            {hasCoords ? locationLabel || 'Selected coordinates' : 'No location selected'}
          </span>
          <span>·</span>
          <span className="font-mono-num">
            {radiusKm} km radius · {mappedArticles.length} mapped stories
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {!hasCoords ? (
            <Button tone="primary" size="sm" onClick={onRequestLocation}>
              <Navigation className="h-3.5 w-3.5" />
              Set location
            </Button>
          ) : viewMode === 'map' ? (
            <Button tone="secondary" size="sm" onClick={handleFitRadius}>
              <Maximize2 className="h-3.5 w-3.5" />
              Fit {radiusKm} km
            </Button>
          ) : null}
          <div className="inline-flex overflow-hidden rounded-lg border border-[#E2E8F0] bg-[#FFFFFF] dark:border-[#1E293B] dark:bg-[#121826]">
            <button
              type="button"
              onClick={() => setViewMode('map')}
              className={`inline-flex cursor-pointer items-center gap-1.5 px-3 py-1.5 text-xs font-semibold transition-colors ${
                viewMode === 'map'
                  ? 'bg-[#2563EB] text-white dark:bg-[#3B82F6] dark:text-white'
                  : 'text-[#475569] hover:text-[#0F172A] dark:text-[#94A3B8] dark:hover:text-[#F1F5F9]'
              }`}
            >
              <MapPin className="h-3.5 w-3.5" />
              Map
            </button>
            <button
              type="button"
              onClick={() => setViewMode('list')}
              className={`inline-flex cursor-pointer items-center gap-1.5 px-3 py-1.5 text-xs font-semibold transition-colors ${
                viewMode === 'list'
                  ? 'bg-[#2563EB] text-white dark:bg-[#3B82F6] dark:text-white'
                  : 'text-[#475569] hover:text-[#0F172A] dark:text-[#94A3B8] dark:hover:text-[#F1F5F9]'
              }`}
            >
              <List className="h-3.5 w-3.5" />
              List
            </button>
          </div>
        </div>
      </div>

      {/* Category legend / filter bar */}
      <div className="flex flex-wrap gap-1.5">
        <button
          type="button"
          onClick={() => setCatFilter('all')}
          className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors ${
            catFilter === 'all'
              ? 'border-[#2563EB] bg-[#EFF6FF] text-[#2563EB] dark:border-[#3B82F6] dark:bg-[#3B82F6]/20 dark:text-[#F1F5F9]'
              : 'border-[#E2E8F0] bg-[#FFFFFF] text-[#475569] dark:border-[#1E293B] dark:bg-[#121826] dark:text-[#94A3B8]'
          }`}
        >
          All categories
        </button>
        {activeCategories.map((c) => (
          <button
            key={c.key}
            type="button"
            onClick={() => setCatFilter(catFilter === c.key ? 'all' : c.key)}
            className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors ${
              catFilter === c.key
                ? 'border-[#2563EB] bg-[#EFF6FF] text-[#0F172A] dark:border-[#3B82F6] dark:bg-[#3B82F6]/20 dark:text-[#F1F5F9]'
                : 'border-[#E2E8F0] bg-[#FFFFFF] text-[#475569] dark:border-[#1E293B] dark:bg-[#121826] dark:text-[#94A3B8]'
            }`}
          >
            <span className="h-2.5 w-2.5 rounded-full" style={{backgroundColor: c.color}} />
            {c.shortLabel}
            <span className="font-mono-num text-[10px] opacity-75">{c.count}</span>
          </button>
        ))}
      </div>

      {viewMode === 'map' ? (
        <div className="relative overflow-hidden rounded-xl border border-[#E2E8F0] bg-[#FFFFFF] dark:border-[#1E293B] dark:bg-[#121826]">
          <div ref={mapElRef} className="z-0 h-[440px] w-full" />

          {selected ? (
            <div className="absolute right-3 bottom-3 left-3 z-[400] max-w-md rounded-xl border border-[#E2E8F0] bg-[#FFFFFF]/95 p-4 shadow-lg backdrop-blur-md dark:border-[#1E293B] dark:bg-[#121826]/95 sm:left-auto">
              <div className="flex items-start justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span
                    className="h-2.5 w-2.5 rounded-full"
                    style={{backgroundColor: getNewsCategoryMeta(selected.categoryKey).color}}
                  />
                  <span className="text-[11px] font-semibold text-[#475569] dark:text-[#94A3B8]">
                    {getNewsCategoryMeta(selected.categoryKey).shortLabel}
                  </span>
                  {selected.newsStage === 'breaking' ? (
                    <Badge label="Breaking" tone="critical" />
                  ) : null}
                </div>
                <button
                  type="button"
                  onClick={() => setSelected(null)}
                  aria-label="Close article preview"
                  className="cursor-pointer rounded p-0.5 text-[#475569] hover:text-[#0F172A] dark:text-[#94A3B8] dark:hover:text-[#F1F5F9]"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <h4 className="mt-1.5 font-display text-sm font-bold leading-snug text-[#0F172A] dark:text-[#F1F5F9]">
                {selected.title}
              </h4>
              <p className="mt-1 line-clamp-3 text-xs leading-relaxed text-[#475569] dark:text-[#94A3B8]">
                {selected.summary || selected.rawSnippet}
              </p>
              <div className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-[#475569] dark:text-[#94A3B8]">
                <span className="font-semibold text-[#0D9488] dark:text-[#14B8A6]">
                  {selected.eventLocationLabel || 'Verified event location'}
                </span>
                {selected.distanceKm !== null ? (
                  <span className="font-mono-num">{formatDistanceKm(selected.distanceKm)}</span>
                ) : null}
                <span>{selected.sourceName}</span>
                <span>{formatRelativeTime(selected.publishedAt)}</span>
              </div>
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <Button tone="primary" size="sm" onClick={() => onSelectArticle(selected)}>
                  <Sparkles className="h-3.5 w-3.5" />
                  Details
                </Button>
                <Button tone="secondary" size="sm" onClick={() => onToggleSave(selected)}>
                  <Bookmark className={`h-3.5 w-3.5 ${selected.saved ? 'fill-current' : ''}`} />
                  {selected.saved ? 'Saved' : 'Save'}
                </Button>
                <a
                  href={selected.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex h-8 items-center gap-1 rounded-lg border border-[#E2E8F0] px-2.5 text-xs font-medium text-[#2563EB] hover:bg-[#EFF6FF] dark:border-[#1E293B] dark:text-[#3B82F6] dark:hover:bg-[#3B82F6]/15"
                >
                  Original
                  <ExternalLink className="h-3 w-3" />
                </a>
              </div>
            </div>
          ) : null}
        </div>
      ) : (
        <div className="divide-y divide-[#E2E8F0] rounded-xl border border-[#E2E8F0] bg-[#FFFFFF] dark:divide-[#1E293B] dark:border-[#1E293B] dark:bg-[#121826]">
          {mappedArticles.length === 0 ? (
            <p className="px-4 py-10 text-center text-sm text-[#475569] dark:text-[#94A3B8]">
              No geographically verified articles match this filter yet.
            </p>
          ) : (
            mappedArticles.map((art) => {
              const meta = getNewsCategoryMeta(art.categoryKey);
              return (
                <div
                  key={art.id}
                  onClick={() => onSelectArticle(art)}
                  className="flex cursor-pointer flex-wrap items-center justify-between gap-3 px-4 py-3 transition-colors hover:bg-[#F8FAFC] dark:hover:bg-[#182235]/60"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2 text-[11px] text-[#475569] dark:text-[#94A3B8]">
                      <span
                        className="h-2.5 w-2.5 rounded-full"
                        style={{backgroundColor: meta.color}}
                      />
                      <span className="font-semibold">{meta.shortLabel}</span>
                      <span className="text-[#0D9488] dark:text-[#14B8A6]">
                        {art.eventLocationLabel}
                      </span>
                      <span>· {art.sourceName}</span>
                    </div>
                    <p className="mt-1 text-sm font-semibold text-[#0F172A] dark:text-[#F1F5F9]">
                      {art.title}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-3 text-xs">
                    <span className="font-mono-num font-semibold text-[#2563EB] dark:text-[#3B82F6]">
                      {formatDistanceKm(art.distanceKm)}
                    </span>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onToggleSave(art);
                      }}
                      aria-label={art.saved ? 'Remove bookmark' : 'Save article'}
                      className="cursor-pointer rounded p-1 text-[#475569] hover:text-[#2563EB] dark:text-[#94A3B8] dark:hover:text-[#3B82F6]"
                    >
                      <Bookmark className={`h-4 w-4 ${art.saved ? 'fill-current text-[#2563EB] dark:text-[#3B82F6]' : ''}`} />
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}
    </div>
  );
}

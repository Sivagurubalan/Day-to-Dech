import {useMemo, useState} from 'react';
import {Crosshair, ExternalLink, MapPin, Shield} from 'lucide-react';
import {
  buildGoogleMapsUrl,
  buildOsmEmbedUrl,
  classifyGpsAccuracy,
  formatConfidenceArea,
  formatCoord,
  formatRelativeTime,
  getAccuracyCirclePercent,
} from '../shared';
import {Button, Card, ScreenHeader, SectionTitle, StatTile} from '../components/ui';
import {DayToDechLoader} from '../components/DayToDechLoader';
import {useApp} from '../store/AppContext';

export function ServicesScreen() {
  const {
    state,
    insights,
    navigate,
    showToast,
    addReminder,
    quickLog,
    undoHabitLog,
    dispatchCaregiverCheckin,
    detectGpsLocation,
  } = useApp();
  const [gpsBusy, setGpsBusy] = useState(false);

  const primaryCaregiver = state.contacts.find((c) => c.notifyOnCritical) ?? state.contacts[0];
  const billingEmails = useMemo(
    () =>
      state.emails.filter(
        (m) =>
          m.categoryId === 'cat-bills' ||
          /(bill|invoice|due|payment)/i.test(`${m.subject} ${m.snippet}`),
      ),
    [state.emails],
  );
  const loc = state.userLocation;
  const hasCoords =
    typeof loc.latitude === 'number' &&
    Number.isFinite(loc.latitude) &&
    typeof loc.longitude === 'number' &&
    Number.isFinite(loc.longitude);
  const accuracy = classifyGpsAccuracy(loc.accuracyMeters);
  const districtLabel = loc.district || loc.city || 'Local area';
  const fullAddress =
    [loc.streetAddress, loc.neighborhood, loc.city, loc.district, loc.state, loc.postalCode]
      .filter((part, idx, arr) => Boolean(part) && arr.indexOf(part) === idx)
      .join(', ') || 'Not resolved yet';

  const circlePct = getAccuracyCirclePercent(loc.accuracyMeters);

  const quickSchedule = (title: string, category: 'health' | 'admin' | 'focus') => {
    addReminder({
      title,
      category,
      tier: category === 'health' ? 'important' : 'routine',
      scheduleType: 'fixed',
      time: '10:00',
      timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC',
      enabled: true,
    });
    showToast(`Added "${title}" to reminders`);
  };

  return (
    <div className="space-y-6 dtd-enter">
      <ScreenHeader
        eyebrow="Utilities & Location"
        title="Services"
        subtitle="High-accuracy GPS map telemetry, caregiver check-ins, bills, and local shortcuts."
      />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card className="lg:col-span-2">
          <SectionTitle
            title="GPS precision & live map accuracy"
            icon={<Shield className="h-4 w-4" />}
            right={
              <span className={`text-xs font-semibold ${accuracy.textClass}`}>
                {accuracy.label}
                {typeof loc.accuracyMeters === 'number' ? ` · ±${loc.accuracyMeters} m` : ''}
              </span>
            }
          />

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-5">
            {/* Map preview */}
            <div className="lg:col-span-3">
              {hasCoords ? (
                <div className="space-y-2.5">
                  <div className="relative h-72 w-full overflow-hidden rounded-lg border border-[#E4E4E7] bg-[#E4E4E7] dark:border-[#222228] dark:bg-[#09090B]">
                    <iframe
                      title="OpenStreetMap GPS Accuracy View"
                      src={buildOsmEmbedUrl(loc.latitude!, loc.longitude!, loc.accuracyMeters)}
                      className="h-full w-full border-0"
                      loading="lazy"
                    />
                    {/* Visual accuracy radius ring scaled proportionally to the map frame */}
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-0 flex items-center justify-center"
                    >
                      <div
                        style={{width: `${circlePct}%`, aspectRatio: '1 / 1'}}
                        className="max-h-[82%] max-w-[82%] rounded-full border-2 border-[#09090B]/80 bg-[#09090B]/12 dark:border-white/85 dark:bg-white/15"
                      />
                    </div>
                    {gpsBusy ? (
                      <div className="absolute inset-0 z-10 flex items-center justify-center bg-[#F4F4F5]/90 backdrop-blur-md dark:bg-[#09090B]/90">
                        <DayToDechLoader variant="compact" message="Refining GPS service" />
                      </div>
                    ) : null}
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#52525B] dark:text-[#A1A1AA]">
                    <span>
                      Ring shows approximate ±{loc.accuracyMeters ?? 100} m uncertainty radius (
                      {formatConfidenceArea(loc.accuracyMeters)}).
                    </span>
                    <div className="flex items-center gap-3">
                      <a
                        href={buildGoogleMapsUrl(loc.latitude!, loc.longitude!)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 font-medium text-[#09090B] hover:underline dark:text-white"
                      >
                        Open in Google Maps
                        <ExternalLink className="h-3 w-3" />
                      </a>
                      <a
                        href={`https://www.openstreetmap.org/?mlat=${loc.latitude!.toFixed(
                          6,
                        )}&mlon=${loc.longitude!.toFixed(6)}#map=17/${loc.latitude!.toFixed(
                          6,
                        )}/${loc.longitude!.toFixed(6)}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 font-medium text-[#52525B] hover:underline dark:text-[#A1A1AA]"
                      >
                        OpenStreetMap
                        <ExternalLink className="h-3 w-3" />
                      </a>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="relative flex h-72 flex-col items-center justify-center gap-3 overflow-hidden rounded-lg border border-dashed border-[#D4D4D8] bg-[#E4E4E7]/45 p-6 text-center dark:border-[#32323A] dark:bg-[#16161A]/35">
                  {gpsBusy ? (
                    <DayToDechLoader variant="compact" message="Locating GPS service" />
                  ) : (
                    <>
                      <MapPin className="h-8 w-8 text-[#09090B] dark:text-white" />
                      <div className="space-y-1">
                        <p className="text-sm font-semibold text-[#09090B] dark:text-[#E4E4E7]">
                          No live GPS coordinates yet
                        </p>
                        <p className="max-w-sm text-xs text-[#52525B] dark:text-[#A1A1AA]">
                          Tap Refine GPS to run a multi-sample high-accuracy fix and display your live
                          precision map and uncertainty radius.
                        </p>
                      </div>
                      <Button
                        tone="primary"
                        size="sm"
                        disabled={gpsBusy}
                        onClick={async () => {
                          setGpsBusy(true);
                          const r = await detectGpsLocation();
                          setGpsBusy(false);
                          showToast(r.message);
                        }}
                      >
                        <Crosshair className="h-3.5 w-3.5" />
                        Lock GPS location
                      </Button>
                    </>
                  )}
                </div>
              )}
            </div>

            {/* Precision breakdown & caregiver controls */}
            <div className="flex flex-col justify-between lg:col-span-2">
              <div className="space-y-4">
                <div>
                  <div className="mb-1.5 flex items-center justify-between text-xs">
                    <span className="font-medium text-[#09090B] dark:text-[#E4E4E7]">
                      Accuracy score
                    </span>
                    <span className="font-mono-num text-[#52525B] dark:text-[#A1A1AA]">
                      {accuracy.score}%
                    </span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-[#E4E4E7] dark:bg-[#222228]">
                    <div
                      style={{width: `${accuracy.score}%`}}
                      className={`h-full transition-all duration-500 ${accuracy.barClass}`}
                    />
                  </div>
                  <p className="mt-1.5 text-xs text-[#52525B] dark:text-[#A1A1AA]">
                    {accuracy.detail}
                  </p>
                </div>

                <dl className="divide-y divide-[#E4E4E7] text-xs dark:divide-[#222228]">
                  <div className="flex justify-between gap-4 py-2">
                    <dt className="text-[#52525B] dark:text-[#A1A1AA]">Coordinates</dt>
                    <dd className="font-mono-num font-medium text-[#09090B] dark:text-[#E4E4E7]">
                      {hasCoords
                        ? `${formatCoord(loc.latitude, 6)}, ${formatCoord(loc.longitude, 6)}`
                        : '—'}
                    </dd>
                  </div>
                  <div className="flex justify-between gap-4 py-2">
                    <dt className="text-[#52525B] dark:text-[#A1A1AA]">Error radius / Area</dt>
                    <dd className="font-mono-num font-medium text-[#09090B] dark:text-[#E4E4E7]">
                      {typeof loc.accuracyMeters === 'number'
                        ? `±${loc.accuracyMeters} m · ${formatConfidenceArea(loc.accuracyMeters)}`
                        : '—'}
                    </dd>
                  </div>
                  <div className="flex justify-between gap-4 py-2">
                    <dt className="shrink-0 text-[#52525B] dark:text-[#A1A1AA]">Resolved address</dt>
                    <dd className="text-right font-medium text-[#09090B] dark:text-[#E4E4E7]">
                      {fullAddress}
                    </dd>
                  </div>
                  <div className="flex justify-between gap-4 py-2">
                    <dt className="text-[#52525B] dark:text-[#A1A1AA]">Fix / Samples</dt>
                    <dd className="font-medium text-[#09090B] dark:text-[#E4E4E7]">
                      {loc.fixSource === 'gps'
                        ? 'GNSS / GPS'
                        : loc.fixSource === 'network'
                          ? 'Network / Wi-Fi'
                          : 'Manual'}
                      {loc.sampleCount ? ` · ${loc.sampleCount} samples` : ''}
                    </dd>
                  </div>
                  {typeof loc.altitudeMeters === 'number' || typeof loc.speedMps === 'number' ? (
                    <div className="flex justify-between gap-4 py-2">
                      <dt className="text-[#52525B] dark:text-[#A1A1AA]">Altitude / Speed</dt>
                      <dd className="font-mono-num font-medium text-[#09090B] dark:text-[#E4E4E7]">
                        {typeof loc.altitudeMeters === 'number' ? `${loc.altitudeMeters} m` : '—'}
                        {' · '}
                        {typeof loc.speedMps === 'number'
                          ? `${(loc.speedMps * 3.6).toFixed(1)} km/h`
                          : '0 km/h'}
                      </dd>
                    </div>
                  ) : null}
                  <div className="flex justify-between gap-4 py-2">
                    <dt className="text-[#52525B] dark:text-[#A1A1AA]">Primary contact</dt>
                    <dd className="font-medium text-[#09090B] dark:text-[#E4E4E7]">
                      {primaryCaregiver
                        ? `${primaryCaregiver.name} (${primaryCaregiver.relation})`
                        : 'Not set'}
                    </dd>
                  </div>
                  <div className="flex justify-between gap-4 py-2">
                    <dt className="text-[#52525B] dark:text-[#A1A1AA]">Last updated</dt>
                    <dd className="font-mono-num text-[#09090B] dark:text-[#E4E4E7]">
                      {loc.updatedAt ? formatRelativeTime(loc.updatedAt) : 'Never'}
                      {loc.geocodeSource ? ` · ${loc.geocodeSource}` : ''}
                    </dd>
                  </div>
                </dl>
              </div>

              <div className="mt-4 space-y-3">
                <div className="flex flex-wrap gap-2">
                  <Button
                    tone="primary"
                    size="sm"
                    disabled={gpsBusy}
                    onClick={async () => {
                      setGpsBusy(true);
                      const r = await detectGpsLocation();
                      setGpsBusy(false);
                      showToast(r.message);
                    }}
                  >
                    <Crosshair className="h-3.5 w-3.5" />
                    {gpsBusy ? 'Refining GPS…' : hasCoords ? 'Refine GPS' : 'Locate me'}
                  </Button>
                  <Button
                    tone="danger"
                    size="sm"
                    onClick={() => {
                      dispatchCaregiverCheckin();
                      showToast('Caregiver check-in logged');
                    }}
                  >
                    Send check-in
                  </Button>
                  <Button tone="secondary" size="sm" onClick={() => navigate('News')}>
                    Smart News Map
                  </Button>
                </div>

                {state.mobileAlertsLog.length > 0 ? (
                  <div className="space-y-1 border-t border-[#E4E4E7] pt-3 text-xs text-[#52525B] dark:border-[#222228] dark:text-[#A1A1AA]">
                    {state.mobileAlertsLog.slice(0, 2).map((log) => (
                      <p key={log.id}>
                        <span className="font-medium text-[#09090B] dark:text-[#E4E4E7]">
                          {log.contactName}:
                        </span>{' '}
                        {log.message}
                      </p>
                    ))}
                  </div>
                ) : null}
              </div>
            </div>
          </div>
        </Card>

        <Card>
          <SectionTitle title="Bills & deadlines" />
          <div className="grid grid-cols-2 gap-4">
            <StatTile label="Tracked bills" value={billingEmails.length} />
            <StatTile label="Email vault" value={state.emailVault.locked ? 'Locked' : 'Open'} />
          </div>
          <div className="mt-5 flex flex-wrap gap-2">
            <Button tone="primary" size="sm" onClick={() => navigate('Queries')}>
              Open Queries
            </Button>
            <Button
              tone="secondary"
              size="sm"
              onClick={() => quickSchedule('Monthly utility bill check', 'admin')}
            >
              Add bill reminder
            </Button>
          </div>
        </Card>

        <Card>
          <SectionTitle title={`Local reminders · ${districtLabel}`} />
          <p className="text-sm text-[#52525B] dark:text-[#A1A1AA]">
            Schedule quick errands tied to your active area.
          </p>
          <div className="mt-4 flex flex-wrap gap-2">
            <Button
              tone="secondary"
              size="sm"
              onClick={() => quickSchedule(`Clinic checkup (${districtLabel})`, 'health')}
            >
              Clinic checkup
            </Button>
            <Button
              tone="secondary"
              size="sm"
              onClick={() => quickSchedule(`Civic renewal (${districtLabel})`, 'admin')}
            >
              Civic paperwork
            </Button>
            <Button tone="ghost" size="sm" onClick={() => navigate('Today')}>
              View briefing
            </Button>
          </div>
        </Card>

        <Card>
          <SectionTitle title={`Quick check-ins · ${insights.streak}-day streak`} />
          <p className="text-sm text-[#52525B] dark:text-[#A1A1AA]">
            Record a completed daily habit in one click.
          </p>
          <div className="mt-4 flex flex-wrap gap-2">
            <Button
              tone="secondary"
              size="sm"
              onClick={() => {
                const hid = quickLog('health');
                showToast('Logged hydration break', () => undoHabitLog(hid));
              }}
            >
              Hydration
            </Button>
            <Button
              tone="secondary"
              size="sm"
              onClick={() => {
                const hid = quickLog('focus');
                showToast('Logged focus check-in', () => undoHabitLog(hid));
              }}
            >
              Focus
            </Button>
            <Button
              tone="secondary"
              size="sm"
              onClick={() => {
                const hid = quickLog('chores');
                showToast('Logged daily chore', () => undoHabitLog(hid));
              }}
            >
              Chore
            </Button>
          </div>
        </Card>
      </div>
    </div>
  );
}

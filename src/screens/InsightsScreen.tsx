import {CATEGORY_META} from '../shared';
import {Card, ScreenHeader, SectionTitle, StatTile} from '../components/ui';
import {useApp} from '../store/AppContext';

export function InsightsScreen() {
  const {state, insights} = useApp();
  const maxDayVal = Math.max(
    1,
    ...insights.thisWeek.map((d) => d.minutes + d.completions * 15),
    ...insights.lastWeek.map((d) => d.minutes + d.completions * 15),
  );
  const labels = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

  const radius = 50;
  const circumference = 2 * Math.PI * radius;
  let offsetAcc = 0;

  return (
    <div className="space-y-6 dtd-enter">
      <ScreenHeader
        eyebrow="Analytics"
        title="Insights"
        subtitle="Category breakdown and weekly adherence calculated from one dataset."
      />

      <Card>
        <div className="grid grid-cols-2 gap-5 sm:grid-cols-4">
          <StatTile label="Current streak" value={`${insights.streak}d`} />
          <StatTile label="Adherence" value={`${Math.round(insights.completionRate * 100)}%`} />
          <StatTile label="Focus minutes" value={insights.totalMinutes} />
          <StatTile label="Completed sessions" value={state.sessions.length} />
        </div>
      </Card>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <Card className="lg:col-span-5">
          <SectionTitle title="Category share" />
          {insights.slices.length === 0 ? (
            <p className="py-10 text-center text-sm text-[#475569] dark:text-[#94A3B8]">
              Complete a focus block or log a habit to populate this chart.
            </p>
          ) : (
            <div className="flex flex-col items-center gap-5 sm:flex-row">
              <svg viewBox="0 0 132 132" className="h-32 w-32 shrink-0 -rotate-90">
                <circle
                  cx="66"
                  cy="66"
                  r={radius}
                  fill="none"
                  stroke="currentColor"
                  className="text-[#E2E8F0] dark:text-[#1E293B]"
                  strokeWidth="14"
                />
                {insights.slices.map((s) => {
                  const pct = s.share > 0 ? s.share : 1 / insights.slices.length;
                  const len = pct * circumference;
                  const curOffset = -offsetAcc;
                  offsetAcc += len;
                  return (
                    <circle
                      key={s.category}
                      cx="66"
                      cy="66"
                      r={radius}
                      fill="none"
                      stroke={CATEGORY_META[s.category].color}
                      strokeWidth="14"
                      strokeDasharray={`${len} ${circumference}`}
                      strokeDashoffset={curOffset}
                    />
                  );
                })}
              </svg>
              <div className="w-full space-y-2 text-xs">
                {insights.slices.map((s) => (
                  <div key={s.category} className="flex items-center justify-between gap-2">
                    <span className="flex items-center gap-2 font-medium text-[#0F172A] dark:text-[#F1F5F9]">
                      <span
                        className="h-2 w-2 rounded-full"
                        style={{backgroundColor: CATEGORY_META[s.category].color}}
                      />
                      {s.label}
                    </span>
                    <span className="font-mono-num text-[#475569] dark:text-[#94A3B8]">
                      {s.minutes}m / {s.completions}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </Card>

        <Card className="lg:col-span-7">
          <SectionTitle title="Weekly activity (this week vs last week)" />
          <div className="mt-2 grid h-48 grid-cols-7 items-end gap-2">
            {insights.thisWeek.map((day, idx) => {
              const last = insights.lastWeek[idx];
              const thisScore = day.minutes + day.completions * 15;
              const lastScore = last ? last.minutes + last.completions * 15 : 0;
              const thisH = Math.max(4, Math.round((thisScore / maxDayVal) * 100));
              const lastH = Math.max(3, Math.round((lastScore / maxDayVal) * 100));
              return (
                <div key={day.date} className="flex h-full flex-col items-center justify-end gap-2">
                  <div className="flex h-36 w-full items-end justify-center gap-1">
                    <div
                      title={`Last week: ${lastScore}`}
                      className="w-2.5 rounded-t bg-[#E2E8F0] dark:bg-[#1E293B]"
                      style={{height: `${lastH}%`}}
                    />
                    <div
                      title={`This week: ${day.minutes}m, ${day.completions} completed`}
                      className="w-3 rounded-t bg-[#2563EB] dark:bg-[#3B82F6]"
                      style={{height: `${thisH}%`}}
                    />
                  </div>
                  <span className="text-xs font-medium text-[#475569] dark:text-[#94A3B8]">
                    {labels[idx]}
                  </span>
                </div>
              );
            })}
          </div>
        </Card>
      </div>

      <Card>
        <SectionTitle title={`Focus sessions (${state.sessions.length})`} />
        {state.sessions.length === 0 ? (
          <p className="text-sm text-[#475569] dark:text-[#94A3B8]">No sessions logged yet.</p>
        ) : (
          <div className="divide-y divide-[#E2E8F0] dark:divide-[#1E293B]">
            {state.sessions.slice(0, 12).map((s) => (
              <div key={s.id} className="flex items-center justify-between py-2.5 text-sm first:pt-0 last:pb-0">
                <span className="font-medium text-[#0F172A] dark:text-[#F1F5F9]">
                  {CATEGORY_META[s.category].label}
                </span>
                <span className="font-mono-num text-xs font-semibold text-[#475569] dark:text-[#94A3B8]">
                  {s.minutes} min
                </span>
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}

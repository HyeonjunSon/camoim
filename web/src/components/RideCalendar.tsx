import Link from 'next/link';
import type { Lang } from '@/lib/i18n/lang';
import { WEEKDAY_HEADERS, addMonths, monthGrid, monthTitle } from '@/lib/rides';

/**
 * Month calendar for the carpool board. Server-rendered links only: each day is a
 * `?day=` link, so filtering works without client JS and survives reload/back.
 * Days with trips carry a count; tapping the selected day again clears it.
 */
export default function RideCalendar({
  month,
  minMonth,
  maxMonth,
  today,
  selected,
  counts,
  lang,
  dayHref,
  monthHref,
  labels,
}: {
  month: string;
  minMonth: string;
  maxMonth: string;
  today: string;
  selected?: string;
  counts: Record<string, number>;
  lang: Lang;
  dayHref: (day: string | null) => string;
  monthHref: (month: string) => string;
  labels: { prev: string; next: string; today: string; anyDay: string };
}) {
  const weeks = monthGrid(month);
  const prev = addMonths(month, -1);
  const next = addMonths(month, 1);
  const arrow =
    'flex size-8 items-center justify-center rounded-full text-xl leading-none text-ink-3 hover:bg-field aria-disabled:pointer-events-none aria-disabled:opacity-30';

  return (
    <section className="rounded-card border border-line-soft bg-surface p-4" aria-label={monthTitle(month, lang)}>
      <div className="flex items-center justify-between">
        <Link href={monthHref(prev)} aria-label={labels.prev} aria-disabled={prev < minMonth} className={arrow} scroll={false}>
          ‹
        </Link>
        <h2 className="text-[15px] font-bold">{monthTitle(month, lang)}</h2>
        <Link href={monthHref(next)} aria-label={labels.next} aria-disabled={next > maxMonth} className={arrow} scroll={false}>
          ›
        </Link>
      </div>

      <table className="mt-2 w-full table-fixed border-collapse text-center">
        <thead>
          <tr>
            {WEEKDAY_HEADERS[lang].map((d, i) => (
              <th
                key={d}
                scope="col"
                className={`pb-1.5 text-[11.5px] font-semibold ${i === 0 ? 'text-[#DC2626]' : i === 6 ? 'text-[#2563EB]' : 'text-muted'}`}
              >
                {d}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {weeks.map((week, wi) => (
            <tr key={wi}>
              {week.map((day, di) => {
                if (!day) return <td key={di} />;
                const past = day < today;
                const on = day === selected;
                const count = counts[day] ?? 0;
                const num = Number(day.slice(8));
                const base = 'mx-auto flex h-10 w-full max-w-10 flex-col items-center justify-center rounded-[10px] text-[14px]';
                if (past) {
                  return (
                    <td key={day} className="p-0.5">
                      <span className={`${base} text-line-strong`}>{num}</span>
                    </td>
                  );
                }
                return (
                  <td key={day} className="p-0.5">
                    <Link
                      href={dayHref(on ? null : day)}
                      scroll={false}
                      aria-current={on ? 'date' : undefined}
                      aria-label={`${day}${count ? ` (${count})` : ''}`}
                      className={`${base} font-semibold ${
                        on
                          ? 'bg-brand-strong text-white'
                          : day === today
                            ? 'text-brand-ink ring-1 ring-brand-strong/40 hover:bg-brand-tint'
                            : 'text-ink-2 hover:bg-field'
                      }`}
                    >
                      <span className="leading-none">{num}</span>
                      <span
                        className={`mt-1 h-1.5 w-1.5 rounded-full ${count ? (on ? 'bg-white' : 'bg-brand-strong') : 'bg-transparent'}`}
                        aria-hidden
                      />
                    </Link>
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>

      <div className="mt-2 flex items-center justify-between text-[12.5px]">
        <Link href={monthHref(today.slice(0, 7))} scroll={false} className="font-semibold text-brand-ink hover:underline">
          {labels.today}
        </Link>
        {selected ? (
          <Link href={dayHref(null)} scroll={false} className="font-semibold text-muted hover:text-ink-3">
            {labels.anyDay}
          </Link>
        ) : null}
      </div>
    </section>
  );
}

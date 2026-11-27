'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import Field, { buttonClass, inputClass } from './Field';
import { useLang, useMessages } from '@/lib/i18n/client';
import {
  RIDE_AREA_GROUPS, RIDE_LIMITS, RIDE_RESORTS, RIDE_TIME_SLOTS, addDaysToKey,
  torontoDateKey, torontoInstant, torontoTime, type Ride, type RideRole,
} from '@/lib/rides';

const range = (from: number, to: number) => Array.from({ length: to - from + 1 }, (_, i) => from + i);

/** Create or edit a ski carpool trip. Dates and times are entered as Toronto time. */
export default function RideForm({ groupId, ride }: { groupId: string; ride?: Ride }) {
  const router = useRouter();
  const lang = useLang();
  const m = useMessages().ride;
  const editing = !!ride;
  const today = torontoDateKey(new Date());

  const [role, setRole] = useState<RideRole>(ride?.role ?? 'driver');
  const [fromArea, setFromArea] = useState(ride?.fromArea ?? '');
  const [toResort, setToResort] = useState(ride?.toResort ?? '');
  const [fromSpot, setFromSpot] = useState(ride?.fromSpot ?? '');
  const [date, setDate] = useState(ride ? torontoDateKey(ride.departAt) : '');
  const [time, setTime] = useState(ride && !ride.flexible ? torontoTime(ride.departAt) : '07:00');
  const [flexible, setFlexible] = useState(ride?.flexible ?? false);
  const [returnDate, setReturnDate] = useState(ride?.returnAt ? torontoDateKey(ride.returnAt) : '');
  const [returnTime, setReturnTime] = useState(ride?.returnAt ? torontoTime(ride.returnAt) : '17:00');
  const [seats, setSeats] = useState(ride?.seats ?? 3);
  const [price, setPrice] = useState(ride?.pricePerSeat != null ? String(ride.pricePerSeat) : '');
  const [skis, setSkis] = useState(ride?.skis ?? 0);
  const [luggage, setLuggage] = useState(ride?.luggage ?? 0);
  const [note, setNote] = useState(ride?.note ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const label = (o: { ko: string; en: string }) => (lang === 'en' ? o.en : o.ko);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!fromArea || !toResort || !date) return setError(m.pickRequired);
    // Flexible trips are stored at noon; the server keeps them listed for the rest of that day
    const departAt = torontoInstant(date, flexible ? '12:00' : time);
    const returnAt = returnDate ? torontoInstant(returnDate, returnTime) : null;
    const body = {
      role, fromArea, toResort, fromSpot: fromSpot.trim(),
      departAt: departAt.toISOString(),
      returnAt: returnAt ? returnAt.toISOString() : null,
      flexible, seats, skis, luggage, note: note.trim(),
      pricePerSeat: role === 'driver' && price.trim() !== '' ? Number(price) : null,
    };
    setBusy(true);
    try {
      const url = editing ? `/api/bff/groups/${groupId}/rides/${ride.id}` : `/api/bff/groups/${groupId}/rides`;
      const res = await fetch(url, {
        method: editing ? 'PUT' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.message || m.failed);
      router.push(`/groups/${groupId}/rides/${json.data.id}`);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : m.failed);
      setBusy(false);
    }
  }

  const select = `${inputClass} appearance-auto`;

  return (
    <form onSubmit={submit} className="flex flex-col gap-5">
      <fieldset>
        <legend className="block text-[13.5px] font-semibold text-ink-3">{m.role}</legend>
        <div className="mt-1.5 grid grid-cols-2 gap-2">
          {(['driver', 'passenger'] as const).map((r) => (
            <label
              key={r}
              className={`flex h-12 cursor-pointer items-center justify-center rounded-control border text-[15px] font-semibold ${
                role === r ? 'border-brand-strong bg-brand-tint text-brand-ink' : 'border-line-strong text-ink-2 hover:bg-field'
              }`}
            >
              <input type="radio" name="role" value={r} checked={role === r} onChange={() => setRole(r)} className="sr-only" />
              {r === 'driver' ? m.iAmDriver : m.iAmPassenger}
            </label>
          ))}
        </div>
      </fieldset>

      <div className="grid gap-4 sm:grid-cols-2">
        <Field id="ride-from" label={m.from}>
          <select id="ride-from" className={select} value={fromArea} onChange={(e) => setFromArea(e.target.value)} required>
            <option value="">{m.from}</option>
            {RIDE_AREA_GROUPS.map((g) => (
              <optgroup key={g.key} label={label(g)}>
                {g.areas.map((a) => <option key={a.key} value={a.key}>{label(a)}</option>)}
              </optgroup>
            ))}
          </select>
        </Field>
        <Field id="ride-to" label={m.to}>
          <select id="ride-to" className={select} value={toResort} onChange={(e) => setToResort(e.target.value)} required>
            <option value="">{m.to}</option>
            {RIDE_RESORTS.map((r) => <option key={r.key} value={r.key}>{label(r)}</option>)}
          </select>
        </Field>
      </div>

      <Field id="ride-spot" label={m.fromSpot}>
        <input id="ride-spot" className={inputClass} value={fromSpot} maxLength={RIDE_LIMITS.spotMax}
          placeholder={m.fromSpotPh} onChange={(e) => setFromSpot(e.target.value)} />
      </Field>

      <div className="grid gap-4 sm:grid-cols-2">
        <Field id="ride-date" label={m.date} hint={m.timesNote}>
          <input id="ride-date" type="date" className={inputClass} value={date} min={today}
            max={addDaysToKey(today, 180)} onChange={(e) => setDate(e.target.value)} required />
        </Field>
        <Field id="ride-time" label={m.time}>
          <select id="ride-time" className={select} value={time} disabled={flexible} onChange={(e) => setTime(e.target.value)}>
            {RIDE_TIME_SLOTS.map((s) => <option key={s} value={s}>{s}</option>)}
          </select>
        </Field>
      </div>
      <label className="-mt-2 flex items-center gap-2 text-[14.5px] text-ink-2">
        <input type="checkbox" checked={flexible} onChange={(e) => setFlexible(e.target.checked)} className="size-4" />
        {m.flexible}
      </label>

      <div className="grid gap-4 sm:grid-cols-2">
        <Field id="ride-return-date" label={m.returnTrip}>
          <input id="ride-return-date" type="date" className={inputClass} value={returnDate}
            min={date || today} max={date ? addDaysToKey(date, 14) : undefined}
            onChange={(e) => setReturnDate(e.target.value)} />
        </Field>
        <Field id="ride-return-time" label={m.returnTime}>
          <select id="ride-return-time" className={select} value={returnTime} disabled={!returnDate}
            onChange={(e) => setReturnTime(e.target.value)}>
            {RIDE_TIME_SLOTS.map((s) => <option key={s} value={s}>{s}</option>)}
          </select>
        </Field>
      </div>

      <div className="grid gap-4 grid-cols-3">
        <Field id="ride-seats" label={role === 'driver' ? m.seatsDriver : m.seatsPassenger}>
          <select id="ride-seats" className={select} value={seats} onChange={(e) => setSeats(Number(e.target.value))}>
            {range(1, RIDE_LIMITS.seatsMax).map((n) => <option key={n} value={n}>{n}</option>)}
          </select>
        </Field>
        <Field id="ride-skis" label={m.skis}>
          <select id="ride-skis" className={select} value={skis} onChange={(e) => setSkis(Number(e.target.value))}>
            {range(0, RIDE_LIMITS.gearMax).map((n) => <option key={n} value={n}>{n}</option>)}
          </select>
        </Field>
        <Field id="ride-luggage" label={m.luggage}>
          <select id="ride-luggage" className={select} value={luggage} onChange={(e) => setLuggage(Number(e.target.value))}>
            {range(0, RIDE_LIMITS.gearMax).map((n) => <option key={n} value={n}>{n}</option>)}
          </select>
        </Field>
      </div>

      {role === 'driver' ? (
        <Field id="ride-price" label={m.price}>
          <input id="ride-price" inputMode="numeric" className={inputClass} value={price} placeholder="30"
            onChange={(e) => setPrice(e.target.value.replace(/[^0-9]/g, '').slice(0, 3))} />
        </Field>
      ) : null}

      <Field id="ride-note" label={m.note}>
        <textarea id="ride-note" rows={4} maxLength={RIDE_LIMITS.noteMax} value={note} placeholder={m.notePh}
          onChange={(e) => setNote(e.target.value)}
          className="w-full rounded-control border border-line-strong bg-surface px-3.5 py-3 text-[15px] text-ink outline-none placeholder:text-muted focus:border-brand-strong" />
      </Field>

      <p className="text-[13px] leading-relaxed text-muted">{m.safety}</p>

      {error ? <p role="alert" className="text-[13.5px] text-danger">{error}</p> : null}

      <button type="submit" disabled={busy} className={buttonClass}>
        {busy ? m.saving : editing ? m.save : m.submit}
      </button>
    </form>
  );
}

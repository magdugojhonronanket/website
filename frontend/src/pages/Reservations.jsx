import { useEffect, useState } from 'react';
import { api } from '../api';
import { useList, Pager, Notice, Badge, Bay, fmtDateTime, toInput, localInput, peso } from '../ui';

const STATUSES = ['reserved', 'checked_in', 'completed', 'cancelled', 'expired'];
const STATUS_TEXT = {
  reserved: 'Reserved', checked_in: 'Checked in', completed: 'Completed',
  cancelled: 'Cancelled', expired: 'Expired (no-show)',
};

// ---------------------------------------------------------------- booking form
function BookingForm({ user, row, onDone, onCancel }) {
  const owner = row ? Number(row.user_id) : Number(user.id);

  const nextHour = new Date();
  nextHour.setHours(nextHour.getHours() + 1, 0, 0, 0);
  const inOneMore = new Date(nextHour.getTime() + 60 * 60 * 1000);

  const [vehicleId, setVehicleId] = useState(row ? String(row.vehicle_id) : '');
  const [slotId, setSlotId] = useState(row ? String(row.slot_id) : '');
  const [start, setStart] = useState(row ? toInput(row.start_time) : localInput(nextHour));
  const [end, setEnd] = useState(row ? toInput(row.end_time) : localInput(inOneMore));
  const [vehicles, setVehicles] = useState([]);
  const [slots, setSlots] = useState([]);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  // The owner's vehicles
  useEffect(() => {
    api.list('vehicles', { per_page: 100 })
      .then((r) => setVehicles(r.data.filter((v) => Number(v.user_id) === owner)))
      .catch((e) => setError(e.message));
  }, [owner]);

  // Slots: once start and end are valid, ask the API for slots that are FREE in that time window.
  const validRange = start && end && new Date(end) > new Date(start);
  useEffect(() => {
    const params = validRange ? { start, end, per_page: 100 } : { status: 'available', per_page: 100 };
    api.list('slots', params)
      .then((r) => {
        let list = r.data;
        // When rescheduling, keep the slot already booked (it overlaps with itself).
        if (row && !list.some((s) => Number(s.id) === Number(row.slot_id))) {
          list = [...list, { id: row.slot_id, slot_code: row.slot_code, area: row.area, hourly_rate: null }];
        }
        setSlots(list);
        setSlotId((cur) => (list.some((s) => String(s.id) === cur) ? cur : ''));
      })
      .catch((e) => setError(e.message));
  }, [start, end, validRange, row]);

  const slot = slots.find((s) => String(s.id) === slotId);
  const estimate = slot && slot.hourly_rate != null && validRange
    ? (Number(slot.hourly_rate) * (new Date(end) - new Date(start))) / 3600000
    : null;

  async function submit(e) {
    e.preventDefault();
    setError('');
    setBusy(true);
    const body = { vehicle_id: vehicleId, slot_id: slotId, start_time: start, end_time: end };
    try {
      if (row) await api.update('reservations', row.id, body);
      else await api.create('reservations', body);
      onDone(row ? 'Reservation updated.' : 'Slot reserved.');
    } catch (err) {
      setError(err.message); // example: "This slot is already reserved for that time"
      setBusy(false);
    }
  }

  return (
    <form className="panel form" onSubmit={submit}>
      <h2>{row ? 'Reschedule reservation' : 'Reserve a slot'}</h2>
      <div className="form-grid">
        <div className="field">
          <label htmlFor="r-start">Start</label>
          <input id="r-start" type="datetime-local" required value={start} onChange={(e) => setStart(e.target.value)} />
        </div>
        <div className="field">
          <label htmlFor="r-end">End</label>
          <input id="r-end" type="datetime-local" required value={end} onChange={(e) => setEnd(e.target.value)} />
        </div>
        <div className="field">
          <label htmlFor="r-vehicle">Vehicle</label>
          <select id="r-vehicle" required value={vehicleId} onChange={(e) => setVehicleId(e.target.value)}>
            <option value="">Choose a vehicle</option>
            {vehicles.map((v) => <option key={v.id} value={v.id}>{v.plate_number} ({v.model})</option>)}
          </select>
          {vehicles.length === 0 && <small>Add a vehicle first (Vehicles page).</small>}
        </div>
        <div className="field">
          <label htmlFor="r-slot">Slot</label>
          <select id="r-slot" required value={slotId} onChange={(e) => setSlotId(e.target.value)}>
            <option value="">{validRange ? 'Choose a free slot' : 'Choose a slot'}</option>
            {slots.map((s) => <option key={s.id} value={s.id}>{s.slot_code} · {s.area}</option>)}
          </select>
          <small>{validRange ? `${slots.length} slot${slots.length === 1 ? '' : 's'} free for this time.` : 'End must be after start.'}</small>
        </div>
      </div>
      {estimate !== null && <p className="estimate">Estimated fee: <strong>{peso(estimate)}</strong></p>}
      <Notice>{error}</Notice>
      <div className="actions">
        <button className="btn btn-primary" disabled={busy}>{busy ? 'Saving…' : row ? 'Save changes' : 'Reserve slot'}</button>
        <button type="button" className="btn" onClick={onCancel}>Cancel</button>
      </div>
    </form>
  );
}

// ---------------------------------------------------------------- the page
export default function Reservations({ user }) {
  const isAdmin = user.role === 'admin';
  const [q, setQ] = useState('');
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [date, setDate] = useState('');
  const [page, setPage] = useState(1);
  const [form, setForm] = useState(null);       // null | 'new' | a row (reschedule)
  const [message, setMessage] = useState(null);

  useEffect(() => {
    const t = setTimeout(() => { setSearch(q); setPage(1); }, 300);
    return () => clearTimeout(t);
  }, [q]);

  const { rows, total, pages, loading, error, reload } =
    useList('reservations', { q: search, status, date, page, per_page: 20 });

  async function setStatusOf(row, newStatus, confirmText) {
    if (confirmText && !window.confirm(confirmText)) return;
    try {
      await api.update('reservations', row.id, { status: newStatus });
      setMessage({ kind: 'ok', text: `Reservation ${STATUS_TEXT[newStatus].toLowerCase()}.` });
      reload();
    } catch (e) {
      setMessage({ kind: 'error', text: e.message });
    }
  }

  async function remove(row) {
    if (!window.confirm('Delete this reservation record?')) return;
    try {
      await api.remove('reservations', row.id);
      setMessage({ kind: 'ok', text: 'Reservation deleted.' });
      reload();
    } catch (e) {
      setMessage({ kind: 'error', text: e.message });
    }
  }

  // These only decide which buttons to SHOW. The PHP API enforces the real rules.
  const future = (r) => new Date(r.start_time.replace(' ', 'T')) > new Date();
  const canChange = (r) => r.status === 'reserved' && (isAdmin || future(r));

  return (
    <section>
      <div className="page-head">
        <h1>{isAdmin ? 'All reservations' : 'My reservations'}</h1>
        {!isAdmin && !form && (
          <button className="btn btn-accent" onClick={() => { setMessage(null); setForm('new'); }}>Reserve a slot</button>
        )}
      </div>

      {message && <Notice kind={message.kind}>{message.text}</Notice>}

      {form && (
        <BookingForm
          user={user}
          row={form === 'new' ? null : form}
          onCancel={() => setForm(null)}
          onDone={(text) => { setForm(null); setMessage({ kind: 'ok', text }); reload(); }}
        />
      )}

      <div className="toolbar">
        <input type="search" placeholder="Search plate, slot or driver" aria-label="Search"
               value={q} onChange={(e) => setQ(e.target.value)} />
        <select aria-label="Status" value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }}>
          <option value="">All statuses</option>
          {STATUSES.map((s) => <option key={s} value={s}>{STATUS_TEXT[s]}</option>)}
        </select>
        <input type="date" aria-label="Date" value={date} onChange={(e) => { setDate(e.target.value); setPage(1); }} />
      </div>

      <Notice>{error}</Notice>
      {loading && <p className="count">Loading…</p>}
      {!loading && !error && rows.length === 0 && (
        <p className="empty">{isAdmin ? 'No reservations match your filters.' : 'No reservations yet. Reserve a slot to get started.'}</p>
      )}

      {rows.length > 0 && (
        <table className="table">
          <thead>
            <tr>
              <th>Slot</th>
              {isAdmin && <th>Driver</th>}
              <th>Vehicle</th>
              <th>Start</th>
              <th>End</th>
              <th>Fee</th>
              <th>Status</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id}>
                <td data-label="Slot"><Bay code={r.slot_code} /> <span className="muted">{r.area}</span></td>
                {isAdmin && <td data-label="Driver">{r.driver_name}</td>}
                <td data-label="Vehicle">{r.plate_number}</td>
                <td data-label="Start">{fmtDateTime(r.start_time)}</td>
                <td data-label="End">{fmtDateTime(r.end_time)}</td>
                <td data-label="Fee">{peso(r.total_fee)}</td>
                <td data-label="Status"><Badge status={r.status} /></td>
                <td data-label="Actions" className="row-actions">
                  {isAdmin && r.status === 'reserved' && (
                    <button className="btn btn-small" onClick={() => setStatusOf(r, 'checked_in')}>Check in</button>
                  )}
                  {isAdmin && r.status === 'checked_in' && (
                    <button className="btn btn-small" onClick={() => setStatusOf(r, 'completed')}>Complete</button>
                  )}
                  {canChange(r) && (
                    <button className="btn btn-small" onClick={() => { setMessage(null); setForm(r); }}>Reschedule</button>
                  )}
                  {canChange(r) && (
                    <button className="btn btn-small btn-danger"
                            onClick={() => setStatusOf(r, 'cancelled', 'Cancel this reservation?')}>Cancel</button>
                  )}
                  {isAdmin && !['reserved', 'checked_in'].includes(r.status) && (
                     <button className="btn btn-small btn-danger" onClick={() => remove(r)}>Delete</button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      {!error && <Pager page={page} pages={pages} total={total} onPage={setPage} />}
    </section>
  );
}

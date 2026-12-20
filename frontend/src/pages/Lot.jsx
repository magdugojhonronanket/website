import { useCallback, useEffect, useState } from 'react';
import { api } from '../api';
import { Notice } from '../ui';
import CarTop from '../CarTop';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const clock = (s) => new Date(s.replace(' ', 'T')).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
const dayClock = (s) => new Date(s.replace(' ', 'T')).toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });

function SlotCard({ slot, isAdmin, leaving, busy, onCheckIn, onDone }) {
  const c = slot.current;
  const occupied = slot.state === 'occupied';

  return (
    <div className={`lot-slot lot-${slot.state}`}>
      <div className="bay-box">
        <span className="bay-code">{slot.slot_code}</span>

        {occupied && (
          <div className={`car-wrap ${leaving ? 'car-leave' : 'car-enter'}`}>
            <CarTop type={c.vehicle_type} seed={c.reservation_id}
                    label={c.plate_number ? `${c.plate_number} parked in ${slot.slot_code}` : `Car parked in ${slot.slot_code}`} />
          </div>
        )}
        {slot.state === 'maintenance' && <span className="bay-note">Under maintenance</span>}
        {slot.state === 'reserved' && <span className="bay-note">Waiting for the driver</span>}
      </div>

      <div className="slot-info">
        {slot.state === 'free' && (
          <>
            <span className="state state-free">Free</span>
            <span className="muted">{slot.next ? `Next booking ${dayClock(slot.next.start_time)}` : 'No bookings coming up'}</span>
          </>
        )}
        {slot.state === 'maintenance' && <span className="state state-maint">Closed</span>}
        {slot.state === 'reserved' && (
          <>
            <span className="state state-reserved">Reserved until {clock(c.end_time)}</span>
            {c.plate_number && <span className="muted">{c.plate_number}{c.driver_name && isAdmin ? ` · ${c.driver_name}` : ''}</span>}
            {c.mine && <span className="mine-tag">Your booking</span>}
          </>
        )}
        {occupied && (
          <>
            <span className="state state-occupied">{c.plate_number || 'Occupied'}</span>
            <span className="muted">
              {c.driver_name && isAdmin ? `${c.driver_name} · ` : ''}until {clock(c.end_time)}
            </span>
            {c.mine && <span className="mine-tag">Your car</span>}
          </>
        )}
      </div>

      {isAdmin && slot.state === 'reserved' && (
        <button className="btn btn-small" disabled={busy} onClick={() => onCheckIn(slot)}>Car arrived (check in)</button>
      )}
      {isAdmin && occupied && (
        <button className="btn btn-small btn-primary" disabled={busy} onClick={() => onDone(slot)}>Done parking</button>
      )}
      {!isAdmin && slot.state === 'free' && (
        <a className="btn btn-small btn-link" href="#reservations">Reserve</a>
      )}
    </div>
  );
}

export default function Lot({ user }) {
  const isAdmin = user.role === 'admin';
  const [slots, setSlots] = useState([]);
  const [error, setError] = useState('');
  const [message, setMessage] = useState(null);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState(null);
  const [leavingId, setLeavingId] = useState(null);
  const [q, setQ] = useState('');

  const load = useCallback(async () => {
    try {
      const r = await api.lot();
      setSlots(r.data);
      setError('');
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }, []);

  // Look again every 15 seconds so a car shows up or leaves without refreshing the page.
  // The first load runs on a timer too, so no state is set synchronously inside the effect.
  useEffect(() => {
    const first = setTimeout(load, 0);
    const t = setInterval(load, 15000);
    return () => { clearTimeout(first); clearInterval(t); };
  }, [load]);

  async function change(slot, status) {
    setMessage(null);
    setBusyId(slot.id);
    try {
      if (status === 'completed') {          // let the car drive away first
        setLeavingId(slot.id);
        await sleep(700);
      }
      await api.update('reservations', slot.current.reservation_id, { status });
      setMessage({
        kind: 'ok',
        text: status === 'completed' ? `Done parking. Slot ${slot.slot_code} is free again.` : `Car checked in to ${slot.slot_code}.`,
      });
      await load();
    } catch (e) {
      setMessage({ kind: 'error', text: e.message });
    } finally {
      setLeavingId(null);
      setBusyId(null);
    }
  }

  function done(slot) {
    const who = slot.current.plate_number || 'this car';
    if (window.confirm(`Mark ${who} as done parking? The car leaves ${slot.slot_code}.`)) change(slot, 'completed');
  }

  // Search by slot code, driver name or plate number.
  const term = q.trim().toLowerCase();
  const match = (s) => {
    if (!term) return true;
    const c = s.current || {};
    return [s.slot_code, c.plate_number, c.driver_name]
      .some((v) => v && String(v).toLowerCase().includes(term));
  };
  const shown = slots.filter(match);

  // Group the slots by area (Main Gate, Library, ...)
  const areas = [];
  shown.forEach((s) => {
    let g = areas.find((a) => a.name === s.area);
    if (!g) { g = { name: s.area, slots: [] }; areas.push(g); }
    g.slots.push(s);
  });

  const count = (state) => slots.filter((s) => s.state === state).length;

  return (
    <section>
      <div className="page-head">
        <h1>Parking lot</h1>
        <button className="btn" onClick={load}>Refresh</button>
      </div>

      <div className="toolbar">
        <input type="search" placeholder="Search slot, driver or plate"
               aria-label="Search slot, driver or plate number"
               value={q} onChange={(e) => setQ(e.target.value)} />
      </div>

      <ul className="lot-legend" aria-label="Legend">
        <li><span className="dot dot-free" /> Free ({count('free')})</li>
        <li><span className="dot dot-reserved" /> Reserved ({count('reserved')})</li>
        <li><span className="dot dot-occupied" /> Parked ({count('occupied')})</li>
        <li><span className="dot dot-maint" /> Closed ({count('maintenance')})</li>
      </ul>

      {message && <Notice kind={message.kind}>{message.text}</Notice>}
      <Notice>{error}</Notice>
      {loading && <p className="count">Loading…</p>}
      {!loading && !error && slots.length === 0 && <p className="empty">No parking slots yet.</p>}
      {!loading && !error && slots.length > 0 && shown.length === 0 && (
        <p className="empty">No slots match your search.</p>
      )}

      {areas.map((a) => (
        <div className="lot-area" key={a.name}>
          <h2>{a.name}</h2>
          <div className="lot-grid">
            {a.slots.map((s) => (
              <SlotCard key={s.id} slot={s} isAdmin={isAdmin}
                        leaving={leavingId === s.id} busy={busyId === s.id}
                        onCheckIn={(slot) => change(slot, 'checked_in')} onDone={done} />
            ))}
          </div>
        </div>
      ))}
    </section>
  );
}

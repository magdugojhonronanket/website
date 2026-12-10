/* eslint-disable react-refresh/only-export-components -- this file is the shared UI kit: components plus formatting helpers and the data hook */
import { useCallback, useEffect, useState } from 'react';
import { api } from './api';

// ---------- formatting ----------
export const peso = (n) => `₱${Number(n).toFixed(2)}`;

export function fmtDateTime(s) {
  if (!s) return '';
  return new Date(s.replace(' ', 'T')).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' });
}

// "2026-12-02 09:00:00" -> "2026-12-02T09:00" (what <input type="datetime-local"> wants)
export const toInput = (s) => s.replace(' ', 'T').slice(0, 16);

export function localInput(d) {
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
}

// ---------- small display pieces ----------
const STATUS_LABELS = {
  available: 'Available',
  maintenance: 'Under maintenance',
  reserved: 'Reserved',
  checked_in: 'Checked in',
  completed: 'Completed',
  cancelled: 'Cancelled',
  expired: 'Expired (no-show)',
};

export const Badge = ({ status }) => (
  <span className={`badge badge-${status}`}>{STATUS_LABELS[status] || status}</span>
);

// A slot code drawn like a parking bay: painted yellow lines on both sides.
export const Bay = ({ code }) => <span className="bay">{code}</span>;

export const Notice = ({ kind = 'error', children }) =>
  children ? <p className={`notice notice-${kind}`} role={kind === 'error' ? 'alert' : 'status'}>{children}</p> : null;

export function Pager({ page, pages, total, onPage }) {
  const label = `${total} record${total === 1 ? '' : 's'}`;
  if (pages <= 1) return <p className="count">{label}</p>;
  return (
    <div className="pager">
      <button className="btn" disabled={page <= 1} onClick={() => onPage(page - 1)}>Previous</button>
      <span>Page {page} of {pages} ({label})</span>
      <button className="btn" disabled={page >= pages} onClick={() => onPage(page + 1)}>Next</button>
    </div>
  );
}

// ---------- data hook ----------
// Loads a list from the API again whenever the params change.
export function useList(resource, params) {
  const [state, setState] = useState({ rows: [], total: 0, pages: 1, loading: true, error: '' });
  const key = JSON.stringify(params);

  const load = useCallback(async () => {
    setState((s) => ({ ...s, loading: true, error: '' }));
    try {
      const r = await api.list(resource, JSON.parse(key));
      setState({ rows: r.data, total: r.total, pages: r.total_pages, loading: false, error: '' });
    } catch (e) {
      setState((s) => ({ ...s, loading: false, error: e.message }));
    }
  }, [resource, key]);

  useEffect(() => { load(); }, [load]);
  return { ...state, reload: load };
}

// ---------- generic add/edit form ----------
const asOptions = (opts = []) => opts.map((o) => (typeof o === 'string' ? { value: o, label: o } : o));

export function RecordForm({ title, fields, initial, mode, onSubmit, onCancel }) {
  const visible = fields.filter((f) => !f.onlyOn || f.onlyOn === mode);
  const [values, setValues] = useState(() =>
    Object.fromEntries(visible.map((f) => [f.name, initial?.[f.name] ?? f.default ?? ''])));
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const change = (name, v) => setValues((s) => ({ ...s, [name]: v }));

  async function submit(e) {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      await onSubmit(values);
    } catch (err) {
      setError(err.message); // the message comes straight from the PHP API
      setBusy(false);
    }
  }

  return (
    <form className="panel form" onSubmit={submit}>
      <h2>{title}</h2>
      <div className="form-grid">
        {visible.map((f) => {
          const required = f.required && !(mode === 'edit' && f.optionalOnEdit);
          const id = `f-${f.name}`;
          return (
            <div className="field" key={f.name}>
              <label htmlFor={id}>{f.label}</label>
              {f.type === 'select' ? (
                <select id={id} value={values[f.name]} required={required}
                        onChange={(e) => change(f.name, e.target.value)}>
                  {asOptions(f.options).map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                </select>
              ) : (
                <input id={id} type={f.type || 'text'} value={values[f.name]} required={required}
                       maxLength={f.maxLength} min={f.min} max={f.max} step={f.step}
                       autoComplete={f.type === 'password' ? 'new-password' : 'off'}
                       onChange={(e) => change(f.name, e.target.value)} />
              )}
              {f.help && <small>{f.help}</small>}
            </div>
          );
        })}
      </div>
      <Notice>{error}</Notice>
      <div className="actions">
        <button className="btn btn-primary" disabled={busy}>{busy ? 'Saving…' : 'Save'}</button>
        <button type="button" className="btn" onClick={onCancel}>Cancel</button>
      </div>
    </form>
  );
}

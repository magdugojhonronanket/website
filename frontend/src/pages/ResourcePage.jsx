import { useEffect, useState } from 'react';
import { api } from '../api';
import { useList, Pager, Notice, RecordForm } from '../ui';

// One page that works for slots, vehicles and users. What differs lives in config.jsx.
export default function ResourcePage({ user, cfg }) {
  const [q, setQ] = useState('');
  const [search, setSearch] = useState('');
  const [filters, setFilters] = useState({});
  const [page, setPage] = useState(1);
  const [editing, setEditing] = useState(null);   // null | 'new' | a row
  const [message, setMessage] = useState(null);   // { kind: 'ok' | 'error', text }

  // Wait 300 ms after typing before asking the API (so it does not fire on every key).
  useEffect(() => {
    const t = setTimeout(() => { setSearch(q); setPage(1); }, 300);
    return () => clearTimeout(t);
  }, [q]);

  const { rows, total, pages, loading, error, reload } =
    useList(cfg.resource, { q: search, page, per_page: 20, ...filters });

  const columns = cfg.columns.filter((c) => !c.show || c.show(user));
  const canCreate = cfg.canCreate(user);

  async function save(values) {
    const isNew = editing === 'new';
    const body = { ...values };
    // Fields marked optionalOnEdit are left out when empty (example: keep the old password).
    cfg.fields.forEach((f) => {
      if (!isNew && f.optionalOnEdit && body[f.name] === '') delete body[f.name];
    });
    if (isNew) await api.create(cfg.resource, body);
    else await api.update(cfg.resource, editing.id, body);
    setEditing(null);
    setMessage({ kind: 'ok', text: `${cfg.singular} ${isNew ? 'added' : 'updated'}.` });
    reload();
  }

  async function remove(row) {
    if (!window.confirm(cfg.confirmDelete(row))) return;
    try {
      await api.remove(cfg.resource, row.id);
      setMessage({ kind: 'ok', text: `${cfg.singular} deleted.` });
      reload();
    } catch (e) {
      setMessage({ kind: 'error', text: e.message });
    }
  }

  return (
    <section>
      <div className="page-head">
        <h1>{cfg.title}</h1>
        {canCreate && !editing && (
          <button className="btn btn-primary" onClick={() => { setMessage(null); setEditing('new'); }}>
            Add {cfg.singular.toLowerCase()}
          </button>
        )}
      </div>

      {message && <Notice kind={message.kind}>{message.text}</Notice>}

      {editing && (
        <RecordForm
          title={editing === 'new' ? `Add ${cfg.singular.toLowerCase()}` : `Edit ${cfg.singular.toLowerCase()}`}
          fields={cfg.fields}
          initial={editing === 'new' ? null : editing}
          mode={editing === 'new' ? 'create' : 'edit'}
          onSubmit={save}
          onCancel={() => setEditing(null)}
        />
      )}

      <div className="toolbar">
        <input type="search" placeholder={cfg.searchPlaceholder} value={q}
               aria-label="Search" onChange={(e) => setQ(e.target.value)} />
        {(cfg.filters || []).map((f) => (
          <select key={f.name} aria-label={f.label} value={filters[f.name] || ''}
                  onChange={(e) => { setFilters({ ...filters, [f.name]: e.target.value }); setPage(1); }}>
            <option value="">{f.label}</option>
            {f.options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
          </select>
        ))}
      </div>

      <Notice>{error}</Notice>
      {loading && <p className="count">Loading…</p>}

      {!loading && !error && rows.length === 0 && <p className="empty">{cfg.emptyText}</p>}

      {rows.length > 0 && (
        <table className="table">
          <thead>
            <tr>
              {columns.map((c) => <th key={c.key}>{c.label}</th>)}
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id}>
                {columns.map((c) => (
                  <td key={c.key} data-label={c.label}>{c.render ? c.render(r) : r[c.key]}</td>
                ))}
                <td data-label="Actions" className="row-actions">
                  {cfg.canEdit(user, r) && (
                    <button className="btn btn-small" onClick={() => { setMessage(null); setEditing(r); }}>Edit</button>
                  )}
                  {cfg.canDelete(user, r) && (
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

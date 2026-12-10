import { useEffect, useState } from 'react';
import { api } from '../api';
import { Notice } from '../ui';

// Admin only. Two numbers the booking rules in PHP read on every request.
export default function Settings() {
  const [max, setMax] = useState('');
  const [grace, setGrace] = useState('');
  const [message, setMessage] = useState(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api.settings()
      .then((s) => { setMax(String(s.max_duration_minutes)); setGrace(String(s.grace_minutes)); })
      .catch((e) => setMessage({ kind: 'error', text: e.message }))
      .finally(() => setLoading(false));
  }, []);

  async function submit(e) {
    e.preventDefault();
    setMessage(null);
    setBusy(true);
    try {
      const s = await api.saveSettings({ max_duration_minutes: max, grace_minutes: grace });
      setMax(String(s.max_duration_minutes));
      setGrace(String(s.grace_minutes));
      setMessage({ kind: 'ok', text: 'Settings saved.' });
    } catch (err) {
      setMessage({ kind: 'error', text: err.message });
    }
    setBusy(false);
  }

  return (
    <section>
      <div className="page-head"><h1>Settings</h1></div>
      {loading ? <p className="count">Loading…</p> : (
        <form className="panel form narrow" onSubmit={submit}>
          <div className="field">
            <label htmlFor="s-max">Longest reservation (minutes)</label>
            <input id="s-max" type="number" min="15" max="1440" required value={max} onChange={(e) => setMax(e.target.value)} />
            <small>Drivers cannot book longer than this. Between 15 and 1440.</small>
          </div>
          <div className="field">
            <label htmlFor="s-grace">No-show grace (minutes)</label>
            <input id="s-grace" type="number" min="0" max="120" required value={grace} onChange={(e) => setGrace(e.target.value)} />
            <small>A reservation that is not checked in this long after its start time expires. Between 0 and 120.</small>
          </div>
          {message && <Notice kind={message.kind}>{message.text}</Notice>}
          <div className="actions">
            <button className="btn btn-primary" disabled={busy}>{busy ? 'Saving…' : 'Save settings'}</button>
          </div>
        </form>
      )}
    </section>
  );
}

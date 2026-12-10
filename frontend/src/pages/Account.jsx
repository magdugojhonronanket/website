import { useState } from 'react';
import { api } from '../api';
import { Notice } from '../ui';

// Everyone can change their OWN name and password (README: "every user can change their own name and password").
export default function Account({ user, onUser }) {
  const [name, setName] = useState(user.name);
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [message, setMessage] = useState(null);
  const [busy, setBusy] = useState(false);

  async function submit(e) {
    e.preventDefault();
    setMessage(null);
    setBusy(true);
    const body = { name };
    if (next) { body.password = next; body.current_password = current; }
    try {
      const updated = await api.update('users', user.id, body);
      onUser({ ...user, name: updated.name });
      setCurrent('');
      setNext('');
      setMessage({ kind: 'ok', text: 'Account updated.' });
    } catch (err) {
      setMessage({ kind: 'error', text: err.message });
    }
    setBusy(false);
  }

  return (
    <section>
      <div className="page-head"><h1>My account</h1></div>
      <form className="panel form narrow" onSubmit={submit}>
        <p className="muted">Logged in as <code>{user.username}</code> ({user.role === 'admin' ? 'Admin' : 'Driver'})</p>
        <div className="field">
          <label htmlFor="a-name">Full name</label>
          <input id="a-name" value={name} required maxLength={100} onChange={(e) => setName(e.target.value)} />
        </div>
        <div className="field">
          <label htmlFor="a-new">New password</label>
          <input id="a-new" type="password" value={next} maxLength={72} autoComplete="new-password"
                 onChange={(e) => setNext(e.target.value)} />
          <small>At least 8 characters. Leave blank to keep your password.</small>
        </div>
        {next && (
          <div className="field">
            <label htmlFor="a-current">Current password</label>
            <input id="a-current" type="password" value={current} required autoComplete="current-password"
                   onChange={(e) => setCurrent(e.target.value)} />
          </div>
        )}
        {message && <Notice kind={message.kind}>{message.text}</Notice>}
        <div className="actions">
          <button className="btn btn-primary" disabled={busy}>{busy ? 'Saving…' : 'Save changes'}</button>
        </div>
      </form>
    </section>
  );
}

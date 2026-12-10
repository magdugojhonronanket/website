import { useState } from 'react';
import { api } from '../api';
import { Notice } from '../ui';
import logo from '../assets/logo.png';

// Sample accounts. They must also exist in hatidfile.sql so they work on staging and live.
const DEMO = [
  { role: 'Admin', username: 'admin', password: 'admin@123' },
  { role: 'Driver', username: '2026-0001', password: 'student@123' },
];

export default function Login({ onLogin }) {
  const [isRegister, setIsRegister] = useState(false);
  const [name, setName] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  function switchMode() {
    setIsRegister(!isRegister);
    setError('');
  }

  async function submit(e) {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      // login.php and register.php both return the logged-in user (session cookie)
      const user = isRegister
        ? await api.register(name, username, password)
        : await api.login(username, password);
      onLogin(user);
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  }

  return (
    <main className="login">
      <section className="login-hero">
        <img className="login-logo" src={logo} width="1000" height="558"
             alt="HatidFile. Book a slot, park with confidence." />
        <ul className="login-points">
          <li>See which campus slots are free right now.</li>
          <li>Reserve a slot before you leave home.</li>
          <li>One car per slot per time, so nobody takes your spot.</li>
        </ul>
      </section>

      <section className="login-panel">
      <div className="login-card">
        <h1>{isRegister ? 'Create a driver account' : 'Log in'}</h1>
        <p className="muted">
          {isRegister ? 'Register once, then add your vehicle and reserve a slot.' : 'Welcome back. Log in to reserve or check your slot.'}
        </p>

        {/* autoComplete="off" / "new-password" tells the browser not to suggest saved logins (the Gmail address) */}
        <form onSubmit={submit} autoComplete="off">
          {isRegister && (
            <div className="field">
              <label htmlFor="name">Full name</label>
              <input id="name" name="kp-fullname" value={name} required maxLength={100} autoComplete="off"
                     onChange={(e) => setName(e.target.value)} />
            </div>
          )}
          <div className="field">
            <label htmlFor="username">Username</label>
            <input id="username" name="kp-user" value={username} autoComplete="off" required
                   autoCapitalize="none" spellCheck={false}
                   onChange={(e) => setUsername(e.target.value)} />
            {isRegister && <small>3-30 letters, numbers, dots, dashes or underscores.</small>}
          </div>
          <div className="field">
            <label htmlFor="password">Password</label>
            <input id="password" name="kp-pass" type="password" value={password} required
                   minLength={isRegister ? 8 : undefined} maxLength={72}
                   autoComplete="new-password"
                   onChange={(e) => setPassword(e.target.value)} />
            {isRegister && <small>At least 8 characters.</small>}
          </div>
          <Notice>{error}</Notice>
          <button className="btn btn-primary btn-wide" disabled={busy}>
            {busy ? 'Please wait…' : isRegister ? 'Register' : 'Log in'}
          </button>
        </form>

        <p>
          <button type="button" className="link" onClick={switchMode}>
            {isRegister ? 'Already have an account? Log in' : 'No account yet? Register'}
          </button>
        </p>

        {!isRegister && (
          <div className="demo">
            <p><strong>Demo accounts</strong> (sample data only)</p>
            <ul>
              {DEMO.map((d) => (
                <li key={d.username}>
                  {d.role}: <code>{d.username}</code> / <code>{d.password}</code>{' '}
                  <button type="button" className="link" onClick={() => { setUsername(d.username); setPassword(d.password); }}>
                    Fill in
                  </button>
                </li>
              ))}
            </ul>
            <p className="muted">Drivers: 2026-0001 to 2026-0005, same password.</p>
          </div>
        )}
      </div>
      </section>
    </main>
  );
}
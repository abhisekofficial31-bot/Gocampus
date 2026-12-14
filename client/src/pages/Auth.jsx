import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useDemo } from '../DemoContext';
import { useAuth } from '../AuthContext';
import { errMsg } from '../api';
import Icon from '../components/Icon';
import { CampusScene } from '../components/Crew';

export default function Auth() {
  const { login, register } = useAuth();
  const { startDemo } = useDemo();
  const navigate = useNavigate();
  const [demoBusy, setDemoBusy] = useState(false);
  const [mode, setMode] = useState('login');
  const [form, setForm] = useState({ name: '', email: '', password: '', college: '', phone: '', acceptTerms: false });
  const [showPw, setShowPw] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });
  const isLogin = mode === 'login';

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      if (isLogin) await login({ email: form.email, password: form.password });
      else await register(form);
    } catch (err) {
      setError(errMsg(err));
      setBusy(false);
    }
  };

  const tryDemo = async () => {
    setError('');
    setDemoBusy(true);
    try {
      await startDemo();
      navigate('/demo');
    } catch (err) {
      setError(errMsg(err));
      setDemoBusy(false);
    }
  };

  return (
    <div className="auth">
      <aside className="auth-aside">
        <div className="auth-title">
          <h1>GoCampus</h1>
          <p>Don’t walk. Ask the crew.</p>
        </div>
        <CampusScene />
      </aside>

      <div className="auth-main">
        <div className="auth-card">
          <div className="tabs" role="tablist" aria-label="Account">
            <button role="tab" aria-selected={isLogin} onClick={() => { setMode('login'); setError(''); }}>Log in</button>
            <button role="tab" aria-selected={!isLogin} onClick={() => { setMode('signup'); setError(''); }}>Sign up</button>
          </div>

          <h2>{isLogin ? 'Welcome back 👋' : 'Join the crew ✌️'}</h2>
          <p className="sub">{isLogin ? 'Log in to see who needs a hand.' : 'It takes less than a minute.'}</p>

          <form onSubmit={submit} noValidate={false}>
            {!isLogin && (
              <>
                <label className="field">
                  <span className="field-label">Full name</span>
                  <input value={form.name} onChange={set('name')} autoComplete="name" required />
                </label>
                <label className="field">
                  <span className="field-label">College <span className="count">Optional</span></span>
                  <input value={form.college} onChange={set('college')} autoComplete="organization" />
                </label>
              </>
            )}
            {!isLogin && (
              <label className="field">
                <span className="field-label">Phone <span className="count">Optional, shown only to your task partner</span></span>
                <input type="tel" value={form.phone} onChange={set('phone')} autoComplete="tel" />
              </label>
            )}
            <label className="field">
              <span className="field-label">Email</span>
              <input type="email" value={form.email} onChange={set('email')} placeholder="you@college.edu" autoComplete="email" required />
            </label>
            <label className="field">
              <span className="field-label">Password <span className="count">At least 6 characters</span></span>
              <div className="pw">
                <input
                  type={showPw ? 'text' : 'password'}
                  value={form.password}
                  onChange={set('password')}
                  autoComplete={isLogin ? 'current-password' : 'new-password'}
                  minLength={6}
                  required
                />
                <button type="button" className="pw-toggle" onClick={() => setShowPw((s) => !s)} aria-label={showPw ? 'Hide password' : 'Show password'}>
                  <Icon name={showPw ? 'eyeoff' : 'eye'} size={20} />
                </button>
              </div>
            </label>

            {!isLogin && (
              <label className="agree">
                <input type="checkbox" checked={form.acceptTerms} onChange={(e) => setForm({ ...form, acceptTerms: e.target.checked })} required />
                <span>I am 18 or older and I agree to the <Link to="/terms">Terms</Link> and <Link to="/privacy">Privacy Policy</Link>. Abusive users and content are removed.</span>
              </label>
            )}

            {error && <p className="form-error" role="alert">{error}</p>}

            <button className="btn btn-primary btn-block" disabled={busy}>
              {busy ? 'Please wait…' : isLogin ? 'Let me in →' : 'Join the crew →'}
            </button>
          </form>

          <div className="or-rule"><span>or</span></div>
          <button type="button" className="btn btn-secondary btn-block" onClick={tryDemo} disabled={demoBusy}>
            {demoBusy ? 'Starting demo…' : '👀 Peek at the demo'}
          </button>
          <p className="demo-sub">No sign-up. Demo jobs are kept apart from real tasks.</p>

          <p className="terms"><Link to="/terms">Terms</Link> · <Link to="/privacy">Privacy</Link> · <Link to="/support">Support</Link></p>
        </div>
      </div>
    </div>
  );
}

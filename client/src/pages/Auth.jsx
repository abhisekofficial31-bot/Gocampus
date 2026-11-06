import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useDemo } from '../DemoContext';
import { useAuth } from '../AuthContext';
import { errMsg } from '../api';
import Icon from '../components/Icon';
import TaskCard from '../components/TaskCard';

const SAMPLE = {
  title: 'Photocopy 20 pages before 4 pm',
  location: 'Library, ground floor',
  budget: 30,
  urgency: 'medium',
  status: 'pending',
  postedBy: { name: 'Meera Nair' },
};

export default function Auth() {
  const { login, register } = useAuth();
  const { startDemo } = useDemo();
  const navigate = useNavigate();
  const [demoBusy, setDemoBusy] = useState(false);
  const [mode, setMode] = useState('login');
  const [form, setForm] = useState({ name: '', email: '', password: '', college: '' });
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
        <div>
          <h1>Get things done between classes.</h1>
          <p>Post an errand, or pick one up from a student nearby and earn.</p>
        </div>
        <div aria-hidden="true">
          <TaskCard task={SAMPLE} />
        </div>
      </aside>

      <div className="auth-main">
        <div className="auth-card">
          <div className="tabs" role="tablist" aria-label="Account">
            <button role="tab" aria-selected={isLogin} onClick={() => { setMode('login'); setError(''); }}>Log in</button>
            <button role="tab" aria-selected={!isLogin} onClick={() => { setMode('signup'); setError(''); }}>Sign up</button>
          </div>

          <h2>{isLogin ? 'Welcome back' : 'Create your account'}</h2>
          <p className="sub">{isLogin ? 'Log in to see open tasks and your own.' : 'It takes less than a minute.'}</p>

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

            {error && <p className="form-error" role="alert">{error}</p>}

            <button className="btn btn-primary btn-block" disabled={busy}>
              {busy ? 'Please wait…' : isLogin ? 'Log in' : 'Create account'}
            </button>
          </form>

          <div className="or-rule"><span>or</span></div>
          <button type="button" className="btn btn-yellow btn-block" onClick={tryDemo} disabled={demoBusy}>
            {demoBusy ? 'Starting demo…' : 'Continue as Guest / Try Demo'}
          </button>
          <p className="demo-sub">No sign-up. Demo jobs are kept apart from real tasks.</p>

          <p className="terms">By continuing, you agree to the GoCampus Terms and Privacy Policy.</p>
        </div>
      </div>
    </div>
  );
}

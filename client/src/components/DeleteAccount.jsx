import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import api, { errMsg } from '../api';
import { useAuth } from '../AuthContext';

export default function DeleteAccount() {
  const { logout } = useAuth();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true); setError('');
    try {
      await api.delete('/auth/me', { data: { password } });
      logout();
      navigate('/');
    } catch (err) {
      setError(errMsg(err));
      setBusy(false);
    }
  };

  if (!open) return <button type="button" className="link-btn danger" onClick={() => setOpen(true)}>Delete my account</button>;
  return (
    <form className="delete-box" onSubmit={submit}>
      <p>This permanently deletes your account, open tasks and ratings. It cannot be undone.</p>
      <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Your password" autoComplete="current-password" required />
      {error && <p className="form-error" role="alert">{error}</p>}
      <button className="btn btn-primary btn-sm" disabled={busy}>{busy ? 'Deleting…' : 'Delete forever'}</button>
      <button type="button" className="link-btn" onClick={() => setOpen(false)}>Keep my account</button>
    </form>
  );
}

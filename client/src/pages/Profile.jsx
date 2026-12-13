import { useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import DeleteAccount from '../components/DeleteAccount';
import { useAuth } from '../AuthContext';
import Icon from '../components/Icon';
import { initials } from '../utils';

export default function Profile() {
  const { user, refresh, logout } = useAuth();
  const navigate = useNavigate();
  useEffect(() => { refresh(); }, [refresh]);

  const stars = Math.round(user.rating || 0);

  return (
    <div className="wrap page">
      <div className="profile">
        <section className="panel identity">
          <span className="avatar lg" aria-hidden="true">{initials(user.name)}</span>
          <h1>{user.name}</h1>
          <p className="muted">{user.email}</p>
          {user.college && <p className="muted">{user.college}</p>}
          {user.phone && <p className="muted">{user.phone}</p>}

          <p style={{ marginTop: 10 }}>
            {user.ratingCount ? (
              <>
                <span className="stars" aria-hidden="true">
                  {[1, 2, 3, 4, 5].map((n) => (
                    <span key={n} className={n <= stars ? '' : 'off'}><Icon name="star" size={18} fill /></span>
                  ))}
                </span>{' '}
                <strong>{user.rating}</strong>{' '}
                <span className="muted">from {user.ratingCount} review{user.ratingCount > 1 ? 's' : ''}</span>
              </>
            ) : (
              <span className="muted">No reviews yet. Complete a task to get your first one.</span>
            )}
          </p>

          <button className="btn btn-secondary btn-sm" onClick={() => { logout(); navigate('/'); }}>
            <Icon name="logout" size={18} /> Log out
          </button>
          <p className="legal-links"><Link to="/terms">Terms</Link> · <Link to="/privacy">Privacy</Link> · <Link to="/support">Support</Link></p>
          {user.isAdmin && <Link to="/admin" className="btn btn-yellow btn-sm">Moderation</Link>}
          <DeleteAccount />
        </section>

        <section className="stats" aria-label="Your stats">
          <div className="stat hl">
            <strong>₹{user.earnings}</strong>
            <span>Earned</span>
          </div>
          <div className="stat">
            <strong>{user.totalTasks}</strong>
            <span>Tasks completed</span>
          </div>
          <div className="stat">
            <strong>{user.posted ?? 0}</strong>
            <span>Tasks posted</span>
          </div>
        </section>
      </div>
    </div>
  );
}

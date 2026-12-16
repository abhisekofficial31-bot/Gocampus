import { useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import DeleteAccount from '../components/DeleteAccount';
import { useAuth } from '../AuthContext';
import Icon from '../components/Icon';
import { Mascot } from '../components/Crew';
import Wallet from '../components/Wallet';
import PremiumCard from '../components/PremiumCard';

// Trophies unlock from the real totals the server calculates.
const TROPHIES = [
  { icon: '🚀', label: 'First save', ok: (u) => u.totalTasks >= 1 },
  { icon: '🍕', label: '5 gigs', ok: (u) => u.totalTasks >= 5 },
  { icon: '💸', label: '₹500 club', ok: (u) => u.earnings >= 500 },
  { icon: '👑', label: '25 gigs', ok: (u) => u.totalTasks >= 25 },
];

export default function Profile() {
  const { user, refresh, logout } = useAuth();
  const navigate = useNavigate();
  useEffect(() => { refresh(); }, [refresh]);

  const earned = user.earnings || 0;
  const done = user.totalTasks || 0;

  return (
    <div className="wrap page">
      <div className="profile">
        <div className="profile-col">
          <section className="pass" aria-label="Helper pass">
            <p className="pass-top"><b>HELPER PASS</b><span>GoCampus ✦</span></p>
            <div className="pass-body">
              <span className="pass-photo"><Mascot size={72} mood="cool" /></span>
              <div>
                <h1>{user.name}</h1>
                {user.college && <p>{user.college}</p>}
                <p className="pass-rating">
                  {user.ratingCount ? `⭐ ${user.rating} · ${user.ratingCount} review${user.ratingCount > 1 ? 's' : ''}` : 'No reviews yet'}
                </p>
              </div>
            </div>
            <div className="barcode" aria-hidden="true" />
          </section>

          <section className="made" aria-label="Money made">
            <div>
              <span>Money made</span>
              <strong>₹{earned}</strong>
            </div>
            <p>{earned < 500 ? <>₹{500 - earned} to unlock<br />💸 ₹500 club</> : <>💸 ₹500 club<br />unlocked</>}</p>
          </section>

          <section className="stats" aria-label="Your stats">
            <div className="stat"><strong>{done}</strong><span>Gigs completed</span></div>
            <div className="stat"><strong>{user.posted ?? 0}</strong><span>Gigs posted</span></div>
          </section>
        </div>

        <div className="profile-col">
          <PremiumCard />
          <Wallet />
          <h2 className="section-title">Trophies</h2>
          <ul className="trophies">
            {TROPHIES.map((t) => {
              const open = t.ok({ totalTasks: done, earnings: earned });
              return (
                <li key={t.label} className={open ? '' : 'locked'}>
                  <span aria-hidden="true">{t.icon}</span>
                  <b>{t.label}</b>
                  <em className="sr-only">{open ? 'unlocked' : 'locked'}</em>
                </li>
              );
            })}
          </ul>

          <section className="panel identity">
            <p className="muted">{user.email}</p>
            {user.phone && <p className="muted">{user.phone}</p>}
            <button className="btn btn-secondary btn-sm" onClick={() => { logout(); navigate('/'); }}>
              <Icon name="logout" size={18} /> Log out
            </button>
            <p className="legal-links"><Link to="/terms">Terms</Link> · <Link to="/privacy">Privacy</Link> · <Link to="/support">Support</Link></p>
            {user.isAdmin && <Link to="/admin" className="btn btn-yellow btn-sm">Moderation</Link>}
            <DeleteAccount />
          </section>
        </div>
      </div>
    </div>
  );
}

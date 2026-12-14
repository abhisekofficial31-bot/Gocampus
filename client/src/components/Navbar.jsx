import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import { useDemo } from '../DemoContext';
import { useAuth } from '../AuthContext';
import Icon from './Icon';
import { Mascot } from './Crew';
import { useState } from 'react';
import Sheet from './Sheet';

const LINKS = [
  { to: '/dashboard', label: 'Home', icon: 'home' },
  { to: '/bazaar', label: 'Bazaar', icon: 'shop' },
  { to: '/my-tasks', label: 'Activity', icon: 'tasks' },
  { to: '/profile', label: 'Me', icon: 'user' },
];

const DEMO_LINKS = [
  { to: '/demo', label: 'Demo jobs', icon: 'list', end: true },
  { to: '/demo/post', label: 'Post job', icon: 'plus' },
  { to: '/demo/posted', label: 'My posted', icon: 'tasks' },
  { to: '/demo/accepted', label: 'My accepted', icon: 'check' },
];

export default function Navbar() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const { guest, endDemo } = useDemo();
  const inDemo = pathname.startsWith('/demo');
  const exitDemo = () => {
    endDemo();
    navigate(user ? '/dashboard' : '/login');
  };
  const signOut = () => {
    logout();
    navigate('/');
  };
  const cls = ({ isActive }) => (isActive ? 'active' : '');
  const [adding, setAdding] = useState(false);
  const pick = (to) => { setAdding(false); navigate(to); };
  const tab = (l) => (
    <NavLink key={l.to} to={l.to} className={cls}>
      <Icon name={l.icon} size={22} />
      <span>{l.label}</span>
    </NavLink>
  );

  if (inDemo) {
    return (
      <>
        <header className="site-header">
          <div className="wrap bar">
            <Link to="/" className="logo" aria-label="GoCampus home">
              <Mascot size={30} />
              <span>GoCampus</span>
            </Link>
            <span className="demo-badge">Demo mode</span>
            {guest && (
              <>
                <nav className="nav-desktop" aria-label="Demo">
                  {DEMO_LINKS.map((l) => (
                    <NavLink key={l.to} to={l.to} end={l.end} className={cls}>
                      <Icon name={l.icon} size={18} />
                      {l.label}
                    </NavLink>
                  ))}
                </nav>
                <button className="btn btn-ghost btn-sm" onClick={exitDemo} aria-label="Exit demo">
                  <Icon name="logout" size={18} />
                  <span className="hide-sm">Exit demo</span>
                </button>
              </>
            )}
          </div>
        </header>
        {guest && (
          <nav className="tabbar" aria-label="Demo">
            {DEMO_LINKS.map((l) => (
              <NavLink key={l.to} to={l.to} end={l.end} className={cls}>
                <Icon name={l.icon} size={22} />
                {l.label}
              </NavLink>
            ))}
          </nav>
        )}
      </>
    );
  }

  return (
    <>
      <header className="site-header">
        <div className="wrap bar">
          <Link to="/" className="logo" aria-label="GoCampus home">
            <Mascot size={30} />
            <span>GoCampus</span>
          </Link>

          {user ? (
            <>
              <nav className="nav-desktop" aria-label="Main">
                {LINKS.map((l) => (
                  <NavLink key={l.to} to={l.to} className={cls}>
                    <Icon name={l.icon} size={18} />
                    {l.label}
                  </NavLink>
                ))}
                <button type="button" className="btn btn-yellow btn-sm" onClick={() => setAdding(true)}>＋ Post</button>
              </nav>
              <button className="btn btn-ghost btn-sm" onClick={signOut} aria-label="Log out">
                <Icon name="logout" size={18} />
                <span className="hide-sm">Log out</span>
              </button>
            </>
          ) : (
            <div className="bar-actions">
              <Link to="/demo" className="btn btn-ghost btn-sm">Try demo</Link>
              <Link to="/login" className="btn btn-secondary btn-sm">Log in</Link>
            </div>
          )}
        </div>
      </header>

      {user && (
        <nav className="tabbar tabbar-crew" aria-label="Main">
          {LINKS.slice(0, 2).map(tab)}
          <button type="button" className="add-btn" onClick={() => setAdding(true)} aria-label="Post something">
            <Icon name="plus" size={24} />
          </button>
          {LINKS.slice(2).map(tab)}
        </nav>
      )}
      {adding && (
        <Sheet label="What do you want to do?" onClose={() => setAdding(false)}>
          <h2>What do you want to do?</h2>
          <button type="button" className="option blue" onClick={() => pick('/post-task')}>
            <i aria-hidden="true">🏃</i><span><b>Get something done</b><small>post a task, pay a helper</small></span>
          </button>
          <button type="button" className="option lime" onClick={() => pick('/sell')}>
            <i aria-hidden="true">🛍️</i><span><b>Sell something</b><small>snacks, books, cycle, anything</small></span>
          </button>
        </Sheet>
      )}
    </>
  );
}

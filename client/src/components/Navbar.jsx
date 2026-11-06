import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import { useDemo } from '../DemoContext';
import { useAuth } from '../AuthContext';
import Icon from './Icon';

const LINKS = [
  { to: '/dashboard', label: 'Tasks', icon: 'list' },
  { to: '/post-task', label: 'Post task', icon: 'plus' },
  { to: '/my-tasks', label: 'My tasks', icon: 'tasks' },
  { to: '/profile', label: 'Profile', icon: 'user' },
];

const DEMO_LINKS = [
  { to: '/demo', label: 'Demo jobs', icon: 'list', end: true },
  { to: '/demo/post', label: 'Post job', icon: 'plus' },
  { to: '/demo/posted', label: 'My posted', icon: 'tasks' },
  { to: '/demo/accepted', label: 'My accepted', icon: 'check' },
];

function LogoMark() {
  return (
    <svg viewBox="0 0 32 32" aria-hidden="true">
      <rect width="32" height="32" rx="9" fill="#2B35F5" />
      <rect x="7" y="10" width="18" height="12" rx="2" fill="#FFE14D" />
      <circle cx="7" cy="16" r="2.4" fill="#2B35F5" />
      <circle cx="25" cy="16" r="2.4" fill="#2B35F5" />
    </svg>
  );
}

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

  if (inDemo) {
    return (
      <>
        <header className="site-header">
          <div className="wrap bar">
            <Link to="/" className="logo" aria-label="GoCampus home">
              <LogoMark />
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
            <LogoMark />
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
        <nav className="tabbar" aria-label="Main">
          {LINKS.map((l) => (
            <NavLink key={l.to} to={l.to} className={cls}>
              <Icon name={l.icon} size={22} />
              {l.label}
            </NavLink>
          ))}
        </nav>
      )}
    </>
  );
}

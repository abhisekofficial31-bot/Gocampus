import { lazy, Suspense, useEffect } from 'react';
import { Routes, Route, Navigate, useLocation, Link } from 'react-router-dom';
import { Privacy, Terms, Support, DeleteInfo } from './pages/Legal';
import Admin from './pages/Admin';
const AdminPeers = lazy(() => import('./pages/AdminPeers')); // keeps the map library out of everyone else's download
import Nearby from './pages/Nearby';
import Chat from './pages/Chat';
import PeerBeat from './components/PeerBeat';
import { useAuth } from './AuthContext';
import { Capacitor } from '@capacitor/core';
import Navbar from './components/Navbar';
import Landing from './pages/Landing';
import Auth from './pages/Auth';
import Dashboard from './pages/Dashboard';
import PostTask from './pages/PostTask';
import Activity from './pages/Activity';
import Bazaar from './pages/Bazaar';
import Item from './pages/Item';
import Sell from './pages/Sell';
import Groups from './pages/Groups';
import Group from './pages/Group';
import ExpiryWatcher from './components/ExpiryWatcher';
import GigAlerts from './components/GigAlerts';
import Profile from './pages/Profile';
import { DemoGate, DemoAvailable, DemoPost, DemoPosted, DemoAccepted } from './pages/Demo';

function Protected({ children }) {
  const { user, loading } = useAuth();
  if (loading) {
    return (
      <div className="wrap page">
        <p className="waking">Waking up the server… this can take up to a minute.</p>
        <div className="chit-grid">
          <div className="skeleton" />
          <div className="skeleton" />
        </div>
      </div>
    );
  }
  return user ? children : <Navigate to="/login" replace />;
}

export default function App() {
  const { user } = useAuth();
  const { pathname } = useLocation();
  // Each screen starts at the top, as it would in an app.
  useEffect(() => { window.scrollTo(0, 0); }, [pathname]);

  // Signed-in screens and login have no top bar or footer on phones: the tab bar is the navigation.
  const appScreen = pathname === '/login' || (user && /^\/(dashboard|post-task|my-tasks|profile|bazaar|item|sell|groups|nearby|chat)(\/|$)/.test(pathname));

  return (
    <div className={appScreen ? 'app-screen' : undefined}>
      <Navbar />
      <main>
        <Routes>
          <Route path="/" element={Capacitor.isNativePlatform() ? <Navigate to={user ? '/dashboard' : '/login'} replace /> : <Landing />} />
          <Route path="/login" element={user ? <Navigate to="/dashboard" replace /> : <Auth />} />
          <Route path="/dashboard" element={<Protected><Dashboard /></Protected>} />
          <Route path="/post-task" element={<Protected><PostTask /></Protected>} />
          <Route path="/my-tasks" element={<Protected><Activity /></Protected>} />
          <Route path="/bazaar" element={<Protected><Bazaar /></Protected>} />
          <Route path="/item/:id" element={<Protected><Item key={pathname} /></Protected>} />
          <Route path="/sell" element={<Protected><Sell /></Protected>} />
          <Route path="/groups" element={<Protected><Groups /></Protected>} />
          <Route path="/groups/:id" element={<Protected><Group key={pathname} /></Protected>} />
          <Route path="/profile" element={<Protected><Profile /></Protected>} />
          <Route path="/privacy" element={<Privacy />} />
          <Route path="/terms" element={<Terms />} />
          <Route path="/support" element={<Support />} />
          <Route path="/delete-account" element={<DeleteInfo />} />
          <Route path="/admin" element={<Protected><Admin /></Protected>} />
          <Route path="/admin/peers" element={<Protected><Suspense fallback={<div className="wrap page"><div className="skeleton" /></div>}><AdminPeers /></Suspense></Protected>} />
          <Route path="/chat/:taskId" element={<Protected><Chat /></Protected>} />
          <Route path="/nearby" element={<Protected><Nearby /></Protected>} />
          <Route path="/demo" element={<DemoGate><DemoAvailable /></DemoGate>} />
          <Route path="/demo/post" element={<DemoGate><DemoPost /></DemoGate>} />
          <Route path="/demo/posted" element={<DemoGate><DemoPosted /></DemoGate>} />
          <Route path="/demo/accepted" element={<DemoGate><DemoAccepted /></DemoGate>} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </main>
      <ExpiryWatcher />
      <GigAlerts />
      <PeerBeat />
      {pathname !== '/login' && <footer className="footer">© 2026 GoCampus · <Link to="/privacy">Privacy</Link> · <Link to="/terms">Terms</Link> · <Link to="/support">Support</Link></footer>}
    </div>
  );
}

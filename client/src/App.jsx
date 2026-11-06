import { Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { useAuth } from './AuthContext';
import Navbar from './components/Navbar';
import Landing from './pages/Landing';
import Auth from './pages/Auth';
import Dashboard from './pages/Dashboard';
import PostTask from './pages/PostTask';
import MyTasks from './pages/MyTasks';
import Profile from './pages/Profile';
import { DemoGate, DemoAvailable, DemoPost, DemoPosted, DemoAccepted } from './pages/Demo';

function Protected({ children }) {
  const { user, loading } = useAuth();
  if (loading) {
    return (
      <div className="wrap page">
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

  return (
    <>
      <Navbar />
      <main>
        <Routes>
          <Route path="/" element={<Landing />} />
          <Route path="/login" element={user ? <Navigate to="/dashboard" replace /> : <Auth />} />
          <Route path="/dashboard" element={<Protected><Dashboard /></Protected>} />
          <Route path="/post-task" element={<Protected><PostTask /></Protected>} />
          <Route path="/my-tasks" element={<Protected><MyTasks /></Protected>} />
          <Route path="/profile" element={<Protected><Profile /></Protected>} />
          <Route path="/demo" element={<DemoGate><DemoAvailable /></DemoGate>} />
          <Route path="/demo/post" element={<DemoGate><DemoPost /></DemoGate>} />
          <Route path="/demo/posted" element={<DemoGate><DemoPosted /></DemoGate>} />
          <Route path="/demo/accepted" element={<DemoGate><DemoAccepted /></DemoGate>} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </main>
      {pathname !== '/login' && <footer className="footer">© 2026 GoCampus</footer>}
    </>
  );
}

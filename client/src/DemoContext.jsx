import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import demoApi, { getGuest, saveGuest, clearGuest } from './demoApi';
import DeliveryDone from './components/DeliveryDone';

const DemoContext = createContext(null);
export const useDemo = () => useContext(DemoContext);

const POLL_MS = 4000;

// Holds the guest session and the live demo data. Everything shown comes from the server:
// the provider just polls, so a second browser's actions appear here without a refresh.
export function DemoProvider({ children }) {
  const [guest, setGuest] = useState(() => getGuest()?.guest || null);
  const [available, setAvailable] = useState([]);
  const [posted, setPosted] = useState([]);
  const [accepted, setAccepted] = useState([]);
  const [loaded, setLoaded] = useState(false);
  const [celebration, setCelebration] = useState(null);
  const lastStatus = useRef({}); // job id -> last status we saw
  const celebrated = useRef(new Set());

  const celebrate = useCallback((role, job) => {
    if (celebrated.current.has(job._id)) return;
    celebrated.current.add(job._id);
    setCelebration({ role, job });
  }, []);

  const refresh = useCallback(async () => {
    if (!getGuest()) return;
    try {
      const [a, m] = await Promise.all([demoApi.get('/demo/jobs'), demoApi.get('/demo/jobs/mine')]);
      // a job we saw as "accepted" that is now "completed" means the OTP was verified on the other side
      m.data.posted.forEach((j) => {
        if (lastStatus.current[j._id] === 'accepted' && j.status === 'completed') celebrate('owner', j);
      });
      m.data.accepted.forEach((j) => {
        if (lastStatus.current[j._id] === 'accepted' && j.status === 'completed') celebrate('partner', j);
      });
      [...m.data.posted, ...m.data.accepted].forEach((j) => { lastStatus.current[j._id] = j.status; });
      setAvailable(a.data.jobs);
      setPosted(m.data.posted);
      setAccepted(m.data.accepted);
      setLoaded(true);
    } catch { /* a failed poll just retries on the next tick */ }
  }, [celebrate]);

  // poll while a guest session exists and the tab is visible
  useEffect(() => {
    if (!guest) return undefined;
    refresh();
    const tick = () => { if (!document.hidden) refresh(); };
    const id = setInterval(tick, POLL_MS);
    document.addEventListener('visibilitychange', tick);
    return () => { clearInterval(id); document.removeEventListener('visibilitychange', tick); };
  }, [guest, refresh]);

  useEffect(() => {
    const expired = () => { setGuest(null); setLoaded(false); };
    window.addEventListener('gc-guest-expired', expired);
    return () => window.removeEventListener('gc-guest-expired', expired);
  }, []);

  const startDemo = async () => {
    const { data } = await demoApi.post('/demo/session');
    saveGuest(data);
    setGuest(data.guest);
  };
  const endDemo = () => {
    clearGuest();
    setGuest(null);
    setLoaded(false);
    setAvailable([]); setPosted([]); setAccepted([]);
    lastStatus.current = {};
    celebrated.current = new Set();
  };

  return (
    <DemoContext.Provider value={{ guest, available, posted, accepted, loaded, refresh, startDemo, endDemo, celebrate }}>
      {children}
      {celebration && <DeliveryDone role={celebration.role} job={celebration.job} onClose={() => setCelebration(null)} />}
    </DemoContext.Provider>
  );
}

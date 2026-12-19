import { useEffect } from 'react';
import api from '../api';
import { useAuth } from '../AuthContext';
import { useToast } from './Toast';
import { getPosition } from '../utils/geo';

// While a partner has the "online" switch on, send the position every 25 seconds. It stops the moment they go offline or log out.
export default function PeerBeat() {
  const { user } = useAuth();
  const toast = useToast();
  useEffect(() => {
    if (!user) return undefined;
    let timer = null, dead = false, warned = false;
    const stop = () => { if (timer) clearInterval(timer); timer = null; };
    const beat = async () => {
      try {
        const pos = await getPosition({ maxAge: 10000 });
        await api.post('/peers/location', pos);
        warned = false;
      } catch (e) {
        if (e.response?.status === 409) stop(); // the server says we are not online
        else if (!warned && !e.response) { warned = true; toast('Location or internet lost. You will show as offline until it is back.', 'error'); }
      }
    };
    const check = async () => {
      try {
        const { data } = await api.get('/peers/me');
        if (dead) return;
        if (data.online && !timer) {
          if (!data.lastSeen || Date.now() - new Date(data.lastSeen) > 10000) beat();
          timer = setInterval(beat, 25000);
        }
        if (!data.online) stop();
      } catch { /* try again on the next change */ }
    };
    check();
    window.addEventListener('peers-changed', check);
    return () => { dead = true; stop(); window.removeEventListener('peers-changed', check); };
  }, [user, toast]);
  return null;
}

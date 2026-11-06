import axios from 'axios';

// Guest sessions live under their OWN storage key, so a demo never touches a real login (and vice versa).
export const GUEST_KEY = 'gc_guest';

export const getGuest = () => {
  try {
    return JSON.parse(localStorage.getItem(GUEST_KEY)) || null;
  } catch {
    return null;
  }
};
export const saveGuest = (g) => {
  try { localStorage.setItem(GUEST_KEY, JSON.stringify(g)); } catch { /* storage blocked: session lasts until reload */ }
};
export const clearGuest = () => {
  try { localStorage.removeItem(GUEST_KEY); } catch { /* ignore */ }
};

const demoApi = axios.create({ baseURL: import.meta.env.VITE_API_URL || '/api' });

demoApi.interceptors.request.use((config) => {
  const g = getGuest();
  if (g?.token) config.headers.Authorization = `Bearer ${g.token}`;
  return config;
});

demoApi.interceptors.response.use(
  (res) => res,
  (err) => {
    // an expired guest token only ends the demo session, never a real login
    if (err.response?.status === 401 && getGuest()) {
      clearGuest();
      window.dispatchEvent(new Event('gc-guest-expired'));
    }
    return Promise.reject(err);
  }
);

export default demoApi;

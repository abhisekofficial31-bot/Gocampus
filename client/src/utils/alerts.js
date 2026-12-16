import { Capacitor } from '@capacitor/core';
import { LocalNotifications } from '@capacitor/local-notifications';

// Alerts for new gigs. They show while the app or tab is open or was used a moment ago.
// Alerts while the app is fully closed need a push service (Firebase), which is not set up yet.
const KEY = 'gigAlerts';
const native = Capacitor.isNativePlatform();

export const canAlert = native || (typeof Notification !== 'undefined');
export const alertsOn = () => { try { return localStorage.getItem(KEY) === 'on'; } catch { return false; } };
export const alertsBlocked = () => !native && typeof Notification !== 'undefined' && Notification.permission === 'denied';

export async function turnOnAlerts() {
  let ok = false;
  try {
    if (native) {
      let { display } = await LocalNotifications.checkPermissions();
      if (display !== 'granted') ({ display } = await LocalNotifications.requestPermissions());
      ok = display === 'granted';
    } else if (typeof Notification !== 'undefined') {
      ok = (Notification.permission === 'granted' ? 'granted' : await Notification.requestPermission()) === 'granted';
    }
  } catch { ok = false; }
  try { localStorage.setItem(KEY, ok ? 'on' : 'off'); } catch { /* fine */ }
  return ok;
}

export function turnOffAlerts() { try { localStorage.setItem(KEY, 'off'); } catch { /* fine */ } }

export async function notify(title, body) {
  try {
    if (native) {
      await LocalNotifications.schedule({ notifications: [{ id: Math.floor(Date.now() % 2147483000), title, body, schedule: { at: new Date(Date.now() + 400), allowWhileIdle: true } }] });
    } else if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
      new Notification(title, { body });
    }
  } catch { /* the in-app pop-up still shows */ }
}

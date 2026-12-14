import { Capacitor } from '@capacitor/core';
import { LocalNotifications } from '@capacitor/local-notifications';
import { minutesLeft } from './bazaar';

// Reminders are scheduled on the seller's own phone, so they arrive even when the app is closed.
// Only the installed app can do this; on the website the in-app pop-up is the reminder.
export const canRemind = Capacitor.isNativePlatform();
export const WARN_MINUTES = 5;

const idFor = (itemId) => parseInt(String(itemId).slice(-7), 16) || 1;

export async function askToRemind() {
  if (!canRemind) return false;
  try {
    let { display } = await LocalNotifications.checkPermissions();
    if (display !== 'granted') ({ display } = await LocalNotifications.requestPermissions());
    return display === 'granted';
  } catch {
    return false;
  }
}

export async function syncReminders(items) {
  if (!canRemind) return;
  try {
    if ((await LocalNotifications.checkPermissions()).display !== 'granted') return;
    const { notifications } = await LocalNotifications.getPending();
    if (notifications.length) await LocalNotifications.cancel({ notifications: notifications.map(({ id }) => ({ id })) });
    const now = Date.now();
    const due = items.filter((i) => i.left > 0 && minutesLeft(i, now) > WARN_MINUTES);
    if (!due.length) return;
    await LocalNotifications.registerActionTypes({
      types: [{ id: 'ending', actions: [{ id: 'extend', title: 'Add time', foreground: true }, { id: 'stop', title: 'Cancel it', foreground: true }] }],
    });
    await LocalNotifications.schedule({
      notifications: due.map((i) => ({
        id: idFor(i._id),
        title: `⏳ ${WARN_MINUTES} minutes left!`,
        body: `Your “${i.title}” goes off the Bazaar soon. Keep it up or cancel?`,
        schedule: { at: new Date(new Date(i.expiresAt).getTime() - WARN_MINUTES * 60000), allowWhileIdle: true },
        actionTypeId: 'ending',
        extra: { itemId: i._id },
      })),
    });
  } catch {
    // a phone that refuses notifications still has the pop-up inside the app
  }
}

export function onReminderTap(open) {
  if (!canRemind) return () => {};
  const listener = LocalNotifications.addListener('localNotificationActionPerformed', (e) => open(e.notification.extra?.itemId));
  return () => { listener.then((l) => l.remove()); };
}

// Ask the phone for its position. The error says whether the person refused, the GPS is off, or it took too long.
export function getPosition({ maxAge = 15000, timeout = 15000 } = {}) {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) return reject(Object.assign(new Error('This device cannot share its location.'), { code: 'unavailable' }));
    navigator.geolocation.getCurrentPosition(
      (p) => resolve({ lat: p.coords.latitude, lng: p.coords.longitude, accuracy: Math.round(p.coords.accuracy || 0) }),
      (e) => reject(Object.assign(new Error(
        e.code === 1 ? 'Location is blocked. Allow it in your phone or browser settings.' : e.code === 3 ? 'Finding your location took too long. Try again.' : 'We could not find your location. Turn on GPS.'),
      { code: e.code === 1 ? 'denied' : e.code === 3 ? 'timeout' : 'unavailable' })),
      { enableHighAccuracy: true, timeout, maximumAge: maxAge },
    );
  });
}
export const peersChanged = () => window.dispatchEvent(new Event('peers-changed'));

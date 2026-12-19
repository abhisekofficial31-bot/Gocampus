// Nearby Peers: who is a delivery partner, what status they have, and how far away they are.
const PeerAvailability = require('../models/PeerAvailability');
const AvailabilityHistory = require('../models/AvailabilityHistory');
const Task = require('../models/Task');

const num = (name, d) => Number(process.env[name]) || d;
exports.HEARTBEAT_MS = num('PEER_HEARTBEAT_SECONDS', 60) * 1000; // no news for this long: the partner counts as offline
exports.LOCATION_MAX_AGE_MS = num('PEER_LOCATION_MAX_AGE_SECONDS', 120) * 1000; // older positions are ignored
exports.MIN_UPDATE_MS = num('PEER_MIN_UPDATE_SECONDS', 5) * 1000; // faster updates are refused
exports.RADII = [500, 1000, 3000, 5000];
exports.MAX_ACCURACY = 150; // metres; a worse fix is refused
const MAX_SPEED = 45; // metres per second (about 160 km/h); a faster jump is treated as fake GPS

const rad = (d) => (d * Math.PI) / 180;
exports.distance = (aLat, aLng, bLat, bLng) => {
  const h = Math.sin(rad(bLat - aLat) / 2) ** 2 + Math.cos(rad(aLat)) * Math.cos(rad(bLat)) * Math.sin(rad(bLng - aLng) / 2) ** 2;
  return 12742000 * Math.asin(Math.sqrt(h));
};
exports.validPoint = (lat, lng) => Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180 && !(lat === 0 && lng === 0);
exports.maxSpeed = MAX_SPEED;

exports.note = (user, status, reason = '') => AvailabilityHistory.create({ user, status, reason });

const fresh = (d, now = Date.now()) => !!d.lastSeen && now - new Date(d.lastSeen) < exports.HEARTBEAT_MS;

// Work out the status from the facts and save it, with a history row, only when it changed.
exports.refresh = async (userId) => {
  const d = await PeerAvailability.findOne({ user: userId });
  if (!d) return null;
  const busy = await Task.countDocuments({ acceptedBy: userId, status: 'accepted' });
  let next;
  if (d.suspended) next = 'SUSPENDED';
  else if (busy > 0) next = 'BUSY';
  else if (d.online && fresh(d)) next = 'AVAILABLE';
  else next = 'OFFLINE';
  if (next === d.status) return d;
  const set = { status: next };
  if (next === 'OFFLINE' || next === 'SUSPENDED') Object.assign(set, { loc: null, accuracy: null, locAt: null });
  if (next === 'OFFLINE' && !d.online) set.onlineSince = null;
  const out = await PeerAvailability.findOneAndUpdate({ _id: d._id }, { $set: set }, { new: true });
  await exports.note(userId, next, d.suspended ? 'suspended' : busy > 0 ? 'active delivery' : !d.online ? 'went offline' : next === 'OFFLINE' ? 'connection lost' : 'came online');
  return out;
};

// Partners who stopped sending heartbeats (phone lost internet, app closed) go offline.
exports.sweep = async () => {
  const stale = await PeerAvailability.find({ status: 'AVAILABLE', lastSeen: { $lt: new Date(Date.now() - exports.HEARTBEAT_MS) } }).select('user').lean();
  for (const s of stale) await exports.refresh(s.user);
};

// Make sure a helper has a row (the first time they accept a gig or go online)
exports.ensure = async (userId) => (await PeerAvailability.findOne({ user: userId })) || PeerAvailability.create({ user: userId });
